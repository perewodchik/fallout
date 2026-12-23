#!/bin/bash
# Очередь тяжёлых команд на одном компьютере (сборки, браузер, боты, полный прогон): bash tools/heavy.sh <команда…>
# Одновременно работает одна, даже если агенты сидят в разных рабочих копиях.
L="${TMPDIR:-/tmp}/dust-buddies-heavy.lock"
until mkdir "$L" 2>/dev/null; do o=$(cat "$L/pid" 2>/dev/null); if [ -n "$o" ] && ! kill -0 "$o" 2>/dev/null; then rm -rf "$L"; else sleep 3; fi; done
echo $$ > "$L/pid"; trap 'rm -rf "$L"' EXIT; trap 'exit 130' INT TERM; "$@"
