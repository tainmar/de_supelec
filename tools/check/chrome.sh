#!/bin/sh
# Chrome on some of the cores only: see launch() in browser.mjs.
exec taskset -c "$CHECK_CORES" "$CHECK_CHROME" "$@"
