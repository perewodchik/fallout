#!/bin/bash
# Бот-сценарий на своём сервере: OUT=папка bash tools/e2e.sh <сценарий> <порт> START_STAGE=…  (cars: light, chapter: alarm, mission: code)
f=$1; port=$2; shift 2; d=$(mktemp -d)
env PORT=$port SAVE_DIR=$d NO_SAVE=1 GOD_MODE=1 DEBUG_CMDS=1 "$@" node node_modules/tsx/dist/cli.mjs apps/server/src/index.ts > $d/log 2>&1 & p=$!
trap 'kill $p 2>/dev/null' EXIT
for i in $(seq 160); do curl -s localhost:$port >/dev/null && break; sleep 0.5; done
URL="http://localhost:$port/?${Q:-q=low}" CHANNEL=chrome GPU=1 node apps/client/e2e/$f.mjs 2>&1 | tee ${OUT:-$d}/bot.txt | tail -${TAIL:-14} | cut -c1-300
