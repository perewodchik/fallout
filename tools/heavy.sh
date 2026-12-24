#!/bin/bash
# Очередь тяжёлых команд на одном компьютере (сборки, браузер, боты, полный прогон): bash tools/heavy.sh <команда…>
# Одновременно работает HEAVY_SLOTS команд (по умолчанию одна; на ПК с Windows и отдельной видеокартой — две), даже если агенты сидят в разных рабочих копиях.
case "$(uname -s)" in MINGW*|MSYS*) N=${HEAVY_SLOTS:-2};; *) N=${HEAVY_SLOTS:-1};; esac
B="${TMPDIR:-/tmp}/dust-buddies-heavy"; L=""
while [ -z "$L" ]; do
  for i in $(seq "$N"); do
    if mkdir "$B-$i.lock" 2>/dev/null; then L="$B-$i.lock"; break; fi
    o=$(cat "$B-$i.lock/pid" 2>/dev/null); if [ -n "$o" ] && ! kill -0 "$o" 2>/dev/null; then rm -rf "$B-$i.lock"; fi
  done
  [ -z "$L" ] && sleep 2
done
echo $$ > "$L/pid"; trap 'rm -rf "$L"' EXIT; trap 'exit 130' INT TERM; "$@"
