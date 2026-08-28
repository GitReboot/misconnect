#!/usr/bin/env bash
cd "$(dirname "$0")/.."
for m in 2024_8 2024_9 2024_10 2024_11 2024_12 2025_1 2025_2 2025_3 2025_4 2025_5 2025_6; do
  f="data/raw/${m}.zip"
  [ -f "$f" ] && continue
  curl -s --max-time 900 -o "$f" \
    "https://transtats.bts.gov/PREZIP/On_Time_Reporting_Carrier_On_Time_Performance_1987_present_${m}.zip"
  sz=$(stat -c%s "$f" 2>/dev/null || echo 0)
  [ "$sz" -lt 1000000 ] && rm -f "$f" && echo "FAILED $m"
done
echo "DONE: $(ls data/raw/*.zip | wc -l) months"
