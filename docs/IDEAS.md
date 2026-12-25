# Ideas that are still open

Nothing here is promised or needed. To have one built, tell Claude which. What's already built is in [`FEATURE_CHECKLIST.md`](FEATURE_CHECKLIST.md); how, in
[`BUILD_NOTES.md`](BUILD_NOTES.md).

**Waiting for something from the league**

| Idea | What it needs |
|---|---|
| **Trade block and wish lists**: each manager marks who is available or wanted, and the Trade Finder matches them | You put it off. It needs a place where everybody's marks are kept |
| **The Weekly by email**, next to Monday's digest | Managers who sign up (Alerts page); nobody has yet |
| **Posts in the league chat** (the preview, a graduation, the recap) | Which chat app, and its webhook |
| **All-time records before 2026-27**: champions, tables, best weeks | Past results, typed into one file (docs/COMMISSIONER.md, "Past seasons") |
| **Keeping part of a traded player's salary over several years** | A league rule first |

**Waiting for data**

| Idea | Why not yet |
|---|---|
| **Draft hit rates by manager**, and how each manager values picks, youth and cap | One season of picks and 28 trades say too little; worth another look after two or three seasons |
| **When an injured player is back** | Daily Faceoff rarely gives a date; the site uses return odds by kind of listing instead |

**Tried and left out** (so nobody builds them again without new data)

- Using the measured aging curves for the dynasty values: it moved players of 33 and over up and teenagers down, both known errors of the method, and
  a steeper or flatter curve predicted no better (BUILD_NOTES.md, `age_war.py`, `age_cats.py`).
- Expected goals instead of shots × normal shooting %: it predicted the next season worse (Rules & Methods, How the numbers are made, "Shot quality and lines").
- Planning to give up a category: worth about 0.1 category wins in a season.
