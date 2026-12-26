#!/bin/bash
# The new site goes live, and the way back (docs/GO_LIVE.md). Works on this checkout only: it NEVER pushes, it prints the push.
#   bash tools/go_live.sh check     is everything ready? (changes nothing)
#   bash tools/go_live.sh prepare   on the preview branch: the live branch's last commits and data go in
#   bash tools/go_live.sh switch    on the live branch: the preview branch goes in, with a tag to come back to
#   bash tools/go_live.sh after     on the live branch, once the new version is live: what still points at the preview points at the live site
#   bash tools/go_live.sh back      on the live branch: the code from before the switch again, tonight's data stays
# A rehearsal in a copy: LIVE_BRANCH=another-name (never rehearse on main).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
LIVE="${LIVE_BRANCH:-main}" PREVIEW="${PREVIEW_BRANCH:-claude/happy-lamport-cxojhx}" TAG="${TAG:-before-new-site}"
die() { echo "STOP: $*" >&2; exit 1; }
# files the nightly job writes outside data/ and raw/
NIGHTLY=(tools/build_report.txt tools/research/injuries.json tools/research/depth.json tools/research/wjc.json)
clean() { [ -z "$(git status --porcelain --untracked-files=no)" ] || die "this checkout has changes that aren't committed (git status)"; }
sync() { git fetch --quiet origin "+refs/heads/$LIVE:refs/remotes/origin/$LIVE" "+refs/heads/$PREVIEW:refs/remotes/origin/$PREVIEW"; }
# were the saved histories (and with them data/sim.js) made with that commit's own engine? prepare takes the live site's, made with the old one
scored() {
  local v r f; v=$(git show "$1:assets/js/engine.js" | sha1sum | cut -c1-10); r=$(git show "$1:config/league.json" | sed -n 's/.*"rawFolder": *"\([^"]*\)".*/\1/p')
  for f in values prospects; do [ "$(git show "$1:$r/$f/history.json" | sed -n '1,9s/.*"engine": *"\([0-9a-f]*\)".*/\1/p')" = "$v" ] || return 1; done
}
# be on a branch exactly as it is on GitHub; commits of it that only exist here are never thrown away, except this script's own
# from a push GitHub refused (the nightly job was faster): mine() notes them, and the step makes them again on top of the news
mine() { git update-ref "refs/go-live/$1" "$1"; }
on() {
  if [ "$(git rev-parse -q --verify "refs/go-live/$1")" = "$(git rev-parse -q --verify "refs/heads/$1" || echo none)" ]; then
    git switch --quiet "$1"; git merge-base --is-ancestor "$1" "origin/$1" || git reset --quiet --hard "origin/$1"
  fi
  if git show-ref --quiet "refs/heads/$1"; then
    git merge-base --is-ancestor "$1" "origin/$1" || die "the branch $1 here has commits that aren't on GitHub (left from a push GitHub refused? docs/GO_LIVE.md, \"GitHub refuses the push?\")"
    git switch --quiet "$1"; git merge --quiet --ff-only "origin/$1"
  else git switch --quiet -c "$1" "origin/$1"; fi
}

# ---- `after`: the auction's set-up files and the documents people use name the live branch and the live address instead of the preview's.
# These go on naming the preview, on purpose: its own tools and documents, and what tells how it came about (work logs, plans, answered decisions)
STAYS=(CLAUDE.md docs/GO_LIVE.md docs/COMMISSIONER.md docs/BUILD_NOTES.md docs/STAGING_REVIEW.md docs/WORK_LOG.md 'docs/WORK_SUMMARY*' docs/OVERNIGHT_PLAN.md docs/NEXT_TIME.md docs/wip
  docs/2026-12-24-decisions-for-you 'docs/2026-12-24-new-site-and-auction/[14]-*' tools/go_live.sh tools/assemble_site.sh tools/preview_numbers.sh tools/guide/before_after.js tools/test .github data raw legacy)
SITE=gavinpastreich.github.io/dynasty-puck OLD_BRANCH=claude/happy-lamport-cxojhx AFTER="What pointed at the preview points at the live site"
pointing() { git grep "$1" -IE "$SITE/staging|$OLD_BRANCH" -- . "${STAYS[@]/#/:!}" || true; }
# say_now <file> <the words as they are> <the words once the new version is live>. Other words by now? The first run tells you, for a look
say_now() {
  local rc=0; [ -f "$1" ] || return 0
  WAS="$2" NOW="$3" perl -0pi -e '$n += s/\Q$ENV{WAS}\E/$ENV{NOW}/g; END { exit($n ? 0 : 3) }' "$1" || rc=$?
  [ $rc = 0 ] || [ -n "$AGAIN" ] || echo "  look yourself: $1 doesn't say \"${2:0:70}\" any more"
}
# what `after` did, undone again file by file in this branch (for `back`); a file with newer changes in the same lines is named instead
unafter() {
  local c f; c=$(git log -1 --format=%H --fixed-strings --grep="$AFTER" "$TAG..HEAD"); [ -n "$c" ] || return 0
  git diff --name-only "$c^" "$c" -- "$@" | while read -r f; do git diff "$c^" "$c" -- "$f" | git apply -R --index 2>/dev/null || echo "  look yourself: $f names the live site for something only the new version has"; done
}

case "${1:-}" in
check)
  sync; bad=0; say() { if [ "$1" = 0 ]; then echo "ok    $2"; else echo "NOT   $2"; bad=1; fi; }
  git merge-base --is-ancestor "origin/$LIVE" "origin/$PREVIEW" && r=0 || r=1; say $r "the preview branch has everything the live branch has (if not: prepare)"
  [ -z "$(git status --porcelain --untracked-files=no)" ] && r=0 || r=1; say $r "nothing uncommitted here"
  last=$(git log -1 --format=%ct "origin/$LIVE" -- data/league.js); age=$(( ($(date +%s) - last) / 3600 )); [ $age -lt 26 ] && r=0 || r=1; say $r "the live site's data is fresh ($age hours old)"
  git show "origin/$PREVIEW:tools/assemble_site.sh" | grep -q 'BUNDLE:-all' && r=0 || r=1; say $r "the live site will load one bundle"
  scored "origin/$PREVIEW" && r=0 || r=1; say $r "the value history and the odds are the new formulas' (if not: tools/rescore_staging.sh, commit, push)"
  git ls-remote --exit-code --tags origin "$TAG" >/dev/null 2>&1 && r=1 || r=0; say $r "the tag $TAG isn't used yet"
  # (the "Site checks" run is green whatever it found: what failed is a mark on the commit)
  echo "By eye: the preview branch's last commit ($(git rev-parse --short "origin/$PREVIEW")) has a green tick, https://github.com/gavinpastreich/dynasty-puck/commits/$PREVIEW, and no \"Nightly data refresh\" is running."
  [ $bad = 0 ] && echo "Ready." || exit 1 ;;
prepare)
  clean; sync
  # (stopped here before, and somebody put the two sides together by hand, as asked below: go on from that merge)
  if [ "$(git rev-parse -q --verify "refs/heads/$PREVIEW^1")" = "$(git rev-parse "origin/$PREVIEW")" ] && git rev-parse -q --verify "refs/heads/$PREVIEW^2" >/dev/null && git merge-base --is-ancestor "$PREVIEW^2" "origin/$LIVE"; then git switch --quiet "$PREVIEW"
  else on "$PREVIEW"; fi
  if ! git merge --no-edit "origin/$LIVE" >/dev/null 2>&1; then
    # generated files: the live branch's are tonight's (the whole list first: while git diff still runs it holds the index, and the checkout beside it
    # stopped with "index.lock: File exists" two times out of three)
    both=$(git diff --name-only --diff-filter=U)
    while read -r f; do case "$f" in data/*|raw/*|tools/build_report.txt|tools/research/injuries.json|tools/research/depth.json) git checkout --quiet --theirs -- "$f"; git add -- "$f";; esac; done <<< "$both"
    left=$(git diff --name-only --diff-filter=U); [ -z "$left" ] || die "these files changed on both sides:"$'\n'"$left"$'\n'"Put each together by hand (a PDF, or a document whose live copy is the newer one: git checkout --theirs -- FILE), then:"$'\n'"  git add -u && git commit --no-edit && bash tools/go_live.sh prepare"
    git commit --quiet --no-edit
  fi
  # data/ and the histories are only ever built by the nightly job on the live branch (a merge line by line could mix two nights)
  git checkout --quiet "origin/$LIVE" -- data 'raw/*/values/*' 'raw/*/prospects/*'; git diff --cached --quiet || git commit --quiet -m "The live site's data"
  if [ "$(git rev-parse --is-shallow-repository)" = true ]; then echo "(a shallow clone: git fetch --unshallow, then prepare again, for the graduation check's history)"; else
    python3 tools/research/slot_history.py
    git add raw; git diff --cached --quiet || git commit --quiet -m "Graduation check: where each prospect was since September, from the saved rosters"; fi
  echo "Prepared: $(git log --oneline -1). Next:"
  scored HEAD || echo "  bash tools/rescore_staging.sh && git commit -qam \"Histories scored with the new site's formulas\""
  echo "  git push origin $PREVIEW" ;;
switch)
  clean; sync; git merge-base --is-ancestor "origin/$PREVIEW" "origin/$LIVE" && die "the preview is live already"
  git merge-base --is-ancestor "origin/$LIVE" "origin/$PREVIEW" || die "the live branch has commits the preview doesn't: prepare first"
  git ls-remote --exit-code --tags origin "$TAG" >/dev/null 2>&1 && die "the tag $TAG is on GitHub already: choose another (TAG=name)"
  scored "origin/$PREVIEW" || [ "${ANYWAY:-}" = 1 ] || die "the value history and the odds are still the old formulas': on the preview branch, bash tools/rescore_staging.sh, commit, push, then switch again (or ANYWAY=1 before the command: the next nightly update scores them)"
  on "$LIVE"; git tag -f "$TAG" "origin/$LIVE" >/dev/null
  git merge --quiet --no-ff -m "The new site goes live" "origin/$PREVIEW"
  git diff --quiet HEAD "origin/$PREVIEW" || die "the result isn't the preview's code"
  mine "$LIVE"
  echo "Ready here, nothing is live yet: $(git log --oneline -1). To go live:"; echo "  git push --atomic origin $LIVE $TAG" ;;
after)
  clean; sync; git cat-file -e "origin/$LIVE:tools/go_live.sh" 2>/dev/null || die "the new version isn't live"
  on "$LIVE"; AGAIN=$(git log -1 --format=%h --fixed-strings --grep="$AFTER" HEAD)
  # (a link called "staging" is called "the site" from now on)
  pointing -l | while read -r f; do sed -i -E "s#$SITE/staging#$SITE#g; s#$OLD_BRANCH#$LIVE#g; s#\[([^]]*)\bstaging\b([^]]*\]\(https://$SITE)#[\1the site\2#g" "$f"; done
  D=tools/auction-server/deploy
  say_now $D/setup-vps.sh "   # the auction room's branch until it is on main" ""
  say_now $D/env.example " On the preview site for now (the /staging/ address)." ""
  say_now docs/AUCTION_ROOM.md "on the preview site (menu" "on the site (menu"
  say_now docs/AUCTION_ROOM.md "The links in alert emails go to the preview site. Once the site is live, set" "Did you set the server up while the room was only on the preview site? Then its alert emails still link there: set"
  say_now docs/AUCTION_ROOM.md " while the room is on the preview site" ""
  say_now docs/AUCTION_ROOM.md "on every push of the preview branch" "on every push of code"
  say_now docs/AUCTION_REVIEW_BRIEF.md " (the test version; \`main\` is the live site)" ""
  say_now docs/AUCTION_FOR_THE_COMMISSIONER.md "on the published test site" "on the published site"
  say_now tools/guide/shoot_commissioner.js "the published test site" "the published site"
  say_now tools/guide/shoot_commissioner.js "SUB = '/dynasty-puck/staging/'" "SUB = '/dynasty-puck/'"
  # (the draft room's paper: build it again afterwards, docs/GO_LIVE.md)
  say_now tools/guide/shoot_draft.js "SUB = '/dynasty-puck/staging/'" "SUB = '/dynasty-puck/'"
  say_now tools/guide/draft_commissioner.html " computer teams on the test site, without" " computer teams, without"
  say_now docs/README.md " Four pages | Any time. It opens the test version |" " Four pages | Any time |"
  say_now docs/2026-12-24-new-decisions/README.md "Staging is here: " "The site: "
  say_now docs/COMMISSIONER.md "Every push of code, on the preview" "Every push of code, live or on the preview"
  say_now docs/COMMISSIONER.md " They start on the day the new version goes live." ""
  say_now docs/README.md "| The day the new site goes live | [GO_LIVE.md](GO_LIVE.md): one sentence to Claude, the rest is the steps behind it |" "| The new site's first days, and the way back to the old one | [GO_LIVE.md](GO_LIVE.md). What changed: [STAGING_REVIEW.md](STAGING_REVIEW.md) (pages kept, joined and dropped), [BEFORE_AND_AFTER.pdf](BEFORE_AND_AFTER.pdf) (old and new side by side), [MODEL_CHANGES.pdf](MODEL_CHANGES.pdf) (the eight changes to the models, [as text](MODEL_CHANGES.md) too) |"
  [ ! -f docs/README.md ] || sed -i '/^| Does the new site go live? |/d; /^| Eight changes to the models |/d' docs/README.md
  # the papers for the owner: what was "on staging" is on the site. Lines with the owner's own notes stay as they are
  git ls-files 'docs/2026-12-24-*.md' 'docs/2026-12-25-*.md' 'docs/2026-12-26-new*.md' docs/STAGING_REVIEW.md | while read -r f; do sed -i -E '/Your notes:/! {
    s/It goes live on Saturday, December 26, at 8 AM Eastern \(your word of December 25, evening\)\. You don.t have to do anything for that\./It went live on Saturday, December 26, 2026./
    s/ are on staging and go live together with the new site\./ went live with the new site./; s/It.s on staging and comes with the new site\./It came with the new site./
    s/Everybody on staging sees/Everybody sees/; s/the site on staging/the site/; s/(two|Two) things are left, both on staging:/\1 things are left to look at, both on the site now:/; s/, on staging\b/, on the site/g; s/\bon staging\b/on the site/g; s/\bOn staging\b/On the site/g }' "$f"; done
  F=docs/2026-12-25-what-to-look-at-first.md
  say_now $F "**Saturday is set:** the new site goes live at 8 AM Eastern (7 AM Central), five hours before the first World Juniors game. You don't have to do anything. If you want something changed or put off, say so tonight." "**The new site is live.**"
  say_now $F "are ready to send once I say the site is live." "can go out."
  say_now docs/2026-12-26-messages-for-saturday/README.md "Send them once the new site is live, on Saturday soon after 8 AM Eastern; I'll tell you when it is. Until then the links open the old site." "The new site is live, so they can go out."
  F=docs/2026-12-24-new-site-and-auction/README.md
  say_now $F "**Nothing here is live yet**, except the World Juniors card, which went on the live site on December 24." "**The new version is the live site now.** The auction room in it is for practice until the summer."
  say_now $F "**Try the new site:**" "**The site:**"
  say_now $F $'- **It goes live on Saturday, December 26, mid-morning Central.** You don\'t have to do anything for that.\n' ""
  # GitHub's checks: a fix that goes straight to the live site gets its tick too, not only the preview's
  for f in site-checks auction-checks; do say_now .github/workflows/$f.yml "branches: [$OLD_BRANCH]" "branches: [$LIVE, $OLD_BRANCH]"; done
  left=$(pointing -n); [ -z "$left" ] || die "still pointing at the preview: $left"
  git add -u; git diff --cached --quiet && { echo "Nothing points at the preview any more that shouldn't."; exit 0; }
  git commit --quiet -m "$AFTER"; mine "$LIVE"
  echo "Ready here: $(git log --oneline -1), $(git diff --name-only HEAD^ HEAD | wc -l) files. For everybody:"; echo "  git push origin $LIVE" ;;
back)
  clean; sync
  # no tag on GitHub (some places may only push branches: docs/GO_LIVE.md): the old version is what the live branch was before the switch's own commit
  if ! git fetch --quiet origin "+refs/tags/$TAG:refs/tags/$TAG" 2>/dev/null; then
    c=$(git log -1 --first-parent --merges --format=%H --grep='^The new site goes live$' "origin/$LIVE"); [ -n "$c" ] || die "no tag $TAG on GitHub, and no switch in the live branch's history"
    git tag -f "$TAG" "$c^1" >/dev/null; fi
  on "$LIVE"; keep=(); for f in "${NIGHTLY[@]}"; do keep+=(":!$f"); done
  # tonight's data, the raw files and the documents stay; everything else is as it was
  git restore --source="$TAG" --staged --worktree -- . ':!data' ':!raw' ':!docs' "${keep[@]}"
  unafter docs
  # fixes made straight on the live site that no `prepare` has brought to the preview: neither would have them afterwards, and nothing said so
  own() { git log --reverse --no-merges --invert-grep --fixed-strings --grep="$AFTER" --format="$1" "origin/$PREVIEW..origin/$LIVE" -- . ':!data' ':!raw' "${keep[@]}"; }
  # nights built with the new projections stay in the record: the step to them and back is the model's, not the players' news
  since=$(cat raw/*/values/model_breaks.json 2>/dev/null | grep -oE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' | sort | head -1 || true); today=$(date -u +%F)
  if [ -n "$since" ] && [ "$since" \< "$today" ]; then
    sed -i "s|^];|  { date: '$since', note: 'The new version of the site, with its projections' },\n  { date: '$today', note: 'Back to the projections from before the new version' },\n];|" tools/model_breaks.js
    node -e "if (require('./tools/model_breaks.js').length < 3) process.exit(1)" || die "tools/model_breaks.js didn't take the two dates"; git add tools/model_breaks.js; fi
  git rm --quiet --ignore-unmatch -- 'raw/*/values/model_breaks.json'
  git diff --cached --quiet && die "that is the code already"
  git commit --quiet -m "Back to the site as it was before the new version"; now=$(git log --oneline -1)
  # the preview keeps the new version: without this, the next merge from the live branch would take it out there as well, and
  # going live a second time would find nothing to do
  back=$(git rev-parse HEAD); on "$PREVIEW"; git merge --quiet --no-commit --no-ff -s ours "$back" >/dev/null 2>&1
  unafter .; git checkout --quiet "$back" -- data raw "${NIGHTLY[@]}"; git rm --quiet --ignore-unmatch -- 'raw/*/values/model_breaks.json'
  git commit --quiet -m "The live site went back; the new version stays here"; mine "$PREVIEW"; git switch --quiet "$LIVE"; mine "$LIVE"
  [ -z "$(own %h)" ] || { echo "Made on the live site since: the old site won't have it, and the preview never got it (no \`prepare\` since):"; own "    %h %s"; echo "  For the new version, after the push below:"; echo "    git switch $PREVIEW && git cherry-pick $(own %h | paste -sd' ') && git push origin $PREVIEW"; }
  echo "Ready here, nothing is changed on the site yet: $now. To go back:"; echo "  git push --atomic origin $LIVE $PREVIEW" ;;
*) sed -n 2,8p "$0"; exit 1 ;;
esac
