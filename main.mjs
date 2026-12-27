// Whitespace Squeezer (make.fun entry): fastest Node normalizer.
//
// Reads the UTF-8 text file named by argv[2] (line endings already \n)
// and writes the normalized bytes to stdout: every run of spaces/tabs
// collapses to one space, each line is trimmed, empty lines stay empty,
// newlines are neither added nor removed, and no trailing newline is
// invented. Exit code 0.
//
// Everything happens on raw bytes in the buffer the file was read into:
// space (0x20), tab (0x09) and newline (0x0a) never occur inside a
// multi-byte UTF-8 sequence, so byte-level processing is exact for any
// UTF-8 input, and the output is never longer than the input, so the
// compaction is done in place with no second allocation. Two single-
// pass loops were benchmarked against regex-on-latin1, Buffer.copy
// chunking, a class-table loop and a SWAR word-at-a-time loop (see
// SESSION.md): a span loop that copies regular runs in a tight inner
// loop wins when text is prose-like, while a plain per-byte state
// machine wins when whitespace/newlines are dense. The program samples
// the special-byte density of the first 64 KiB and dispatches.

import { readFileSync, writeSync } from 'node:fs';

// ESM entrypoint: main.ts simply re-imports this module, so running
// either `node main.ts <file>` or `node main.mjs <file>` executes the
// exact same code path with the same argv layout.
const b = readFileSync(process.argv[2]);
const n = b.length;
let w = 0;

function byteLoop() {
  let pending = false, lineStart = true;
  for (let i = 0; i < n; i++) {
    const c = b[i];
    if (c === 0x20 || c === 0x09) {
      if (!lineStart) pending = true;
      continue;
    }
    if (c === 0x0a) {
      b[w++] = 0x0a;
      pending = false;
      lineStart = true;
      continue;
    }
    if (pending) { b[w++] = 0x20; pending = false; }
    b[w++] = c;
    lineStart = false;
  }
}

function spanLoop() {
  let i = 0, pending = false, lineStart = true;
  while (i < n) {
    let c = b[i];
    if (c === 0x20 || c === 0x09) {
      if (!lineStart) pending = true;
      do { i++; } while (i < n && ((c = b[i]) === 0x20 || c === 0x09));
      continue;
    }
    if (c === 0x0a) {
      b[w++] = 0x0a;
      pending = false;
      lineStart = true;
      i++;
      continue;
    }
    if (pending) { b[w++] = 0x20; pending = false; }
    lineStart = false;
    do {
      b[w++] = c;
      i++;
    } while (i < n && (c = b[i]) !== 0x20 && c !== 0x09 && c !== 0x0a);
  }
}

if (n < 8192) {
  byteLoop();
} else {
  const m = n < 65536 ? n : 65536;
  let special = 0;
  for (let i = 0; i < m; i++) {
    const c = b[i];
    if (c === 0x20 || c === 0x09 || c === 0x0a) special++;
  }
  if (special * 4 < m) spanLoop(); // density < 0.25: prose-like
  else byteLoop();                 // whitespace/newline dense
}

// Write the compacted prefix b[0..w) to stdout, looping over short
// writes so a partial writeSync can never silently truncate output.
let off = 0;
while (off < w) off += writeSync(1, b, off, w - off);
