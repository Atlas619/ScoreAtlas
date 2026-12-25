#!/usr/bin/env bash
# A stand-in for Audiveris in tests: "reads" any PDF into tests/fixtures/aba_dc.mxl after a moment.
# Called like Audiveris: -batch -export -output DIR file.pdf. FAKE_FAIL=1 reads nothing; FAKE_SLOW=seconds per page, FAKE_PARTIAL=1 page 2 breaks down;
# FAKE_MXL=path: that sheet music instead (FAKE_MXL_FILE=path: read from that file at the moment of reading, so a test can change it).
out=""; while [ $# -gt 1 ]; do [ "$1" = "-output" ] && out="$2"; shift; done
pdf="$1"
for p in 1 2; do echo "INFO [x#$p] SheetStub | Loaded image #$p 2550x3299 from $pdf"; sleep "${FAKE_SLOW:-0.3}"; done
case "$pdf" in *clean.pdf) [ "${FAKE_FAIL_CLEAN:-0}" = 1 ] && { echo "WARN  [x#1] nothing here"; exit 1; } ;; esac
[ "${FAKE_FAIL:-0}" = 1 ] && { echo "WARN  [x#2] SheetStub 1412 | Error in performing [LOAD, BINARY] java.lang.IndexOutOfBoundsException"; exit 1; }
# FAKE_PARTIAL=1: page 2 breaks down and the others are exported (our patched Audiveris)
[ "${FAKE_PARTIAL:-0}" = 1 ] && { echo "WARN  [x#2] SheetStub 1412 | Error in performing [LOAD, BINARY] java.lang.NullPointerException"; echo "WARN  [x] Book 608  | Transcription failed on some sheets, exporting the 1 sheets done: [#1]"; }
# FAKE_EMPTY=1: no music found on pages 1 and 3, the others are exported
[ "${FAKE_EMPTY:-0}" = 1 ] && { for p in 1 3; do echo "INFO  [x#$p] SheetStub 1191 | Sheet x#$p flagged as invalid."; done; echo "WARN  [x] Book 616  | Transcription failed on some sheets, exporting the 2 sheets done: [#2#4]"; }
src="$(dirname "$0")/fixtures/aba_dc.mxl"
[ -n "${FAKE_MXL:-}" ] && src="$FAKE_MXL"
[ -n "${FAKE_MXL_FILE:-}" ] && [ -s "$FAKE_MXL_FILE" ] && src="$(cat "$FAKE_MXL_FILE")"
[ -n "${FAKE_FAIL_FILE:-}" ] && [ -s "$FAKE_FAIL_FILE" ] && { echo "WARN  [x#2] SheetStub 1412 | Error in performing [LOAD, BINARY] java.lang.IndexOutOfBoundsException"; exit 1; }
mkdir -p "$out" && cp "$src" "$out/$(basename "${pdf%.pdf}").mxl"
