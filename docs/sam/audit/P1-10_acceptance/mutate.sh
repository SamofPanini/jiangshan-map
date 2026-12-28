#!/bin/bash
# P1-10 acceptance mutation checks. Usage: bash mutate.sh <repo_root>
# One mutation at a time: patch exactly one occurrence, run the named test, restore the file, print the restored sha prefix.
R=$1; [ -n "$R" ] || { echo "usage: bash mutate.sh <repo_root>" >&2; exit 2; }
cd "$R" || exit 2
mut(){ local id=$1 file=$2 from=$3 to=$4 test=$5 tmp; tmp=$(mktemp)
  local before; before=$(sha256sum "$file" | cut -c1-16); cp "$file" "$tmp"
  python3 -I -c 'import sys;p,a,b=sys.argv[1:];s=open(p,encoding="utf-8").read();sys.exit(1) if s.count(a)!=1 else open(p,"w",encoding="utf-8").write(s.replace(a,b))' "$file" "$from" "$to" || { echo "$id: pattern not unique"; rm -f "$tmp"; return; }
  local out code; out=$(node "$test" 2>&1); code=$?
  cp "$tmp" "$file"; rm -f "$tmp"; local after; after=$(sha256sum "$file" | cut -c1-16)
  echo "$id exit=$code $(echo "$out" | grep -m1 'AssertionError \[') restored=$([ "$before" = "$after" ] && echo "yes-$after" || echo NO)"; }
C=scripts/sam/research_contract.js; K=js/sam/research_layer_core.js; G=js/sam/research_layer.js
VT=scripts/sam/validate_research.test.js; LT=scripts/sam/research_layer_core.test.js
mut M1-no-trim $C "basis.trim() === ''" "basis === ''" $VT
mut M2-single_day-basis-allowed $C "if (observed.span === 'single_day' && basis !== null)" "if (false)" $VT
mut M3-release-only-warns $C "if (stage === 'release') add('E_RELEASE', path, message);
  else warn(" "warn(" $VT
mut M4-v04-loses-v03-rules $C "const isV03 = schemaVersion === '0.3.0' || isV04;" "const isV03 = schemaVersion === '0.3.0';" $VT
mut M5-v03-accepts-span $C "const observedKeys = isV04 ? OBSERVED_V04_KEYS : OBSERVED_KEYS;" "const observedKeys = OBSERVED_V04_KEYS;" $VT
mut M6-part_of_day-all-versions $C "if (isV04) checkPartOfDay(" "if (isV02) checkPartOfDay(" $VT
mut M14-unspecified-requires-basis $C "if (['some_day_within', 'throughout'].includes(observed.span)" "if (['some_day_within', 'throughout', 'unspecified'].includes(observed.span)" $VT
mut M7-last-day-still-possible $K "isoDate < shiftIsoDate(observed.date_to, -1)) return 'possible';" "isoDate <= shiftIsoDate(observed.date_to, -1)) return 'possible';" $LT
mut M8-legacy-multi-day-observed $K "=== observed.date_to ? 'single_day' : 'unspecified';" "=== observed.date_to ? 'single_day' : 'throughout';" $LT
mut M13-throughout-possible $K "(span === 'some_day_within' || span === 'unspecified')" "(span === 'some_day_within' || span === 'unspecified' || span === 'throughout')" $LT
mut M9-label-not-faded $G "label.setAttribute('class', 'sam-research-front-label' + possible); label.textContent = labelText;
                group.appendChild(label);" "label.setAttribute('class', 'sam-research-front-label'); label.textContent = labelText;
                group.appendChild(label);" $LT
mut M10-css-missing $G ",.sam-research-front-label.sam-observed-possible{opacity:.45}" "{opacity:.45}" $LT
mut M11-tooltip-only-v02 $G "const hasObserved = state.dataset.meta.schema_version !== '0.1.0';" "const hasObserved = state.dataset.meta.schema_version === '0.2.0';" $LT
mut M12-banner-count-zero $G "=== 'possible').length : 0;" "=== 'possible').length * 0 : 0;" $LT
