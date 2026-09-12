/* test_predictor.c — standalone check that the C predictor reproduces the Python reference.
 * Feeds the same degrading-RSSI scenario; expected (from predict_server.py, threshold 0.75):
 *   rssi=-76 -> prob~0.998 imminent=1 ; -80 -> ~0.984 imminent=1 ; -84 -> ~0.405 imminent=0 ; <=-88 -> ~0.000
 * Usage: ./test_predictor /path/to/model.onnx [threshold] [rssi_threshold]
 */
#include <stdio.h>
#include <stdlib.h>
#include "lstm_predictor.h"

int main(int argc, char **argv) {
    if (argc < 2) { fprintf(stderr, "usage: %s model.onnx [thr=0.75] [rssi_thr=-85]\n", argv[0]); return 2; }
    double thr = (argc > 2) ? atof(argv[2]) : 0.75;
    double rssi_thr = (argc > 3) ? atof(argv[3]) : -85.0;
    lstm_predictor_t *p = lstm_init(argv[1], thr, rssi_thr);
    if (!p) { fprintf(stderr, "lstm_init failed (model path? onnxruntime lib?)\n"); return 1; }

    printf("threshold=%.2f rssi_thresh=%.1f\n", thr, rssi_thr);
    for (int i = 0; i < 14; i++) {
        double rssi = -40 - i * 4;     /* -40 -> -92, tractor moving away */
        double dist = 20 + i * 25;
        double prob = 0;
        int imm = lstm_update_and_predict(p, rssi, dist, /*wifi_lost*/0, /*handover_now*/0, &prob);
        if (imm >= 0)
            printf("rssi=%4.0f dist=%3.0f -> prob=%.3f imminent=%d\n", rssi, dist, prob, imm);
        else
            printf("rssi=%4.0f dist=%3.0f -> (warming up window)\n", rssi, dist);
    }
    lstm_free(p);
    return 0;
}
