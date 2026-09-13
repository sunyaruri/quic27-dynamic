"""Reassemble container log lines from a docker log stream.

Docker streams whole frames for non-TTY containers but single bytes for TTY ones, and the
testbed containers run with tty: true. Without reassembly every byte reached the browser as its
own log line. Self-check: python log_lines.py
"""

import codecs
from typing import Iterable, Iterator


def iter_log_lines(chunks: Iterable[bytes]) -> Iterator[str]:
    """Yield complete lines; the incremental decoder keeps multi-byte UTF-8 characters intact."""
    decoder = codecs.getincrementaldecoder("utf-8")(errors="replace")
    pending = ""
    for chunk in chunks:
        pending += decoder.decode(chunk)
        *complete, pending = pending.split("\n")
        yield from complete
    pending += decoder.decode(b"", final=True)
    if pending:
        yield pending


if __name__ == "__main__":
    text = "2026-09-13T11:27:15Z [sensor] RTT=205.9 ms — ok\r\nsecond line\npartial"
    raw = text.encode()
    expected = [
        "2026-09-13T11:27:15Z [sensor] RTT=205.9 ms — ok\r",
        "second line",
        "partial",
    ]
    assert list(iter_log_lines(raw[i : i + 1] for i in range(len(raw)))) == expected
    assert list(iter_log_lines([raw])) == expected
    print("log_lines self-check OK")
