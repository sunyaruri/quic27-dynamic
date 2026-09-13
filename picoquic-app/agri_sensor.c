/* agri_sensor.c — picoquic MP-QUIC client (replaces the Go agri-sensor).
 *
 * - Multipath QUIC to the gateway: WiFi (primary) + 4G (probed second path).
 * - Mobility/RSSI model (port of agri-sensor/main.go): tractor oscillates 0..max_range.
 * - LSTM predictor (lstm_predictor.c, ONNX-in-C) every 3 s tick. STEER_MODE decides how the
 *   prediction is used: probe/pin the 4G path, or feed the LSTM-weighted scheduler in
 *   picoquic-patch/paths.c.
 * - Pushes a JSON sensor record on a stream every 3 s.
 *
 * Build: see CMakeLists.txt.
 * Run: ./agri_sensor <server_ip_wifi> <port> <model.onnx> \
 *                     [local_4g_ip] [server_ip_4g] [sim_seconds]
 */
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>
#include <arpa/inet.h>
#include "picoquic.h"
#include "picoquic_bbr.h"
#include "picoquic_cubic.h"
#include "picoquic_utils.h"
#include "picoquic_packet_loop.h"
#include "lstm_predictor.h"

#define AGRI_ALPN "agri-quic"
#define TICK_US   3000000ULL   /* 3 s */

typedef struct {
    picoquic_cnx_t* cnx;
    uint64_t        stream_id;
    lstm_predictor_t* lstm;
    /* mobility/RSSI state */
    double max_range, max_speed, distance, speed;
    int    moving_away;
    double shadow;         /* AR(1) shadow-fading state (slow correlated fade, dB) */
    unsigned mob_rng;      /* RNG stream for mobility (trajectory) */
    unsigned noise_rng;    /* RNG stream for RSSI noise (independent of trajectory) */
    /* timing */
    uint64_t start_time, last_tick, sim_us;
    /* multipath */
    int   probed;
    int   steered;         /* 1 = traffic currently pre-shifted to 4G */
    int   backup_init;     /* 1 = 4G has been set as backup (active-backup mode established) */
    int   ready_ticks;     /* ticks the connection has been READY (probe after a couple, to beat the sim-1 startup race) */
    int   steer_mode;      /* 0=off, 1=predictive(LSTM), 2=reactive(-85), 3=threshold(naive early -80) */
    int   seq;             /* sensor record sequence number (for loss/continuity metrics) */
    struct sockaddr_storage peer_4g, local_4g;
    int   has_4g;
    /* bulk load generator (BULK=1): saturate stream(s) so paths carry real data.
     * For multipath we use TWO bulk streams pinned to different paths (WiFi, 4G) so picoquic
     * fills BOTH links in parallel -> true bandwidth aggregation (the default scheduler keeps a
     * single stream on one path, which is why one stream alone does not aggregate). */
    int      bulk;
    uint64_t bulk_stream_id;     /* bulk stream 1 (multipath: WiFi; priority mode: PRIORITY) */
    uint64_t bulk_stream_id2;    /* bulk stream 2 (multipath: 4G; priority mode: NON-PRIORITY) */
    int      bulk_pin2;          /* 1 once stream2 has been pinned to the 4G path (multipath) */
    uint64_t bulk_sent;
    /* priority mode (steer_mode 5): prio stream rides the LSTM-predicted best path
     * (aggressive/early), non-prio rides the reactive path (lags) */
    int      prio_path;          /* current path id the priority stream is pinned to (-1=unset) */
    int      nonprio_path;       /* current path id the non-priority stream is pinned to */
    int      wifi_busy_state;    /* Schmitt-trigger congestion state (hysteresis, anti-flap) */
    int      g4_warned;          /* one-time warn: wanted to reroute but 4G not usable */
    uint64_t last_wifi_bytes;    /* per-tick byte deltas to show each path actually carrying */
    uint64_t last_g4_bytes;
} agri_cli_ctx_t;

static int make_addr(const char* ip, int port, struct sockaddr_storage* ss) {
    struct sockaddr_in* s = (struct sockaddr_in*)ss;
    memset(ss, 0, sizeof(*ss));
    s->sin_family = AF_INET; s->sin_port = htons((uint16_t)port);
    return inet_pton(AF_INET, ip, &s->sin_addr) == 1 ? 0 : -1;
}

/* Standard normal via Box-Muller, drawn from the NOISE rng stream (independent of mobility so
 * adding/changing RSSI noise never shifts the deterministic trajectory). */
static double randn(agri_cli_ctx_t* c) {
    double u1 = (rand_r(&c->noise_rng) + 1.0) / ((double)RAND_MAX + 2.0);
    double u2 = (rand_r(&c->noise_rng) + 1.0) / ((double)RAND_MAX + 2.0);
    return sqrt(-2.0 * log(u1)) * cos(2.0 * M_PI * u2);
}

/* RSSI from distance with REALISTIC stochastic degradation, so instantaneous RSSI is an
 * ambiguous handover indicator (this is what justifies the LSTM over a simple threshold):
 *   - log-distance path loss (the deterministic trend),
 *   - AR(1) shadow fading: slow, time-correlated obstruction loss (~+/-7 dB),
 *   - transient deep fades: occasional momentary multipath/obstruction drops (10-30 dB)
 *     that can push RSSI below the handover threshold even when the tractor is still close,
 *   - fast measurement noise (~1.5 dB).
 * A naive "rssi < threshold" rule false-triggers on the deep fades; the LSTM uses the
 * temporal trajectory (trend/accel over 10 steps + distance) to ignore transient dips and
 * react only to sustained, mobility-driven degradation. */
static double calc_rssi(agri_cli_ctx_t* c, double distance) {
    double base = -30.0 - (distance / 5.0);
    c->shadow = 0.85 * c->shadow + 0.15 * (randn(c) * 7.0);             /* slow correlated fade */
    double fade = 0.0;
    if ((rand_r(&c->noise_rng) % 100) < 10)                            /* ~10% of ticks: deep fade */
        fade = -(10.0 + ((double)rand_r(&c->noise_rng) / RAND_MAX) * 20.0); /* 10-30 dB transient drop */
    double fast = randn(c) * 1.5;                                      /* fast measurement noise */
    return base + c->shadow + fade + fast;
}

static void update_mobility(agri_cli_ctx_t* c) {
    /* mobility uses its OWN rng stream -> trajectory depends only on SEED, never on noise */
    if ((rand_r(&c->mob_rng) % 5) == 0) c->speed = ((double)rand_r(&c->mob_rng) / RAND_MAX) * c->max_speed;
    double step = c->speed * 3.0;                 /* 3 s tick */
    if (c->moving_away) { c->distance += step; if (c->distance >= c->max_range) { c->distance = c->max_range; c->moving_away = 0; } }
    else                { c->distance -= step; if (c->distance <= 0)            { c->distance = 0;            c->moving_away = 1; } }
}

/* QUIC connection callback (minimal: connection lifecycle). */
static int agri_client_cb(picoquic_cnx_t* cnx, uint64_t stream_id, uint8_t* bytes, size_t length,
    picoquic_call_back_event_t event, void* callback_ctx, void* v_stream_ctx) {
    (void)v_stream_ctx;
    agri_cli_ctx_t* c = (agri_cli_ctx_t*)callback_ctx;
    switch (event) {
    case picoquic_callback_stream_data:
    case picoquic_callback_stream_fin:
        /* Server RESPONSE to our data record (on the bidi data stream). Compute the round-trip
         * from the echoed send-time "st" -> the CONDITION (latency) of the path the data used. */
        if (c && stream_id == c->stream_id && length > 0) {
            char tmp[96]; size_t tn = length < 95 ? length : 95;
            memcpy(tmp, bytes, tn); tmp[tn] = 0;
            int ack = -1; unsigned long long st = 0;
            sscanf(tmp, "{\"ack\":%d", &ack);
            { char* p = strstr(tmp, "\"st\":"); if (p) sscanf(p, "\"st\":%llu", &st); }
            double rtt_ms = st ? (double)(picoquic_current_time() - st) / 1000.0 : -1.0;
            printf("[sensor] <- RESP seq=%d  RTT=%.1f ms  (path condition)\n", ack, rtt_ms);
            fflush(stdout);
        }
        break;
    case picoquic_callback_prepare_to_send:
        /* BULK: picoquic asks us to fill the send buffer (backpressure-aware -> it only asks
         * when a path can send), so we naturally SATURATE the available capacity across both
         * paths. We keep the stream active forever (fin=0) and fill with filler bytes. */
        if (c && c->bulk && (stream_id == c->bulk_stream_id ||
                             (c->bulk_stream_id2 && stream_id == c->bulk_stream_id2))) {
            uint8_t* buf = picoquic_provide_stream_data_buffer(bytes, length, 0 /*fin*/, 1 /*active*/);
            if (buf != NULL) { memset(buf, 'D', length); c->bulk_sent += length; }
        }
        break;
    case picoquic_callback_ready:
    case picoquic_callback_almost_ready:
        break;
    case picoquic_callback_close:
    case picoquic_callback_application_close:
    case picoquic_callback_stateless_reset:
        picoquic_set_callback(cnx, NULL, NULL);
        break;
    default:
        break;
    }
    return 0;
}

static void do_tick(agri_cli_ctx_t* c, uint64_t now) {
    update_mobility(c);
    double rssi = calc_rssi(c, c->distance);
    /* "real" link loss is mobility/distance-driven (matches the ns-3 wifi-outage window),
     * NOT the transient RSSI fades — those are measurement noise the predictor must see
     * through, so they must not be treated as a hard link-down. */
    int wifi_lost = (c->distance > 330.0) ? 1 : 0;

    double prob = 0.0;
    int imminent = c->lstm ? lstm_update_and_predict(c->lstm, rssi, c->distance, wifi_lost, 0, &prob) : -1;

    const char* conn = (rssi > -85.0) ? "wifi" : "4g";
    if (imminent == 1)
        printf("[sensor] dist=%.0f rssi=%.0f  PREDICT imminent (p=%.2f) -> prefer 4G (proactive)\n",
            c->distance, rssi, prob);
    else
        printf("[sensor] dist=%.0f rssi=%.0f conn=%s%s\n", c->distance, rssi, conn,
            (imminent < 0) ? " (warming up)" : "");
    fflush(stdout);

    /* Send one DATA record on the bidi stream; include the microsecond send-time "st" so the
     * server can echo it and the client can compute the round-trip = the CONDITION of the path. */
    char rec[320];
    int n = snprintf(rec, sizeof(rec),
        "{\"seq\":%d,\"t\":%llu,\"st\":%llu,\"distance\":%.1f,\"rssi\":%.1f,\"rssi_label\":\"%s\",\"path\":%d,\"imminent\":%d}\n",
        c->seq++, (unsigned long long)(now / 1000000ULL), (unsigned long long)now, c->distance, rssi, conn,
        c->steered ? 1 : 0, imminent == 1 ? 1 : 0);
    if (c->cnx && n > 0) {
        picoquic_add_to_stream(c->cnx, c->stream_id, (const uint8_t*)rec, (size_t)n, 0);
        printf("[sensor] DATA seq=%d -> server (dist=%.0f rssi=%.0f path=%s)\n",
               c->seq - 1, c->distance, rssi, c->steered ? "4G" : "WiFi");
        fflush(stdout);
    }

    /* PROACTIVE PACKET STEERING (the "scheduler" action, via picoquic's public multipath API).
     * unique_path_id 0 = initial WiFi path; 1 = the probed 4G path.
     * When the LSTM says handover is imminent, mark WiFi as backup and pin the data stream to 4G
     * so traffic moves to 4G *before* WiFi fails. Revert when RSSI clearly recovers. */
    /* steer decision depends on mode: predictive uses the LSTM; reactive waits for the
     * actual -85 threshold (the baseline); off never steers.
     * Predictive is gated on c->moving_away: only pre-shift to 4G when the link is
     * actually DEGRADING (tractor moving away). On the return leg RSSI is low but
     * IMPROVING, so an "imminent" prediction there is a false positive — gating it out
     * removes the return-leg ping-pong the model produces by under-weighting direction. */
    /* ===== CUSTOM LSTM-WEIGHTED SCHEDULER (mode 6) =====
     * One unpinned saturating stream; the in-picoquic LSTM scheduler splits its packets across
     * both paths in proportion to per-path weights we set from the predictor each tick. As the
     * LSTM probability of an imminent WiFi handover rises, the WiFi weight falls and the 4G weight
     * rises, so traffic shifts to 4G *gradually and proactively* — driven by the LSTM only. */
    if (c->steer_mode == 6) {
        if (!c->probed && c->has_4g && c->cnx &&
            picoquic_get_cnx_state(c->cnx) == picoquic_state_ready && ++c->ready_ticks >= 2) {
            if (picoquic_probe_new_path(c->cnx, (struct sockaddr*)&c->peer_4g,
                                        (struct sockaddr*)&c->local_4g, now) == 0)
                printf("[sensor] lstmsched: 4G path added (scheduler will weight both)\n");
            c->probed = 1;
        }
        if (c->probed && c->cnx) {
            double p = (imminent < 0) ? 0.0 : prob;            /* P(handover imminent) from the LSTM */
            uint64_t wifi_w = (uint64_t)((1.0 - p) * 90.0) + 10;  /* 10..100: falls as WiFi degrades */
            uint64_t g4_w   = (uint64_t)(p * 80.0) + 20;          /* 20..100: rises as WiFi degrades */
            picoquic_set_path_lstm_weight(c->cnx, 0, wifi_w);  /* unique_path_id 0 = WiFi */
            picoquic_set_path_lstm_weight(c->cnx, 1, g4_w);    /* unique_path_id 1 = 4G  */
            picoquic_path_quality_t q0 = {0}, q1 = {0};
            picoquic_get_path_quality(c->cnx, 0, &q0);
            picoquic_get_path_quality(c->cnx, 1, &q1);
            printf("[sensor] LSTM-sched p=%.2f weights WiFi=%llu 4G=%llu\n",
                   p, (unsigned long long)wifi_w, (unsigned long long)g4_w);
            printf("[sensor] path-bytes: wifi(0)=%llu  4g(1)=%llu  [LSTM-weighted split]\n",
                   (unsigned long long)q0.bytes_sent, (unsigned long long)q1.bytes_sent);
        }
        return;
    }

    /* ===== PRIORITY-AWARE MULTIPATH (mode 5) =====
     * Two saturating streams: a PRIORITY stream and a NON-PRIORITY stream. The LSTM picks the
     * best path; the priority stream rides it AGGRESSIVELY (predictive: moves to 4G the moment a
     * WiFi handover is forecast), while the non-priority stream lags on the REACTIVE path (only
     * moves at the actual -85 threshold). Combined with QUIC stream priority, priority packets
     * stay on the best path and are served first -> "blazing fast"; non-priority eats the
     * degradation on the worse path. (2021-paper priority concept, now LSTM-driven.) */
    if (c->steer_mode == 5) {
        if (!c->probed && c->has_4g && c->cnx &&
            picoquic_get_cnx_state(c->cnx) == picoquic_state_ready && ++c->ready_ticks >= 2) {
            if (picoquic_probe_new_path(c->cnx, (struct sockaddr*)&c->peer_4g,
                                        (struct sockaddr*)&c->local_4g, now) == 0)
                printf("[sensor] priority: 4G path added (both paths usable)\n");
            c->probed = 1;
        }
        if (c->probed && c->cnx) {
            picoquic_path_quality_t q0 = {0}, q1 = {0};
            picoquic_get_path_quality(c->cnx, 0, &q0);
            picoquic_get_path_quality(c->cnx, 1, &q1);
            /* Recommend the best/empty road from TWO signals:
             *  - LSTM mobility: handover predicted (road ending) -> avoid WiFi.
             *  - MEASURED congestion: WiFi RTT inflated >=3x its baseline & >15ms (road busy)
             *    -> avoid WiFi. This is how the priority stream reroutes when WiFi suddenly
             *    gets high usage even though the signal is fine. */
            int lstm_handover = (imminent == 1 && c->moving_away);
            /* Congestion as a Schmitt trigger (hysteresis, anti-flap): turn BUSY on when WiFi RTT
             * exceeds 3x its baseline (&>15ms), but only turn it OFF when RTT falls below 2x
             * baseline (&<10ms). The hold band between stops the 4G<->WiFi flapping that a single
             * threshold caused (the non-priority stream keeps WiFi loaded, so its RTT oscillates
             * around one threshold). */
            if (q0.rtt_min > 0 && q0.rtt > 3 * q0.rtt_min && q0.rtt > 15000)
                c->wifi_busy_state = 1;
            else if (q0.rtt_min == 0 || q0.rtt < 2 * q0.rtt_min || q0.rtt < 10000)
                c->wifi_busy_state = 0;
            int wifi_busy = c->wifi_busy_state;
            /* Only reroute to 4G if 4G is actually USABLE (validated -> has an RTT sample).
             * Rerouting priority onto a dead/unvalidated path is strictly worse than staying put
             * (this run showed it: 4G never validated, so 'reroute to 4G' stranded traffic on the
             * throttled WiFi at 2.8 Mbps). */
            int g4_usable = (q1.rtt > 0);
            int prio_best = ((lstm_handover || wifi_busy) && g4_usable) ? 1 : 0;
            if ((lstm_handover || wifi_busy) && !g4_usable && c->prio_path != 1 && !c->g4_warned) {
                printf("[sensor] (want to reroute to 4G but 4G not usable yet -> staying on WiFi)\n");
                c->g4_warned = 1;
            }
            int nonprio_p = 1 - prio_best;
            if (prio_best != c->prio_path) {
                picoquic_set_stream_path_affinity(c->cnx, c->bulk_stream_id, (uint64_t)prio_best);
                const char* why = lstm_handover ? "LSTM handover predicted"
                                : wifi_busy      ? "WiFi BUSY (congestion, measured)"
                                : "WiFi clear again";
                printf("[sensor] *** REROUTE priority -> %s  [reason: %s]  "
                       "(WiFi rtt=%.0fms/min=%.0fms | 4G rtt=%.0fms | p=%.2f)\n",
                       prio_best ? "4G (empty road)" : "WiFi", why,
                       q0.rtt / 1000.0, q0.rtt_min / 1000.0, q1.rtt / 1000.0, prob);
                c->prio_path = prio_best;
            }
            if (c->bulk_stream_id2 && nonprio_p != c->nonprio_path) {
                picoquic_set_stream_path_affinity(c->cnx, c->bulk_stream_id2, (uint64_t)nonprio_p);
                c->nonprio_path = nonprio_p;
                printf("[sensor] non-prio  -> stream %llu to %s (the other/worse path)\n",
                       (unsigned long long)c->bulk_stream_id2, nonprio_p ? "4G" : "WiFi");
            }
            /* per-tick deltas -> show that 4G (and WiFi) are ACTUALLY carrying data this tick,
             * so a migration to 4G is confirmed in the log (not just intended). */
            uint64_t wd = q0.bytes_sent - c->last_wifi_bytes; c->last_wifi_bytes = q0.bytes_sent;
            uint64_t gd = q1.bytes_sent - c->last_g4_bytes;    c->last_g4_bytes = q1.bytes_sent;
            printf("[sensor] path-bytes: wifi(0)=%llu  4g(1)=%llu  [prio->%s nonprio->%s | this 3s: WiFi+%lluKB 4G+%lluKB]  %s\n",
                   (unsigned long long)q0.bytes_sent, (unsigned long long)q1.bytes_sent,
                   c->prio_path ? "4G" : "WiFi", c->nonprio_path ? "4G" : "WiFi",
                   (unsigned long long)(wd / 1024), (unsigned long long)(gd / 1024),
                   c->prio_path == 1 ? (gd > 50000 ? "<<< 4G CARRYING priority traffic"
                                                   : "!!! prio on 4G but 4G IDLE (not delivering)")
                                     : "");
        }
        return;   /* priority mode handled */
    }

    /* ===== MODE A: SMART MULTIPATH (both paths active, predictive re-weighting) =====
     * The 2021-proxy style: keep BOTH WiFi and 4G active so picoquic aggregates across them.
     * The LSTM upgrades the split from reactive-RTT to PREDICTIVE: probe 4G early so both paths
     * are usable, then when a handover is imminent re-weight the scheduler toward 4G (mark WiFi
     * backup) BEFORE WiFi degrades; restore both-active when RSSI recovers. (Mode B = the
     * cost-aware dormant-4G activation below, modes 0-3.) */
    if (c->steer_mode == 4) {
        if (!c->probed && c->has_4g && c->cnx &&
            picoquic_get_cnx_state(c->cnx) == picoquic_state_ready && ++c->ready_ticks >= 2) {
            if (picoquic_probe_new_path(c->cnx, (struct sockaddr*)&c->peer_4g,
                                        (struct sockaddr*)&c->local_4g, now) == 0)
                printf("[sensor] multipath: 4G path added (both paths active, aggregating)\n");
            c->probed = 1;
        }
        /* once 4G is up, pin the second bulk stream to it so both links carry bulk in parallel */
        if (c->probed && c->bulk && c->bulk_stream_id2 && !c->bulk_pin2) {
            picoquic_set_stream_path_affinity(c->cnx, c->bulk_stream_id2, 1);
            c->bulk_pin2 = 1;
            printf("[sensor] BULK aggregation: stream %llu pinned to 4G (path 1) -> both links carry bulk\n",
                   (unsigned long long)c->bulk_stream_id2);
        }
        /* Re-weight is a HANDOVER action (park WiFi, prefer 4G). During a BULK throughput run we
         * want pure AGGREGATION instead — keep both paths available so the two pinned bulk streams
         * use WiFi AND 4G in parallel; parking WiFi here would collapse throughput to 4G alone. */
        int prefer_4g = (!c->bulk) && (imminent == 1 && c->moving_away);
        if (c->probed && c->cnx) {
            if (prefer_4g && !c->steered) {
                picoquic_set_path_status(c->cnx, 0, picoquic_path_status_backup);    /* prefer 4G */
                c->steered = 1;
                printf("[sensor] multipath RE-WEIGHT -> prefer 4G (predicted handover, proactive)\n");
            } else if (!prefer_4g && c->steered && rssi > -70.0) {
                picoquic_set_path_status(c->cnx, 0, picoquic_path_status_available);/* both aggregate */
                c->steered = 0;
                printf("[sensor] multipath RE-WEIGHT -> both paths active (RSSI recovered)\n");
            }
            picoquic_path_quality_t q0 = {0}, q1 = {0};
            picoquic_get_path_quality(c->cnx, 0, &q0);
            picoquic_get_path_quality(c->cnx, 1, &q1);
            printf("[sensor] path-bytes: wifi(0)=%llu  4g(1)=%llu  [%s]\n",
                   (unsigned long long)q0.bytes_sent, (unsigned long long)q1.bytes_sent,
                   c->steered ? "prefer 4G" : "both active");
        }
        return;   /* Mode A handled; skip the on-demand activation path (Mode B) below */
    }

    int want_steer = (c->steer_mode == 1) ? (imminent == 1 && c->moving_away)
                   : (c->steer_mode == 2) ? (rssi <= -85.0)
                   : (c->steer_mode == 3) ? (rssi <= -80.0)   /* naive "simple script": early
                                                                 instantaneous threshold, no
                                                                 trajectory -> trips on fades */
                   : 0;
    /* ON-DEMAND 4G ACTIVATION (models dormant cellular: metered + power-hungry, so woken only
     * when needed). A mode probes the 4G path the FIRST time it wants to use it. The 4G sim
     * applies a WARMUP drop for the first seconds after this probe (RRC attach / bearer-setup
     * cost), so probing LATE (reactive/threshold, at the failing edge) eats the activation
     * stall, while predictive probes EARLY (3-12 s ahead) and 4G is ready before WiFi dies.
     * 'off' never wants to steer -> never probes -> single-path WiFi -> stalls the whole outage. */
    if (want_steer && c->has_4g && !c->probed && c->cnx &&
        picoquic_get_cnx_state(c->cnx) == picoquic_state_ready) {
        if (picoquic_probe_new_path(c->cnx, (struct sockaddr*)&c->peer_4g,
                                    (struct sockaddr*)&c->local_4g, now) == 0)
            printf("[sensor] %s trigger -> ON-DEMAND probe 4G (activation begins)\n",
                   c->steer_mode == 1 ? "predictive(LSTM)" :
                   c->steer_mode == 2 ? "reactive(-85)" : "threshold(-80)");
        c->probed = 1;
    }
    /* Pin the data stream to 4G once probed (becomes usable after the warmup completes). */
    if (c->probed && c->cnx && !c->steered) {
        picoquic_set_stream_path_affinity(c->cnx, c->stream_id, 1);
        c->steered = 1;
        printf("[sensor] STEER -> 4G\n");
    }
    if (c->probed && c->cnx) {
        picoquic_path_quality_t q0 = {0}, q1 = {0};
        picoquic_get_path_quality(c->cnx, 0, &q0);
        picoquic_get_path_quality(c->cnx, 1, &q1);
        printf("[sensor] path-bytes: wifi(0)=%llu  4g(1)=%llu  [active=%s]\n",
               (unsigned long long)q0.bytes_sent, (unsigned long long)q1.bytes_sent,
               c->steered ? "4G" : "WiFi");
    }
}

/* docker stop sends SIGTERM. As PID 1 in the container this process ignores it unless it has a
 * handler, and Docker then waits 10 s before SIGKILL. The handler only sets a flag; the packet
 * loop callback sees it and ends the loop, so the process exits cleanly and at once. */
static volatile sig_atomic_t stop_requested = 0;
static void on_stop_signal(int sig) { (void)sig; stop_requested = 1; }

/* packet loop callback: drive the 3 s tick via time_check */
static int agri_loop_cb(picoquic_quic_t* quic, picoquic_packet_loop_cb_enum cb_mode,
    void* callback_ctx, void* callback_arg) {
    (void)quic;
    agri_cli_ctx_t* c = (agri_cli_ctx_t*)callback_ctx;
    if (stop_requested) return PICOQUIC_NO_ERROR_TERMINATE_PACKET_LOOP;
    if (cb_mode == picoquic_packet_loop_ready) {
        picoquic_packet_loop_options_t* opt = (picoquic_packet_loop_options_t*)callback_arg;
        if (opt) opt->do_time_check = 1;   /* enable periodic time_check ticks */
    }
    else if (cb_mode == picoquic_packet_loop_time_check) {
        packet_loop_time_check_arg_t* a = (packet_loop_time_check_arg_t*)callback_arg;
        uint64_t now = a->current_time;
        if (c->start_time == 0) c->start_time = now;
        if (now - c->last_tick >= TICK_US) { c->last_tick = now; do_tick(c, now); }
        if (a->delta_t > 200000) a->delta_t = 200000;     /* wake at least every 200 ms */
        if (c->sim_us && (now - c->start_time) > c->sim_us) return PICOQUIC_NO_ERROR_TERMINATE_PACKET_LOOP;
    }
    return 0;
}

int main(int argc, char** argv) {
    if (argc < 4) {
        fprintf(stderr, "usage: %s <server_wifi_ip> <port> <model.onnx> [local_4g_ip] [server_4g_ip] [sim_s]\n", argv[0]);
        return 2;
    }
    const char* srv_wifi = argv[1];
    int port = atoi(argv[2]);
    const char* model = argv[3];
    const char* local_4g = (argc > 4) ? argv[4] : NULL;
    const char* srv_4g  = (argc > 5) ? argv[5] : NULL;
    int sim_s = (argc > 6) ? atoi(argv[6]) : 0;

    /* Reproducible mobility: SEED env fixes the trajectory so predictive/reactive/off
     * runs see the IDENTICAL tractor path (required for a valid paired comparison).
     * Unset -> fall back to time(NULL) (old non-reproducible behaviour). */
    const char* seed_env = getenv("SEED");
    unsigned seed = (seed_env && *seed_env) ? (unsigned)strtoul(seed_env, NULL, 10)
                                            : (unsigned)time(NULL);
    srand(seed);
    printf("[sensor] mobility seed = %u%s\n", seed, (seed_env && *seed_env) ? " (fixed)" : " (time-based)");
    agri_cli_ctx_t ctx = { 0 };
    ctx.mob_rng = seed;                 /* trajectory stream */
    ctx.noise_rng = seed ^ 0x9e3779b9u; /* independent RSSI-noise stream */
    /* MAX_SPEED (m/s): realistic tractor speed is ~2-5 m/s. Slower mobility means the WiFi
     * edge is approached gradually, giving the LSTM (which needs 10 ticks to fill its window)
     * real lead time to predict before the handover. Default 10 (legacy/training value). */
    const char* ms_env = getenv("MAX_SPEED");
    ctx.max_speed = (ms_env && *ms_env) ? atof(ms_env) : 10.0;
    ctx.max_range = 400.0; ctx.distance = 0.0; ctx.moving_away = 1;
    ctx.sim_us = (uint64_t)sim_s * 1000000ULL;
    const char *sm = getenv("STEER_MODE");   /* predictive(default)|reactive|threshold|off|multipath */
    ctx.steer_mode = (sm && !strcmp(sm, "reactive"))  ? 2
                   : (sm && !strcmp(sm, "threshold")) ? 3
                   : (sm && !strcmp(sm, "off"))       ? 0
                   : (sm && !strcmp(sm, "multipath")) ? 4
                   : (sm && !strcmp(sm, "priority"))  ? 5
                   : (sm && !strcmp(sm, "lstmsched")) ? 6
                   : 1;
    printf("[sensor] steer mode = %s\n",
           ctx.steer_mode == 1 ? "predictive(LSTM, dormant-4G activation)" :
           ctx.steer_mode == 2 ? "reactive(-85)" :
           ctx.steer_mode == 3 ? "threshold(naive -80)" :
           ctx.steer_mode == 4 ? "multipath(both paths active, predictive re-weight)" :
           ctx.steer_mode == 5 ? "priority(prio stream on LSTM best path, non-prio lags)" :
           ctx.steer_mode == 6 ? "lstmsched(custom LSTM-weighted multipath scheduler)" : "off");
    ctx.prio_path = -1; ctx.nonprio_path = -1;
    if (ctx.steer_mode == 5) ctx.bulk = 1;   /* priority demo saturates both streams */
    ctx.bulk = ((getenv("BULK") && *getenv("BULK") && strcmp(getenv("BULK"), "0"))
                || ctx.steer_mode == 5 || ctx.steer_mode == 6) ? 1 : 0;  /* prio/lstmsched saturate */
    if (ctx.bulk) printf("[sensor] BULK load generator ON (saturating stream -> real throughput)\n");
    ctx.lstm = lstm_init(model, 0.75, -85.0);
    if (ctx.lstm == NULL) fprintf(stderr, "[sensor] WARNING: LSTM init failed (%s) — running without prediction\n", model);
    if (local_4g && srv_4g && make_addr(srv_4g, port, &ctx.peer_4g) == 0 && make_addr(local_4g, 0, &ctx.local_4g) == 0)
        ctx.has_4g = 1;

    struct sockaddr_storage server_addr;
    if (make_addr(srv_wifi, port, &server_addr) != 0) { fprintf(stderr, "bad server ip\n"); return 1; }

    uint64_t now = picoquic_current_time();
    picoquic_quic_t* quic = picoquic_create(1, NULL, NULL, NULL, AGRI_ALPN, NULL, NULL,
        NULL, NULL, NULL, now, NULL, NULL, NULL, 0);
    if (quic == NULL) { fprintf(stderr, "[sensor] could not create quic\n"); return 1; }
    picoquic_set_default_congestion_algorithm(quic, picoquic_cubic_algorithm);  /* time-based cwin growth -> ramps the underused high-RTT 4G path */
    picoquic_set_default_multipath_option(quic, 1);
    picoquic_set_null_verifier(quic);   /* accept the gateway's self-signed cert (testbed) */
    /* lift flow control so the link is the bottleneck (see gateway note) */
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_data, 512ULL*1024*1024);
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_stream_data_uni, 128ULL*1024*1024);
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_stream_data_bidi_local, 16ULL*1024*1024);
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_stream_data_bidi_remote, 16ULL*1024*1024);
    picoquic_set_max_data_control(quic, 512ULL*1024*1024);
    picoquic_set_cwin_max(quic, 256ULL*1024*1024);   /* don't cap per-path cwin -> let 4G grow */

    picoquic_cnx_t* cnx = picoquic_create_cnx(quic, picoquic_null_connection_id, picoquic_null_connection_id,
        (struct sockaddr*)&server_addr, now, 0, AGRI_ALPN, AGRI_ALPN, 1);
    if (cnx == NULL) { fprintf(stderr, "[sensor] could not create cnx\n"); picoquic_free(quic); return 1; }
    picoquic_set_callback(cnx, agri_client_cb, &ctx);
    if (picoquic_start_client_cnx(cnx) != 0) { fprintf(stderr, "[sensor] could not start cnx\n"); picoquic_free(quic); return 1; }
    ctx.cnx = cnx;
    ctx.stream_id = picoquic_get_next_local_stream_id(cnx, 0);   /* client-initiated bidi stream */
    /* The JSON records (telemetry + the runner's health check) are tiny but must never be starved
     * by the saturating bulk streams — give the records/control stream the highest priority. */
    if (ctx.bulk) picoquic_set_stream_priority(cnx, ctx.stream_id, 0);
    if (ctx.steer_mode == 6) {
        /* custom LSTM-weighted scheduler: ONE stream, NOT pinned — the scheduler splits its
         * packets across both paths in proportion to the per-path LSTM weights set each tick. */
        picoquic_enable_lstm_scheduler(cnx, 1);
        printf("[sensor] custom LSTM-weighted multipath scheduler enabled\n");
    }
    if (ctx.bulk) {
        ctx.bulk_stream_id = picoquic_get_next_local_stream_id(cnx, 1);
        picoquic_mark_active_stream(cnx, ctx.bulk_stream_id, 1, NULL);
        if (ctx.steer_mode != 5 && ctx.steer_mode != 6)
            picoquic_set_stream_path_affinity(cnx, ctx.bulk_stream_id, 0);  /* mp: stream1->WiFi */
        if ((ctx.steer_mode == 4 || ctx.steer_mode == 5) && ctx.has_4g) {
            ctx.bulk_stream_id2 = picoquic_get_next_local_stream_id(cnx, 1);
            picoquic_mark_active_stream(cnx, ctx.bulk_stream_id2, 1, NULL);
        }
        if (ctx.steer_mode == 5) {
            /* PRIORITY mode: stream1 = priority (high QUIC priority), stream2 = non-priority
             * (background). Paths are assigned per tick from the LSTM (prio->best path). */
            picoquic_set_stream_priority(cnx, ctx.bulk_stream_id, 1);     /* high priority */
            picoquic_set_stream_priority(cnx, ctx.bulk_stream_id2, 200);  /* background */
            printf("[sensor] PRIORITY: prio=stream %llu (prio 1), non-prio=stream %llu (prio 200)\n",
                   (unsigned long long)ctx.bulk_stream_id, (unsigned long long)ctx.bulk_stream_id2);
        } else if (ctx.steer_mode == 4 && ctx.has_4g) {
            printf("[sensor] BULK aggregation: stream %llu->WiFi, stream %llu->4G (after probe)\n",
                   (unsigned long long)ctx.bulk_stream_id, (unsigned long long)ctx.bulk_stream_id2);
        }
    }

    signal(SIGTERM, on_stop_signal);
    signal(SIGINT, on_stop_signal);
    printf("[sensor] picoquic MP-QUIC client -> %s:%d (alpn=%s) model=%s 4g=%s\n",
        srv_wifi, port, AGRI_ALPN, model, ctx.has_4g ? "yes" : "no");
    int ret = picoquic_packet_loop(quic, 0, server_addr.ss_family, 0, 0, 0, agri_loop_cb, &ctx);
    if (stop_requested) { printf("[sensor] stopped by signal\n"); ret = 0; }
    printf("[sensor] exit ret=%d\n", ret);

    if (ctx.lstm) lstm_free(ctx.lstm);
    picoquic_free(quic);
    return ret;
}
