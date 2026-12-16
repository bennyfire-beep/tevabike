#!/usr/bin/env bash
# Stop hook: before Claude ends a turn, type-check the project if any .ts/.tsx
# file differs from HEAD (edited or new). On errors, exit 2 so Claude sees them
# and fixes them before handing back. Does nothing when no TS changed or when
# dependencies aren't installed.
input=$(cat)
# Already re-running after a blocked stop: don't loop forever.
echo "$input" | grep -q '"stop_hook_active": *true' && exit 0

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
[ -d node_modules/typescript ] || exit 0

changed=$( { git diff --name-only HEAD; git ls-files --others --exclude-standard; } 2>/dev/null | grep -E '\.(ts|tsx)$')
[ -z "$changed" ] && exit 0

out=$(npx --no-install tsc --noEmit -p . 2>&1)
if [ $? -ne 0 ]; then
  echo "TypeScript errors (fix before finishing):" >&2
  echo "$out" | grep "error TS" | head -30 >&2
  exit 2
fi
exit 0
