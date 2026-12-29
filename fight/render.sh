#!/bin/bash
# 전체 영상 렌더링: out/audio.wav 가 있어야 한다. 구간을 잘게 나눠 4개씩 병렬로 그린 뒤 합친다.
set -e; cd "$(dirname "$0")"; mkdir -p out/parts; [ -n "$1" ] || rm -f out/parts/*   # 인자로 시작 프레임을 주면 그 구간만 다시 그린다
N=$(node --input-type=module -e "import {DUR,FPS} from './src/timeline.js';console.log(Math.round(DUR*FPS))"); STEP=113
{ [ -n "$1" ] && printf '%s\n' "$@" || seq 0 $STEP $((N-1)); } | xargs -P 4 -I{} bash -c 'a={}; b=$((a+'$STEP')); [ $b -gt '$N' ] && b='$N'; node render.mjs part out/parts/$(printf %05d $a).mp4 $a $b'
for f in out/parts/*.mp4; do echo "file 'parts/$(basename $f)'"; done > out/list.txt
ffmpeg -v error -y -f concat -safe 0 -i out/list.txt -i out/audio.wav -map 0:v -map 1:a -c:v libx264 -preset fast -crf 18 -maxrate 26M -bufsize 52M -pix_fmt yuv420p -af loudnorm=I=-14:TP=-1.2:LRA=13 -ar 48000 -c:a aac -b:a 256k -shortest -movflags +faststart out/fight.mp4
