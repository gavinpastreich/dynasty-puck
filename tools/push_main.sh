#!/usr/bin/env bash
# Pushes this checkout's commit to main, on top of whatever others pushed in the meantime (used by
# .github/workflows/refresh-data.yml). Exit 1, with the commit still here and nothing pushed, when both changed the
# same files: the next refresh builds on what is on main then.   PUSH_BRANCH / PUSH_WAIT (seconds): for tools/test/check_nightly.py
set -uo pipefail
B="${PUSH_BRANCH:-main}" W="${PUSH_WAIT:-15}"
for i in 1 2 3 4; do
  if git push -q origin "HEAD:refs/heads/$B"; then echo "pushed to $B"; exit 0; fi
  if git fetch -q origin "$B"; then
    # the same file changed on both sides: never put together line by line from two builds
    base=$(git merge-base HEAD FETCH_HEAD || true)
    both=$([ -n "$base" ] && comm -12 <(git diff --name-only "$base" HEAD | sort) <(git diff --name-only "$base" FETCH_HEAD | sort) | head -5)
    if [ -z "$base" ] || [ -n "$both" ] || ! git rebase -q FETCH_HEAD; then
      git rebase --abort 2>/dev/null
      echo "$B moved while this job was building and both changed the same files: not pushed" $both; exit 1
    fi
  fi
  [ "$i" = 4 ] || sleep $((i * W))
done
echo "GitHub didn't take the push"; exit 1
