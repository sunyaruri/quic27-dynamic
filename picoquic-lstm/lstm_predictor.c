/* lstm_predictor.c — see lstm_predictor.h. Links against ONNX Runtime C API. */
#include "lstm_predictor.h"
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdio.h>
#include "onnxruntime_c_api.h"

#define TICK 3.0  /* seconds per sample; must match client interval & training cadence */
/* release any non-NULL status from a non-fatal Ort call (keeps -Wunused-result quiet) */
#define ORT_IGN(api, call) do { OrtStatus *_s = (api)->call; if (_s) (api)->ReleaseStatus(_s); } while (0)

struct lstm_predictor {
    const OrtApi *ort;
    OrtEnv *env;
    OrtSession *session;
    OrtMemoryInfo *mem;
    double threshold;
    double rssi_thresh;
    /* per-connection rolling feature state (mirrors predict_server.py ClientState) */
    double prev_rssi, prev_trend, prev_dist, secs_since_ho;
    float  win[LSTM_WINDOW][LSTM_NFEAT];
    int    count;   /* number of valid rows in win (capped at LSTM_WINDOW) */
};

/* ---- feature derivation (1:1 port of the awk / predict_server.py) ---- */
static double step_loss(double r) {
    if (r > -65) return 0.0;  if (r > -72) return 0.02; if (r > -78) return 0.08;
    if (r > -82) return 0.20; if (r > -85) return 0.35; if (r > -88) return 0.55;
    if (r > -92) return 0.75; return 0.95;
}
static double step_tp(double r) {
    if (r > -55) return 50.0; if (r > -65) return 45.0; if (r > -70) return 35.0;
    if (r > -75) return 22.0; if (r > -80) return 12.0; if (r > -85) return 6.0;
    if (r > -90) return 2.0;  return 0.1;
}
static double dist_to_threshold(lstm_predictor_t *p, double dist) {
    double d_thresh = pow(10.0, ((-35.0 - p->rssi_thresh) / (10.0 * 3.0)));
    if (d_thresh < 10.0) d_thresh = 10.0;
    return dist - d_thresh;
}

static void compute_features(lstm_predictor_t *p, double rssi, double dist,
                             int wifi_lost, int handover_now, float out[LSTM_NFEAT]) {
    if (wifi_lost) rssi = -95.0;
    double trend = (rssi - p->prev_rssi) / 3.0;
    double accel = (trend - p->prev_trend) / 3.0;
    double direction;
    if (p->prev_dist > 0)
        direction = (dist > p->prev_dist + 1) ? 1 : ((dist < p->prev_dist - 1) ? -1 : 0);
    else
        direction = 1;
    if (handover_now)             p->secs_since_ho = 0.0;
    else if (p->secs_since_ho != 999.0) p->secs_since_ho += TICK;
    double conn = (rssi > p->rssi_thresh) ? 1.0 : 0.0;   /* wifi=1, 4g=0 */
    /* order MUST match model_meta.json FEATURES */
    out[0] = (float)dist;
    out[1] = (float)rssi;
    out[2] = (float)trend;
    out[3] = (float)accel;
    out[4] = (float)step_loss(rssi);
    out[5] = (float)step_tp(rssi);
    out[6] = (float)conn;
    out[7] = (float)direction;
    out[8] = (float)p->secs_since_ho;
    out[9] = (float)dist_to_threshold(p, dist);
    p->prev_rssi = rssi; p->prev_trend = trend; p->prev_dist = dist;
}

lstm_predictor_t *lstm_init(const char *model_path, double threshold, double rssi_threshold) {
    lstm_predictor_t *p = (lstm_predictor_t *)calloc(1, sizeof(*p));
    if (!p) return NULL;
    p->ort = OrtGetApiBase()->GetApi(ORT_API_VERSION);
    p->threshold = threshold; p->rssi_thresh = rssi_threshold;
    p->prev_rssi = -35.0; p->prev_trend = 0.0; p->prev_dist = 0.0; p->secs_since_ho = 999.0;
    p->count = 0;
    if (p->ort->CreateEnv(ORT_LOGGING_LEVEL_WARNING, "lstm", &p->env) != NULL) goto fail;
    OrtSessionOptions *opt = NULL;
    ORT_IGN(p->ort, CreateSessionOptions(&opt));
    ORT_IGN(p->ort, SetIntraOpNumThreads(opt, 1));
    if (p->ort->CreateSession(p->env, model_path, opt, &p->session) != NULL) { p->ort->ReleaseSessionOptions(opt); goto fail; }
    p->ort->ReleaseSessionOptions(opt);
    if (p->ort->CreateCpuMemoryInfo(OrtArenaAllocator, OrtMemTypeDefault, &p->mem) != NULL) goto fail;
    return p;
fail:
    lstm_free(p);
    return NULL;
}

int lstm_update_and_predict(lstm_predictor_t *p, double rssi, double distance,
                            int wifi_lost, int handover_now, double *out_prob) {
    /* shift window up by one, append new row */
    for (int i = 1; i < LSTM_WINDOW; i++)
        memcpy(p->win[i - 1], p->win[i], sizeof(p->win[0]));
    compute_features(p, rssi, distance, wifi_lost, handover_now, p->win[LSTM_WINDOW - 1]);
    if (p->count < LSTM_WINDOW) p->count++;
    if (p->count < LSTM_WINDOW) return -1;   /* not enough history yet */

    int64_t shape[3] = {1, LSTM_WINDOW, LSTM_NFEAT};
    OrtValue *input = NULL, *output = NULL;
    ORT_IGN(p->ort, CreateTensorWithDataAsOrtValue(p->mem, p->win, sizeof(p->win), shape, 3,
                                                   ONNX_TENSOR_ELEMENT_DATA_TYPE_FLOAT, &input));
    const char *in_names[]  = {"window"};
    const char *out_names[] = {"probability"};
    OrtStatus *st = p->ort->Run(p->session, NULL, in_names, (const OrtValue *const *)&input, 1,
                                out_names, 1, &output);
    int result = -1;
    if (st == NULL) {
        float *prob = NULL;
        OrtStatus *gst = p->ort->GetTensorMutableData(output, (void **)&prob);
        if (gst == NULL && prob != NULL) {
            double pr = (double)prob[0];
            if (out_prob) *out_prob = pr;
            result = (pr > p->threshold) ? 1 : 0;
        } else if (gst != NULL) {
            p->ort->ReleaseStatus(gst);
        }
    } else {
        p->ort->ReleaseStatus(st);
    }
    if (output) p->ort->ReleaseValue(output);
    if (input)  p->ort->ReleaseValue(input);
    return result;
}

void lstm_free(lstm_predictor_t *p) {
    if (!p) return;
    if (p->ort) {
        if (p->mem)     p->ort->ReleaseMemoryInfo(p->mem);
        if (p->session) p->ort->ReleaseSession(p->session);
        if (p->env)     p->ort->ReleaseEnv(p->env);
    }
    free(p);
}
