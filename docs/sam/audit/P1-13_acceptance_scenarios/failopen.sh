#!/bin/bash
# P1-13 acceptance: fail-open demonstration. Usage: failopen.sh <repo root>
# Makes one git call fail (wrapper on PATH) or runs the checker outside a git work tree; a refused package must stay refused.
R=$1; P=$R/docs/sam/audit/P1-12_sample/1938-06-14; W=$(mktemp -d)
cat > $W/git <<'EOW'
#!/bin/bash
for a in "$@"; do if [ "$a" = "$FAIL_ARG" ]; then echo "simulated failure" >&2; exit 128; fi; done
exec /usr/bin/git "$@"
EOW
chmod +x $W/git
echo "normal: $(node $R/scripts/sam/check_publish.js --export $P --baseline e9145ff | tail -1)"
for f in --format=%cs worktree grep; do echo "git '$f' fails: $(cd $R && PATH=$W:$PATH FAIL_ARG=$f node scripts/sam/check_publish.js --export $P --baseline e9145ff | tail -1)"; done
N=$(mktemp -d); cp $R/scripts/sam/check_publish.js $R/scripts/sam/check_provenance.js $N/
echo "outside a git tree: $(cd /tmp && node $N/check_publish.js --export $P --baseline e9145ff | tail -1)"
rm -rf $W $N
