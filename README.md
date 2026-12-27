# makefun-whitespace-squeezer

[![make.fun · u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/yangguang155/makefun-whitespace-squeezer/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36/yangguang155/makefun-whitespace-squeezer/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)

The fastest Node 22 whitespace normalizer I could build: every run of
spaces/tabs collapses to a single space, each line is trimmed, empty
lines stay empty, and the newline structure is preserved exactly —
nothing added, nothing removed, no invented trailing newline.

## Run it

```bash
node main.js input.txt
```

The one command-line argument is the path to a UTF-8 text file
(0 bytes to 50 MB, line endings already `\n`). Normalized bytes go to
stdout, exit code 0. Standard library only, no network.

## Design

All work happens on raw bytes, in place, in the buffer the file was
read into. Space (`0x20`), tab (`0x09`) and newline (`0x0a`) never
occur inside a multi-byte UTF-8 sequence, so byte processing is exact
for any UTF-8 input; the output is never longer than the input, so a
single compaction pass needs no second allocation and no string decode
or re-encode anywhere.

Two single-pass loops survived benchmarking (full tables in
[SESSION.md](SESSION.md)):

- a **span loop** that copies regular-text runs in a tight inner loop
  and skips whitespace runs the same way — best on prose-like text;
- a **per-byte state machine** — best when whitespace and newlines are
  dense, where spans shrink to a byte or two and span overhead loses.

The program samples the special-byte (space/tab/newline) density of
the first 64 KiB and dispatches: below 0.25 the span loop, otherwise
the state machine. Losing approaches, measured on the same inputs:
regex replacement over a latin1 string (15–52 MB/s), `Buffer.copy`
chunking (41–158 MB/s), a 256-entry class table, and a SWAR
word-at-a-time scan — the last loses because ordinary prose puts a
space in nearly every 4-byte word, so the fast path rarely fires. The
shipped loops run at roughly 200–400 MB/s of transform throughput
locally, before process startup and I/O.

<sub>Entered on [make.fun](https://make.fun/bounty/u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36)</sub>
