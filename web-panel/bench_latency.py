#!/usr/bin/env python3
"""Measure web-panel responsiveness: event-loop stalls and log delivery delay.

Run on the Docker host while app.py is running:
  python3 bench_latency.py --base http://127.0.0.1:<port> --password <pw> [--seconds 20]
If the container does not exist, a busybox container printing "seq=N" every 0.5 s is spawned
under that name (it must be one of app.py's CONTAINERS) and removed afterwards.
The websocket scenario runs last: on a panel that blocks its event loop it freezes the whole
panel until the log source stops, which the final container removal takes care of.
"""

import argparse
import asyncio
import json
import statistics
import time
import urllib.request
from datetime import datetime, timezone

import docker
import websockets

LOG_CMD = 'i=0; while true; do echo "seq=$i"; i=$((i+1)); sleep 0.5; done'
TIMED_OUT = float("inf")


def http(base, path, token=None, body=None, timeout=60):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(base + path, data=body, headers=headers)
    t0 = time.perf_counter()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        payload = resp.read()
    return (time.perf_counter() - t0) * 1000, payload


def docker_ts(stamp):
    # RFC3339Nano from Docker -> epoch seconds (microsecond precision is enough)
    date, frac = stamp.rstrip("Z").split(".")
    return (
        datetime.fromisoformat(f"{date}.{frac[:6]}")
        .replace(tzinfo=timezone.utc)
        .timestamp()
    )


def summary(name, samples):
    if not samples:
        return f"{name:<34} no samples"
    ok = sorted(x for x in samples if x != TIMED_OUT)
    timeouts = len(samples) - len(ok)
    if not ok:
        return f"{name:<34} n={len(samples):<4} all requests timed out (panel unresponsive)"
    p95 = ok[min(len(ok) - 1, int(len(ok) * 0.95))]
    line = (
        f"{name:<34} n={len(samples):<4} p50={statistics.median(ok):8.1f}ms"
        f"  p95={p95:8.1f}ms  max={ok[-1]:8.1f}ms"
    )
    return line + (f"  timeouts={timeouts}" if timeouts else "")


async def probe_health(base, seconds, timeout=3):
    samples, end = [], time.perf_counter() + seconds
    while time.perf_counter() < end:
        try:
            ms, _ = await asyncio.to_thread(
                http, base, "/api/health", None, None, timeout
            )
        except OSError:  # URLError and socket timeouts both subclass OSError
            ms = TIMED_OUT
        samples.append(ms)
        await asyncio.sleep(0.05)
    return samples


async def poll_status(base, token, seconds, interval=2.0):
    samples, end = [], time.perf_counter() + seconds
    while time.perf_counter() < end:
        ms, _ = await asyncio.to_thread(http, base, "/api/status", token)
        samples.append(ms)
        await asyncio.sleep(interval)
    return samples


async def ws_log_delays(base, token, container, seconds, since):
    delays = []
    url = base.replace("http", "ws", 1) + f"/api/ws/logs/{container}?token={token}"
    async with websockets.connect(url) as ws:
        end = time.perf_counter() + seconds
        while (remaining := end - time.perf_counter()) > 0:
            try:
                msg = await asyncio.wait_for(ws.recv(), timeout=remaining)
            except asyncio.TimeoutError:
                break
            now = time.time()
            data = json.loads(msg)
            if data.get("type") != "log" or " seq=" not in data["line"]:
                continue
            ts = docker_ts(data["line"].split(" ", 1)[0])
            if ts >= since:
                delays.append((now - ts) * 1000)
    return delays


async def poll_log_delays(
    base, token, container, docker_container, seconds, since, interval=2.0
):
    first_seen, end = {}, time.perf_counter() + seconds
    while time.perf_counter() < end:
        _, body = await asyncio.to_thread(
            http, base, f"/api/logs/{container}?tail=50", token
        )
        now = time.time()
        for line in json.loads(body).get("logs", "").splitlines():
            if line.startswith("seq="):
                first_seen.setdefault(line, now)
        await asyncio.sleep(interval)
    delays = []
    for raw in docker_container.logs(timestamps=True).decode().splitlines():
        stamp, _, line = raw.partition(" ")
        ts = docker_ts(stamp)
        if line in first_seen and ts >= since:
            delays.append((first_seen[line] - ts) * 1000)
    return delays


def ensure_container(client, name):
    try:
        return client.containers.get(name), False
    except docker.errors.NotFound:
        return client.containers.run(
            "busybox", ["sh", "-c", LOG_CMD], name=name, detach=True
        ), True


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:8080")
    ap.add_argument("--password", required=True)
    ap.add_argument("--container", default="sim2")
    ap.add_argument("--seconds", type=float, default=20)
    ap.add_argument(
        "--tabs", type=int, default=4, help="concurrent /api/status pollers"
    )
    args = ap.parse_args()
    base, secs = args.base.rstrip("/"), args.seconds

    _, body = http(
        base, "/api/login", body=json.dumps({"password": args.password}).encode()
    )
    token = json.loads(body)["token"]
    dc = docker.from_env()
    container, spawned = ensure_container(dc, args.container)
    try:
        await asyncio.sleep(2)
        print(summary("health (idle)", await probe_health(base, secs)))

        health, *pollers = await asyncio.gather(
            probe_health(base, secs),
            *[poll_status(base, token, secs) for _ in range(args.tabs)],
        )
        print(summary(f"health + {args.tabs} status pollers", health))
        print(summary("/api/status itself", [x for p in pollers for x in p]))

        since = time.time()
        delays = await poll_log_delays(
            base, token, args.container, container, secs, since
        )
        print(summary("log delay via 2s polling", delays))

        since = time.time()
        health, delays = await asyncio.gather(
            probe_health(base, secs),
            ws_log_delays(base, token, args.container, secs, since),
            return_exceptions=True,
        )
        print(summary("health + log websocket open", health))
        if isinstance(delays, Exception):
            print(f"{'log delay via websocket':<34} FAILED: {delays!r}")
        else:
            print(summary("log delay via websocket", delays))
    finally:
        if spawned:
            container.remove(force=True)


if __name__ == "__main__":
    asyncio.run(main())
