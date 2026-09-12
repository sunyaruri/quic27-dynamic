#!/usr/bin/env python3
"""
Live handover predictor sidecar for the quic27-dynamic testbed.

The Go client (agri-sensor) POSTs its raw per-tick observation; this service
derives the EXACT 10 features the LSTM was trained on (ported 1:1 from the awk
extractor in test-agriculture-dualpath.sh), maintains a 10-step window per client,
runs model.onnx (standardization baked in), and returns whether a handover is imminent.

Endpoints:
  POST /predict   body: {"client_id","rssi","distance","wifi_lost"(bool, opt),
                         "handover_now"(bool, opt -> resets time_since_last_handover)}
                  resp: {"ready","prob","imminent","features"}
  GET  /health    -> {"status","model","window","threshold"}
  --selftest      verify feature derivation reproduces the training CSV columns

Env: MODEL=/model/model.onnx  META=/model/model_meta.json  RSSI_THRESHOLD=-85  PORT=8088
"""
import os, json, math, sys
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

FEATURES = ["distance", "rssi", "rssi_trend", "rssi_acceleration", "packet_loss_rate",
            "throughput", "connection_type", "direction", "time_since_last_handover",
            "distance_to_threshold"]
WINDOW = 10
THRESH_RSSI = float(os.environ.get("RSSI_THRESHOLD", "-85"))
MODEL = os.environ.get("MODEL", "/model/model.onnx")
META = os.environ.get("META", "/model/model_meta.json")
PORT = int(os.environ.get("PORT", "8088"))
TICK = 3.0  # seconds per sample (matches client interval & training cadence)


def step_loss(rssi):
    for thr, v in [(-65, 0.0), (-72, 0.02), (-78, 0.08), (-82, 0.20),
                   (-85, 0.35), (-88, 0.55), (-92, 0.75)]:
        if rssi > thr:
            return v
    return 0.95


def step_tp(rssi):
    for thr, v in [(-55, 50.0), (-65, 45.0), (-70, 35.0), (-75, 22.0),
                   (-80, 12.0), (-85, 6.0), (-90, 2.0)]:
        if rssi > thr:
            return v
    return 0.1


def dist_to_threshold(dist):
    d_thresh = 10 ** ((-35 - THRESH_RSSI) / (10 * 3))
    if d_thresh < 10:
        d_thresh = 10
    return dist - d_thresh


class ClientState:
    """Per-client rolling state; mirrors the awk BEGIN/UPDATE blocks."""
    def __init__(self):
        self.prev_rssi = -35.0
        self.prev_trend = 0.0
        self.prev_dist = 0.0
        self.secs_since_ho = 999.0
        self.win = deque(maxlen=WINDOW)

    def features(self, rssi, dist, wifi_lost, handover_now):
        if wifi_lost:
            rssi = -95.0
        trend = (rssi - self.prev_rssi) / 3.0
        accel = (trend - self.prev_trend) / 3.0
        if self.prev_dist > 0:
            direction = 1 if dist > self.prev_dist + 1 else (-1 if dist < self.prev_dist - 1 else 0)
        else:
            direction = 1
        if handover_now:
            self.secs_since_ho = 0.0
        elif self.secs_since_ho != 999.0:
            self.secs_since_ho += TICK
        pl = step_loss(rssi)
        tp = step_tp(rssi)
        conn = 1 if rssi > THRESH_RSSI else 0        # wifi=1, 4g=0 (training encoding)
        d2t = dist_to_threshold(dist)
        feat = [float(dist), float(rssi), trend, accel, pl, tp, float(conn),
                float(direction), float(self.secs_since_ho), d2t]
        self.prev_rssi, self.prev_trend, self.prev_dist = rssi, trend, dist
        return feat


class Predictor:
    def __init__(self):
        import onnxruntime as ort
        self.sess = ort.InferenceSession(MODEL, providers=["CPUExecutionProvider"])
        self.iname = self.sess.get_inputs()[0].name
        self.thr = json.load(open(META)).get("threshold", 0.5) if os.path.exists(META) else 0.5
        self.clients = {}

    def predict(self, body):
        cid = str(body.get("client_id", "default"))
        st = self.clients.setdefault(cid, ClientState())
        feat = st.features(float(body["rssi"]), float(body["distance"]),
                           bool(body.get("wifi_lost", False)), bool(body.get("handover_now", False)))
        st.win.append(feat)
        if len(st.win) < WINDOW:
            return {"ready": False, "prob": 0.0, "imminent": 0, "features": feat}
        x = np.asarray([list(st.win)], dtype=np.float32)        # (1, 10, 10)
        prob = float(self.sess.run(None, {self.iname: x})[0].ravel()[0])
        return {"ready": True, "prob": round(prob, 4),
                "imminent": int(prob > self.thr), "features": feat}


def make_handler(pred):
    class H(BaseHTTPRequestHandler):
        def _send(self, code, obj):
            b = json.dumps(obj).encode()
            self.send_response(code); self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)
        def do_GET(self):
            if self.path == "/health":
                self._send(200, {"status": "ok", "model": MODEL, "window": WINDOW, "threshold": pred.thr})
            else:
                self._send(404, {"error": "not found"})
        def do_POST(self):
            if self.path != "/predict":
                return self._send(404, {"error": "not found"})
            try:
                n = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(n) or b"{}")
                self._send(200, pred.predict(body))
            except Exception as e:
                self._send(400, {"error": repr(e)})
        def log_message(self, *a): pass
    return H


def selftest(csv):
    """Verify derived features reproduce the training CSV (deterministic columns)."""
    import pandas as pd
    df = pd.read_csv(csv)
    df = df[df["vm"] == sorted(df["vm"].unique())[0]] if "vm" in df.columns else df
    df = df.groupby("session", sort=False).head(400) if "session" in df.columns else df.head(400)
    st = ClientState(); ok = 0; bad = 0
    for _, r in df.iterrows():
        f = st.features(r["rssi"], r["distance"], r["rssi"] <= -95, False)
        ref = {"rssi_trend": r["rssi_trend"], "rssi_acceleration": r["rssi_acceleration"],
               "packet_loss_rate": r["packet_loss_rate"], "throughput": r["throughput"],
               "connection_type": 1 if str(r["connection_type"]).lower() == "wifi" else 0,
               "direction": r["direction"], "distance_to_threshold": r["distance_to_threshold"]}
        got = {"rssi_trend": f[2], "rssi_acceleration": f[3], "packet_loss_rate": f[4],
               "throughput": f[5], "connection_type": f[6], "direction": f[7], "distance_to_threshold": f[9]}
        match = all(abs(got[k] - ref[k]) < 0.05 for k in ref)
        ok += match; bad += (not match)
    print(f"selftest: {ok} match / {bad} mismatch (deterministic feature derivation vs training CSV)")
    return bad == 0


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        csv = sys.argv[sys.argv.index("--selftest") + 1] if len(sys.argv) > sys.argv.index("--selftest") + 1 else "../combined_lstm_training_ready.csv"
        sys.exit(0 if selftest(csv) else 1)
    pred = Predictor()
    print(f"predictor up on :{PORT} | model={MODEL} | threshold={pred.thr} | rssi_thresh={THRESH_RSSI}", flush=True)
    ThreadingHTTPServer(("0.0.0.0", PORT), make_handler(pred)).serve_forever()
