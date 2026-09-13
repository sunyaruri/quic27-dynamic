/* agri_gateway.c — picoquic MP-QUIC server (replaces the Go agri-gateway).
 * A sensor-data SINK: receives JSON sensor records pushed by the client on a stream,
 * over a multipath QUIC connection (WiFi + 4G). No ML here — prediction is client-side.
 *
 * Build: see CMakeLists.txt. Run: ./agri_gateway <port> <cert.pem> <key.pem>
 */
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "picoquic.h"
#include "picoquic_bbr.h"
#include "picoquic_cubic.h"
#include "picoquic_utils.h"
#include "picoquic_packet_loop.h"

#define AGRI_ALPN "agri-quic"

/* Per-connection context: received-byte counter + throughput-report state + per-stream bytes
 * (so priority vs non-priority stream throughput can be reported separately). */
#define MAXS 8
typedef struct { uint64_t bytes_in; uint64_t records;
                 uint64_t last_report; uint64_t last_bytes;
                 uint64_t sid[MAXS]; uint64_t sbytes[MAXS]; uint64_t slast[MAXS]; int nstreams;
                 } agri_srv_ctx_t;

static int agri_server_cb(picoquic_cnx_t* cnx, uint64_t stream_id, uint8_t* bytes, size_t length,
    picoquic_call_back_event_t event, void* callback_ctx, void* v_stream_ctx)
{
    (void)v_stream_ctx;
    agri_srv_ctx_t* ctx = (agri_srv_ctx_t*)callback_ctx;

    /* First event on a fresh connection: install a per-connection context. */
    if (ctx == NULL || ctx == picoquic_get_default_callback_context(picoquic_get_quic_ctx(cnx))) {
        agri_srv_ctx_t* c = (agri_srv_ctx_t*)calloc(1, sizeof(agri_srv_ctx_t));
        if (c == NULL) { picoquic_close(cnx, PICOQUIC_ERROR_MEMORY); return -1; }
        picoquic_set_callback(cnx, agri_server_cb, c);
        ctx = c;
    }

    switch (event) {
    case picoquic_callback_stream_data:
    case picoquic_callback_stream_fin:
        if (length > 0) {
            ctx->bytes_in += length;
            uint64_t rt = picoquic_current_time();
            /* per-stream byte accounting */
            int idx = -1;
            for (int i = 0; i < ctx->nstreams; i++) if (ctx->sid[i] == stream_id) { idx = i; break; }
            if (idx < 0 && ctx->nstreams < MAXS) { idx = ctx->nstreams++; ctx->sid[idx] = stream_id; }
            if (idx >= 0) ctx->sbytes[idx] += length;
            /* The records ride the client BIDI stream ((id&3)==0); BULK filler rides a client
             * UNI stream ((id&3)==2) and is counted for throughput only, not logged as a record. */
            int is_bulk = ((stream_id & 3) == 2);
            if (!is_bulk) {
                ctx->records++;
                /* Parse seq + the client send-time (st) so we can echo them back. */
                char tmp[96]; size_t tn = length < 95 ? length : 95;
                memcpy(tmp, bytes, tn); tmp[tn] = 0;
                int rseq = -1; unsigned long long st = 0;
                sscanf(tmp, "{\"seq\":%d", &rseq);
                { char* p = strstr(tmp, "\"st\":"); if (p) sscanf(p, "\"st\":%llu", &st); }
                printf("[gateway] rt=%" PRIu64 " RECV stream %" PRIu64 " seq=%d: %.*s\n",
                    rt, stream_id, rseq, (int)(length > 160 ? 160 : length), (char*)bytes);
                /* IMMEDIATE response on the same (bidi) stream: echo seq + client send-time so the
                 * client can compute the round-trip = the condition (latency) of the path used. */
                char resp[96];
                int rn = snprintf(resp, sizeof(resp), "{\"ack\":%d,\"st\":%llu,\"srv_rt\":%" PRIu64 "}\n",
                                  rseq, st, rt);
                if (rn > 0) picoquic_add_to_stream(cnx, stream_id, (const uint8_t*)resp, (size_t)rn, 0);
                printf("[gateway] -> RESP seq=%d sent to client\n", rseq);
                fflush(stdout);
            }
            /* Periodic THROUGHPUT report (~1 s) — total + per (bulk) stream, so priority vs
             * non-priority stream throughput is visible. */
            if (ctx->last_report == 0) { ctx->last_report = rt; ctx->last_bytes = ctx->bytes_in; }
            else if (rt - ctx->last_report >= 1000000) {
                double dt = (double)(rt - ctx->last_report);
                double mbps = (double)(ctx->bytes_in - ctx->last_bytes) * 8.0 / dt;
                printf("[gateway] THROUGHPUT %.2f Mbps  (total %.2f MB)", mbps, ctx->bytes_in / 1e6);
                for (int i = 0; i < ctx->nstreams; i++) {
                    if ((ctx->sid[i] & 3) != 2) continue;   /* report bulk (uni) streams only */
                    double sm = (double)(ctx->sbytes[i] - ctx->slast[i]) * 8.0 / dt;
                    printf("  | stream %llu: %.2f Mbps", (unsigned long long)ctx->sid[i], sm);
                    ctx->slast[i] = ctx->sbytes[i];
                }
                printf("\n"); fflush(stdout);
                ctx->last_report = rt; ctx->last_bytes = ctx->bytes_in;
            }
        }
        break;
    case picoquic_callback_close:
    case picoquic_callback_application_close:
    case picoquic_callback_stateless_reset:
        printf("[gateway] connection closed (records=%" PRIu64 ", bytes=%" PRIu64 ")\n",
            ctx->records, ctx->bytes_in);
        free(ctx);
        picoquic_set_callback(cnx, NULL, NULL);
        break;
    case picoquic_callback_almost_ready:
    case picoquic_callback_ready:
        break;
    default:
        break;
    }
    return 0;
}

/* docker stop sends SIGTERM. As PID 1 in the container this process ignores it unless it has a
 * handler, and Docker then waits 10 s before SIGKILL. The handler only sets a flag; the packet
 * loop callback sees it and ends the loop, so the process exits cleanly and at once. */
static volatile sig_atomic_t stop_requested = 0;
static void on_stop_signal(int sig) { (void)sig; stop_requested = 1; }

static int agri_loop_cb(picoquic_quic_t* quic, picoquic_packet_loop_cb_enum cb_mode,
    void* callback_ctx, void* callback_arg) {
    (void)quic; (void)callback_ctx;
    if (stop_requested) return PICOQUIC_NO_ERROR_TERMINATE_PACKET_LOOP;
    if (cb_mode == picoquic_packet_loop_ready) {
        picoquic_packet_loop_options_t* opt = (picoquic_packet_loop_options_t*)callback_arg;
        if (opt) opt->do_time_check = 1;
    }
    else if (cb_mode == picoquic_packet_loop_time_check) {
        packet_loop_time_check_arg_t* a = (packet_loop_time_check_arg_t*)callback_arg;
        if (a->delta_t > 200000) a->delta_t = 200000;   /* wake at least every 200 ms to see a stop */
    }
    return 0;
}

int main(int argc, char** argv)
{
    if (argc < 4) { fprintf(stderr, "usage: %s <port> <cert.pem> <key.pem>\n", argv[0]); return 2; }
    int port = atoi(argv[1]);
    const char* cert = argv[2];
    const char* key = argv[3];
    agri_srv_ctx_t default_ctx = { 0 };

    uint64_t now = picoquic_current_time();
    picoquic_quic_t* quic = picoquic_create(64, cert, key, NULL, AGRI_ALPN,
        agri_server_cb, &default_ctx, NULL, NULL, NULL, now, NULL, NULL, NULL, 0);
    if (quic == NULL) { fprintf(stderr, "[gateway] could not create quic context\n"); return 1; }

    picoquic_set_cookie_mode(quic, 2);
    picoquic_set_default_congestion_algorithm(quic, picoquic_cubic_algorithm);  /* time-based cwin growth -> ramps the underused high-RTT 4G path */
    picoquic_set_default_multipath_option(quic, 1);   /* accept multipath (WiFi + 4G) */
    /* Lift flow control so the LINK (not the receive window) is the bottleneck — otherwise bulk
     * throughput is window-limited over these RTTs and a fast path shows no advantage. The gateway
     * is the receiver of the bulk uni streams, so its advertised stream/conn windows govern the
     * client send rate. */
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_data, 512ULL*1024*1024);
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_stream_data_uni, 128ULL*1024*1024);
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_stream_data_bidi_local, 16ULL*1024*1024);
    picoquic_set_default_tp_value(quic, picoquic_tp_initial_max_stream_data_bidi_remote, 16ULL*1024*1024);
    picoquic_set_max_data_control(quic, 512ULL*1024*1024);
    picoquic_set_cwin_max(quic, 256ULL*1024*1024);   /* don't cap per-path cwin -> let 4G grow */

    signal(SIGTERM, on_stop_signal);
    signal(SIGINT, on_stop_signal);
    printf("[gateway] picoquic MP-QUIC sink on port %d (alpn=%s)\n", port, AGRI_ALPN);
    int ret = picoquic_packet_loop(quic, port, 0, 0, 0, 0, agri_loop_cb, NULL);
    if (stop_requested) { printf("[gateway] stopped by signal\n"); ret = 0; }
    printf("[gateway] exit ret=%d\n", ret);
    picoquic_free(quic);
    return ret;
}
