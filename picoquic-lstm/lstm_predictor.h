/* lstm_predictor.h — edge LSTM handover predictor for picoquic (ONNX Runtime C API).
 *
 * Self-contained: derives the 10 training features from raw RSSI/distance (1:1 port of
 * the awk extractor / predict_server.py, verified 99.6% feature parity) and runs model.onnx
 * (standardization baked in -> feed raw features). One predictor instance per QUIC connection.
 */
#ifndef LSTM_PREDICTOR_H
#define LSTM_PREDICTOR_H

#define LSTM_WINDOW   10   /* time steps */
#define LSTM_NFEAT    10   /* features per step */

typedef struct lstm_predictor lstm_predictor_t;

/* Create a predictor. model_path -> output/model.onnx. threshold from model_meta.json (e.g. 0.75).
 * rssi_threshold matches training (-85). Returns NULL on failure. */
lstm_predictor_t *lstm_init(const char *model_path, double threshold, double rssi_threshold);

/* Feed one 3s-tick observation, update the rolling window, and predict.
 *   wifi_lost     : 1 if WiFi link is down (forces rssi=-95, as in the awk)
 *   handover_now  : 1 to reset time_since_last_handover (call once when a migration happens)
 *   out_prob      : (optional) receives P(handover_imminent)
 * Returns: 1 = imminent, 0 = not imminent, -1 = window not full yet (need 10 ticks). */
int lstm_update_and_predict(lstm_predictor_t *p, double rssi, double distance,
                            int wifi_lost, int handover_now, double *out_prob);

void lstm_free(lstm_predictor_t *p);

#endif /* LSTM_PREDICTOR_H */
