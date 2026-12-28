#!/bin/bash
# Acceptance scenario runner (P1-13). Paths assume the acceptor environment: source repo /home/user/jm, work under /tmp/acc13s.
# usage: scen.sh <name> <python-mutation-file>
# clone at 2140952, apply mutation to provenance, commit, export 06-14, run check_publish with baseline e9145ff
set -u
name=$1; mut=$2
R=/tmp/acc13s/r_$name; rm -rf $R /tmp/acc13s/out_$name
git clone -q /home/user/jm $R && cd $R && git checkout -q 2140952
python3 -I $mut data/sam/huanghe1938/provenance_v3.json
git -c user.email=a@b -c user.name=acc commit -qam "scenario $name"
D=data/sam/huanghe1938
node scripts/sam/export_evidence.js --data $D/huanghe1938_bmap_v3.geojson --sources $D/fronts_sources.json --legacy-inventory docs/sam/audit/hydro_inventory.json --provenance $D/provenance_v3.json --year 1938 --date 1938-06-14 --out /tmp/acc13s/out_$name > /tmp/acc13s/exp_$name.log 2>&1
echo "[$name] export: $(tail -1 /tmp/acc13s/exp_$name.log)"; grep -E '^ERROR' /tmp/acc13s/exp_$name.log | head -3
if [ -d /tmp/acc13s/out_$name ]; then
  node scripts/sam/check_publish.js --export /tmp/acc13s/out_$name --baseline e9145ff > /tmp/acc13s/pub_$name.log 2>&1; echo "[$name] publish exit $?"
  grep -E '^(ERROR|NOTE)|PUBLISH' /tmp/acc13s/pub_$name.log | grep -v B_ | head -8
fi
