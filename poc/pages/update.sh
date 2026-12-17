#!/bin/sh
set -eu

work=$(mktemp -d)
trap 'rm -f "$work/data.json" "$work/city.html"; rmdir "$work"' EXIT

curl -fsS --max-time 30 https://info-road.hdb.hkd.mlit.go.jp/snowplow/json/dspMlineZl12_7.json -o "$work/data.json"
curl -fsS --max-time 30 https://www4.city.sapporo.jp/cgi-bin/kensetsu/yuki/jyosetsu.cgi -o "$work/city.html"
node poc/pages/build.mjs "$work"
