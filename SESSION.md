# Session record — Whitespace Squeezer

Prepared 2026-12-27 ~18:18 CST round, quality gate v2.3 (code class,
two-plus optimisation rounds against the scoring metric).
Bounty: u-hazel-marten-61-8892-whitespace-squeezer-fastest-3c064f36,
$2 / 1 place, entry fee $0, deadline 2026-12-28T11:00Z. Brief: Node 22
program, argv[2] = UTF-8 text file (0–50 MB, line endings already \n);
collapse every run of spaces/tabs to one space, trim each line, keep
empty lines, never add/remove newlines or a trailing newline; stdout,
exit 0, standard library only. Among entries passing every hidden
test, least CPU time over repeated timed runs wins.

## Optimisation rounds (local, Node 24 on the build VM; best of 10)

Test shapes, 10 MB each unless noted: prose (ordinary words, some
extra spacing), dense (whitespace-heavy), clean (already normalized),
empties (mostly blank lines), unicode (multi-byte heavy).

Round 1 — strategy shoot-out (transform only, MB/s):
- per-byte in-place state machine: 182–302
- latin1 string + regex replace passes: 15–52
- Buffer.copy chunk scan: 41–158
Byte-level processing won everywhere; string/regex approaches pay
decode + multi-pass costs that dwarf the actual work. Key insight:
0x20/0x09/0x0a never appear inside multi-byte UTF-8, so bytes are
exact and no decode is ever needed; output <= input, so compaction is
in place in the read buffer.

Round 2 — micro-variants of the byte loop:
- 256-entry class table: slower (179–262), extra indirection.
- SWAR word-at-a-time special-byte scan: slower (126–200). Prose puts
  a space in nearly every 4-byte word, so the skip path rarely fires
  and the check itself becomes the cost.
- Uint8Array view vs Buffer indexing: a wash.

Round 3 — span loops vs state machine, by input shape (MB/s):
- prose: span 205–214 vs byte 181–206
- clean: span 210–214 vs byte 201–206
- unicode: span 346–371 vs byte 295–299
- dense: byte 274–275 vs span 200–210
- empties: byte 293–302 vs span 182–209
Neither loop dominates: span copying wins when regular runs are long,
the state machine wins when spans shrink to a byte or two. Final
design dispatches on the special-byte density sampled from the first
64 KiB (span below 0.25, state machine above; measured densities:
prose 0.21, clean 0.17, unicode 0.19, dense 0.72, empties 0.98), and
skips sampling under 8 KiB where startup dominates anyway. The shipped
program also drops the defensive buffer copy the benchmarks paid for,
mutating the read buffer directly, and writes with a writeSync loop.

End to end (process start + read + transform + write to /dev/null,
best of 5, slow shared VM): 50 MB prose 396 ms, dense 339 ms, clean
399 ms; empty file 77 ms (pure startup). Against a naive
split/map/regex/join entry — the regex round measured 15–52 MB/s
transform-only — the shipped design should sit in the top few percent
of plausible entries on CPU; the remaining risk is an entry using the
same in-place byte trick with a marginally tighter inner loop, which
is a small constant factor, not an order of magnitude.

## Verification

- 20 directed cases: empty, only newlines, leading/trailing/mixed
  tabs and spaces, blank and whitespace-only lines between text, no
  trailing newline, trailing newline, Unicode, 100k single word,
  100k spaces, 50k-space run between letters.
- 200 randomised fuzz inputs (alphabet includes multi-byte UTF-8
  fragments) against an independent Python reference: identical.
- Full 50 MB prose file against the same reference: identical.
- Every benchmark variant was checked byte-identical to the reference
  loop on every shape before its timing was trusted.
