#!/usr/bin/env python3
"""analyze_runs.py — aggregate predictive/reactive/off testbed runs into paper metrics.

Reads results/<seed>_<mode>/{server.log,client.log} produced by run-comparison.sh and emits:
  - a per-run CSV (results/summary.csv)
  - a mean±std comparison table per steer mode

Metrics per run (from the gateway-received JSON records + client log):
  records_recv / records_exp / records_lost  (continuity; lost = gap in seq received by gateway)
  max_gap                                     (largest consecutive run of lost seqs)
  wifi / 4g                                   (records that arrived on each path: proof of steer)
  predictions                                 (PREDICT imminent events in the client log)
  lead_s                                      (seconds between first PREDICT and the -85 crossing)
"""
import csv, glob, json, os, re, statistics, sys

RESULTS = sys.argv[1] if len(sys.argv) > 1 else "results"

def parse_server(path):
    recs = []
    if not os.path.exists(path):
        return recs
    with open(path, errors="ignore") as f:
        for line in f:
            m = re.search(r'\{"seq":\d+.*?\}', line)
            if not m:
                continue
            try:
                rec = json.loads(m.group(0))
            except Exception:
                continue
            rt = re.search(r'rt=(\d+)', line)        # gateway receive time (us)
            rec["rt"] = int(rt.group(1)) if rt else None
            recs.append(rec)
    return recs

def parse_client_lead(path):
    """Lead time = (sim-time of -85 crossing) - (sim-time of first PREDICT imminent), in ticks*3s.
    Uses tick ordering in the client log: each '[sensor] dist=.. rssi=..' line is one 3s tick."""
    if not os.path.exists(path):
        return None, 0, 0
    first_pred_tick = None
    cross_tick = None
    tick = -1
    preds = 0
    switches = 0          # total path changes (4G<->WiFi): the ping-pong / churn metric
    with open(path, errors="ignore") as f:
        for line in f:
            if "STEER ->" in line:
                switches += 1
                continue
            if "[sensor] dist=" in line:
                tick += 1
                m = re.search(r'rssi=(-?\d+)', line)
                if "PREDICT imminent" in line:
                    preds += 1
                    if first_pred_tick is None:
                        first_pred_tick = tick
                if m and cross_tick is None and int(m.group(1)) <= -85:
                    cross_tick = tick
    lead = (cross_tick - first_pred_tick) * 3.0 if (first_pred_tick is not None and cross_tick is not None) else None
    return lead, preds, switches

def metrics(d):
    server = parse_server(os.path.join(d, "server.log"))
    seqs = sorted(set(r["seq"] for r in server))
    recv = len(seqs)
    if recv:
        exp = seqs[-1] - seqs[0] + 1
        lost = exp - recv
        max_gap = 0
        for a, b in zip(seqs, seqs[1:]):
            max_gap = max(max_gap, b - a - 1)
    else:
        exp = lost = max_gap = 0
    wifi = sum(1 for r in server if r.get("path") == 0)
    g4 = sum(1 for r in server if r.get("path") == 1)
    # Handover stall: max gap between consecutive gateway RECEIVE timestamps (nominal cadence 3s).
    rts = sorted(r["rt"] for r in server if r.get("rt") is not None)
    max_stall = 0.0
    if len(rts) >= 2:
        max_stall = max((b - a) / 1e6 for a, b in zip(rts, rts[1:]))
    lead, preds, switches = parse_client_lead(os.path.join(d, "client.log"))
    # Aggregate THROUGHPUT (BULK runs): gateway prints "THROUGHPUT X Mbps (total Y MB)" ~1/s.
    mbps_vals, total_mb = [], 0.0
    sp = os.path.join(d, "server.log")
    if os.path.exists(sp):
        for line in open(sp, errors="ignore"):
            m = re.search(r'THROUGHPUT ([\d.]+) Mbps.*total ([\d.]+) MB', line)
            if m:
                mbps_vals.append(float(m.group(1)))
                total_mb = float(m.group(2))
    mbps = None
    if mbps_vals:
        steady = mbps_vals[2:] if len(mbps_vals) > 3 else mbps_vals   # drop ramp-up samples
        mbps = sum(steady) / len(steady)
    return dict(recv=recv, exp=exp, lost=lost, max_gap=max_gap, max_stall=max_stall,
                wifi=wifi, g4=g4, preds=preds, lead=lead, switches=switches,
                mbps=mbps, total_mb=total_mb)

def main():
    rows = []
    for d in sorted(glob.glob(os.path.join(RESULTS, "*_*"))):
        if not os.path.isdir(d):
            continue
        base = os.path.basename(d)
        m = re.match(r'seed(\d+)_(\w+)$', base)
        if not m:
            continue
        seed, mode = m.group(1), m.group(2)
        r = metrics(d)
        r.update(seed=seed, mode=mode)
        rows.append(r)

    if not rows:
        print("no result dirs found in", RESULTS); return

    cols = ["seed", "mode", "recv", "exp", "lost", "max_gap", "max_stall", "wifi", "g4", "switches", "preds", "lead", "mbps", "total_mb"]
    has_tput = any(r.get("mbps") is not None for r in rows)
    csv_path = os.path.join(RESULTS, "summary.csv")
    with open(csv_path, "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols)
        w.writeheader()
        for r in rows:
            w.writerow({c: ("" if r.get(c) is None else r.get(c)) for c in cols})

    print(f"\nPer-run results ({csv_path}):")
    thead = f" {'Mbps':>6} {'MB':>6}" if has_tput else ""
    print(f"{'seed':>5} {'mode':>10} {'recv':>5} {'lost':>5} {'stall_s':>8} {'wifi':>5} {'4g':>4} {'switch':>6} {'lead_s':>7}{thead}")
    for r in rows:
        lead = "-" if r["lead"] is None else f"{r['lead']:.0f}"
        t = (f" {r['mbps']:>6.1f} {r['total_mb']:>6.1f}" if (has_tput and r.get("mbps") is not None)
             else (f" {'-':>6} {'-':>6}" if has_tput else ""))
        print(f"{r['seed']:>5} {r['mode']:>10} {r['recv']:>5} {r['lost']:>5} {r['max_stall']:>8.1f} {r['wifi']:>5} {r['g4']:>4} {r['switches']:>6} {lead:>7}{t}")

    print("\nAggregate by mode (mean ± std over seeds):")
    thead = f" {'Mbps':>12}" if has_tput else ""
    print(f"{'mode':>10} {'n':>3} {'max_stall_s':>13} {'lost':>9} {'switches':>10} {'lead_s':>7}{thead}")
    for mode in ("off", "reactive", "threshold", "predictive", "multipath"):
        mr = [r for r in rows if r["mode"] == mode]
        if not mr:
            continue
        def ms(key):
            vals = [r[key] for r in mr if r[key] is not None]
            if not vals:
                return "-"
            if len(vals) == 1:
                return f"{vals[0]:.1f}"
            return f"{statistics.mean(vals):.1f}±{statistics.pstdev(vals):.1f}"
        t = f" {ms('mbps'):>12}" if has_tput else ""
        print(f"{mode:>10} {len(mr):>3} {ms('max_stall'):>13} {ms('lost'):>9} {ms('switches'):>10} {ms('lead'):>7}{t}")

    if has_tput:
        print("\n(BULK throughput: 'Mbps' = steady-state aggregate goodput at the gateway; "
              "multipath should exceed single-path/off by the 4G contribution.)")

if __name__ == "__main__":
    main()
