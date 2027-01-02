#!/bin/bash
# usage: gates.sh <worktree> <outfile>
cd "$1" || exit 2
out="$2"; : > "$out"
run(){ echo "=== $*" >>"$out"; "$@" >>"$out" 2>&1; echo "--- exit $?" >>"$out"; }
run node scripts/build_atlas.js --check
run node scripts/audit_topology.js --check
run node scripts/audit_prefectures.js --check
run node scripts/audit_zhanguo_borders.js --check
run node scripts/audit_sources.js --check
run node scripts/audit_hant.js --check
run node scripts/build_seo_topics.js --check
run node scripts/audit_topics.js --check
run node scripts/sync_readme_hant.js --check
run node workers/stats/test.js
run node workers/feedback/test.js
run node scripts/tests/test_pr_tier_a_guard.js
run node scripts/perf_budget.js --check
run node scripts/audit_layout.js --check
run node scripts/validate_atlas.js
run node --test scripts/sam/*.test.js
run node scripts/sam/accepted_provenance.js --check
run python3 scripts/sam/run_python_regressions.py scripts/sam/*_test.py
for s in docs/sam/audit/P1-12_sample/*/; do run node scripts/sam/check_publish.js --export "$s"; run node scripts/sam/check_publish.js --export "$s" --baseline e9145ff; done
run node scripts/sam/check_publish.js --export docs/sam/audit/P1-12_sample/1938-06-14/ --baseline de094a0
