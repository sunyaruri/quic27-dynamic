#!/bin/bash
# Runs every diag test and saves the output to diag/out/report.txt (±25 minutes).
# 06 and 07 go first (no new simulation needed); 01–05 run 5 simulations of ±4 minutes each and
# share their logs. The dev simulation for the web panel is started again at the end.
cd "$(dirname "$0")"
mkdir -p out
{
    for t in 06 07 01 02 03 04 05; do ./"$t"-*.sh; done
    source ./lib.sh
    header "Menyalakan lagi simulasi dev untuk web panel"
    dev_stack_up && echo "OK: $(docker ps --format '{{.Names}}' | tr '\n' ' ')"
} 2>&1 | tee out/report.txt
