/* scheduler_hook.c — how to wire the LSTM into picoquic's multipath path selection.
 *
 * This is a REFERENCE PATCH, not standalone. picoquic chooses the sending path in its
 * multipath send logic (see picoquic/sender.c / path.c — e.g. the function that iterates
 * cnx->path[] and picks the next path to send on, around picoquic_select_next_path_ex /
 * the multipath scheduling in picoquic_prepare_packet_ready). Insert the calls below there.
 *
 * Idea: keep the stock minRTT scheduler, but when the LSTM predicts an imminent WiFi->4G
 * handover, OVERRIDE the choice and prefer the 4G path so traffic is already on 4G before
 * WiFi degrades (proactive). Fail-open: if predictor is NULL/not-ready, use stock scheduler.
 */
#include "lstm_predictor.h"

/* One predictor per connection. Create at connection setup:
 *   ctx->lstm = lstm_init("/model/model.onnx", 0.75, -85.0);
 * Free at connection close: lstm_free(ctx->lstm);
 *
 * Feed it once per ~3s tick with the current radio observation (from the access layer / the
 * testbed signal model). In the testbed, RSSI/distance come from the same source the agri-sensor
 * uses; on real hardware, from the WiFi driver (e.g. iw/nl80211 RSSI) and a distance estimate.
 */

/* Returns the path index to send on, or -1 to defer to the stock scheduler. */
int lstm_choose_path(lstm_predictor_t *lstm,
                     double rssi, double distance, int wifi_lost,
                     int wifi_path_index, int cellular_path_index)
{
    if (lstm == NULL) return -1;                 /* no predictor -> stock scheduler */
    double prob = 0.0;
    int imminent = lstm_update_and_predict(lstm, rssi, distance, wifi_lost, 0, &prob);
    if (imminent == 1) {
        /* WiFi handover predicted 3-12s ahead: pre-shift to 4G */
        return cellular_path_index;
    }
    return -1;                                   /* not imminent -> stock minRTT picks */
}

/*
 * --- Pseudocode for the picoquic send path (in picoquic/sender.c) ---
 *
 *   int chosen = lstm_choose_path(cnx->ctx->lstm, rssi_now, dist_now, wifi_lost,
 *                                 WIFI_PATH_IDX, CELL_PATH_IDX);
 *   if (chosen >= 0 && cnx->path[chosen] is valid && validated) {
 *       next_path = cnx->path[chosen];          // proactive override
 *   } else {
 *       next_path = picoquic_minrtt_select(cnx); // stock scheduler (reactive baseline)
 *   }
 *
 * For the experiment, compile-time/env switch the override on/off to produce
 * reactive (baseline) vs predictive (proposed) runs from the same binary.
 */
