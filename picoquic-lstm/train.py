#!/usr/bin/env python3
"""Train a provisional LSTM handover predictor and export it for lstm_predictor.c.

Data: vm4-csv*/lstm_enhanced.csv, one run per folder at 3 s ticks. The last run is held out
for validation. Output: model/model.onnx with input "window" float32 [N, 10, 10] of raw
features (standardization is baked into the graph) and output "probability" [N].

    pip install torch onnx onnxruntime numpy
    python picoquic-lstm/train.py
"""

import csv
import glob
import pathlib

import numpy as np
import onnxruntime as ort
import torch
from torch import nn

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "model" / "model.onnx"
# Order MUST match compute_features() in lstm_predictor.c.
FEATURES = [
    "distance",
    "rssi",
    "rssi_trend",
    "rssi_acceleration",
    "packet_loss_rate",
    "throughput",
    "connection_type",
    "direction",
    "time_since_last_handover",
    "distance_to_threshold",
]
WINDOW = 10
THRESHOLD = 0.75  # agri_sensor.c: lstm_init(model, 0.75, -85.0)
EPOCHS = 40
BATCH = 256
LR = 3e-3


def feature(row, col):
    if col == "connection_type":
        return (
            1.0 if row[col] == "wifi" else 0.0
        )  # wifi=1, 4g=0, as in lstm_predictor.c
    if col == "time_since_last_handover":
        # ponytail: agri_sensor.c always passes handover_now=0, so at runtime this feature stays
        # at its 999 start value. Train on that constant so the model cannot rely on it;
        # retrain if the client starts reporting handovers.
        return 999.0
    return float(row[col])


def load_run(path):
    """Sliding 10-tick windows of one run, each labelled by its last tick."""
    with open(path, newline="") as f:
        rows = list(csv.DictReader(f))
    x = np.array([[feature(r, c) for c in FEATURES] for r in rows], dtype=np.float32)
    y = np.array([float(r["handover_imminent"]) for r in rows], dtype=np.float32)
    idx = np.arange(len(rows) - WINDOW + 1)[:, None] + np.arange(WINDOW)
    return x[idx], y[WINDOW - 1 :]


class HandoverLSTM(nn.Module):
    def __init__(self, mean, std, hidden=32):
        super().__init__()
        self.register_buffer("mean", torch.from_numpy(mean))
        self.register_buffer("std", torch.from_numpy(std))
        self.lstm = nn.LSTM(len(FEATURES), hidden, batch_first=True)
        self.head = nn.Linear(hidden, 1)

    def logits(self, x):
        out, _ = self.lstm((x - self.mean) / self.std)
        return self.head(out[:, -1]).squeeze(-1)

    def forward(self, x):
        return torch.sigmoid(self.logits(x))


@torch.no_grad()
def report(model, x, y):
    pred = model(torch.from_numpy(x)).numpy() > THRESHOLD
    truth = y == 1
    tp = int(np.sum(pred & truth))
    precision = tp / max(int(pred.sum()), 1)
    recall = tp / max(int(truth.sum()), 1)
    f1 = 2 * precision * recall / max(precision + recall, 1e-9)
    return (
        f"precision={precision:.3f} recall={recall:.3f} f1={f1:.3f} "
        f"positives={int(truth.sum())}"
    )


def main():
    torch.manual_seed(0)
    runs = sorted(glob.glob(str(ROOT / "vm4-csv*" / "lstm_enhanced.csv")))
    train = [load_run(p) for p in runs[:-1]]
    x_val, y_val = load_run(runs[-1])
    x_train = np.concatenate([x for x, _ in train])
    y_train = np.concatenate([y for _, y in train])
    print(
        f"train {len(x_train)} windows from {len(train)} runs, "
        f"validate on {pathlib.Path(runs[-1]).parent.name}"
    )

    rows = x_train.reshape(-1, len(FEATURES))
    std = rows.std(0)
    std[std < 1e-6] = 1.0  # constant features map to 0
    model = HandoverLSTM(rows.mean(0), std)
    opt = torch.optim.Adam(model.parameters(), lr=LR)
    loss_fn = nn.BCEWithLogitsLoss()
    xt, yt = torch.from_numpy(x_train), torch.from_numpy(y_train)
    for epoch in range(1, EPOCHS + 1):
        model.train()
        for b in torch.randperm(len(xt)).split(BATCH):
            opt.zero_grad()
            loss_fn(model.logits(xt[b]), yt[b]).backward()
            opt.step()
        if epoch % 5 == 0:
            model.eval()
            print(f"epoch {epoch:2d}  val {report(model, x_val, y_val)}")

    model.eval()
    OUT.parent.mkdir(exist_ok=True)
    torch.onnx.export(
        model,
        torch.from_numpy(x_val[:1]),
        OUT,
        input_names=["window"],
        output_names=["probability"],
        dynamic_axes={"window": {0: "batch"}, "probability": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    sess = ort.InferenceSession(str(OUT), providers=["CPUExecutionProvider"])
    got = sess.run(["probability"], {"window": x_val})[0]
    with torch.no_grad():
        want = model(torch.from_numpy(x_val)).numpy()
    assert np.abs(got - want).max() < 1e-4, "ONNX export disagrees with torch"
    print(f"wrote {OUT} ({OUT.stat().st_size} bytes), onnxruntime matches torch")


if __name__ == "__main__":
    main()
