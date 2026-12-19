# One follower that weighs everything at once (design, 2026-12-19)

## Why

The owner (2026-12-19, after tester sessions 5 and 6): "do some deep research to find out the absolute best possible
solutions to fix the problems you find", then "plan the bigger change".

Following today is a stack of separate rules, each added for one problem: a tracker (online DTW), lookups every 0.5 s,
a sound belief (`belief.js`), a note belief (`notebelief.js`), page anchors, copy rules (`copyStay`, `copyMemory`,
`copyCont`, `pageCopy`), votes, run-through holds. Each rule decides on its own, so a wrong decision by any one of them
moves the page. In the owner's live sessions only 62 of 162 moves of two or more pages were right; 33 of the others
left a place that was right. Most wrong moments are passages that sound alike (the Schumann's second theme returns
transposed; the exposition returns in the recapitulation), not reading errors. Each new rule fixes its own case and
costs a little somewhere else (copyCont: +6 on session 5, about −1 on one Encourage One Another memo).

## Goal

One estimate of where the pianist is, kept as probabilities over every place in the piece, that weighs at once:
the sound, the notes heard, what pianists do (play on at their tempo, stop and go back a few bars, restart at the top of
a line, a page or the piece, rarely leap far), and the page showing (the pianist's own flips). The page and the bar shown
come from that estimate with a deliberate rule: change the page only when the estimate is clearly elsewhere, and for
long enough that a wrong page costs more than a late one.

Not goals: a new sound comparison or note recognizer (kept as they are); a trained neural follower (the owner's data is
too small; tried in 1.0, solution 5).

Anti-goals: page turns later than today in run-throughs; any page change while the pianist plays steadily on the page
showing; more work on the iPad than following uses today (about 3% at 6x slower CPU).

## Approaches considered

1. **One estimate (chosen).** Merge the two beliefs into one over (place, tempo), with a model of how pianists move
   learned from the owner's labeled sessions and memos, and the tracker kept only for the fine position inside the
   place the estimate holds. Page decisions by expected cost. Biggest gain possible, biggest change; built and judged in
   the lab, then run silently next to today's follower in ScoreAtlasDev before it decides anything.
2. **A judge for far moves.** Keep every rule; before any move of two or more pages, a small classifier trained on
   labeled moves (cost ratios, belief shares, time since a restart, notes agreeing, page distance, copy status) vetoes
   the ones likely wrong. Quick (days), but it only filters what the rules propose: it can't find a place they missed,
   and with about 200 labeled far moves it may learn the owner's pieces rather than pianos in general.
3. **A short look back before showing.** Show the place the follower settles on 1–2 s later (hindsight over the last
   seconds). Fewer wrong flashes, but every turn and highlight comes 1–2 s late: against the anti-goals.

## Design (approach 1)

- **State:** coarse place in played order (the search's groups of 4 frames) × tempo ratio (5 steps, 0.5–2× the
  learned tempo). About 30 000 cells for the Henle; updated every 0.5 s like today's belief.
- **Moves between updates (the pianist model):** forward at the tempo (spread ±15%); stay (a held note, a pause);
  go back 1–8 bars (practice), to a line start, to a page start, to a place this session already restarted from, to the
  piece's start; a small floor everywhere. Weights fitted to the owner's labeled moments (6 tester sessions, 8 memos;
  answer keys with twins judged fairly) and checked on the public practice set (whose restarts are random, so it can't
  overfit to them).
- **Evidence:** today's 2.5 s sound search (cost / background, as the belief uses now) and the note matcher's cost per
  place when notes come in, each through a calibrated likelihood (fitted on the same data: how costs at the right place
  and at wrong places are spread), and the pianist's flips and "I'm here" as strong evidence for that page or bar.
- **Copies:** written and near copies share probability by design (they get the same evidence); between them the
  pianist model decides (the copy next to where they just were), which is what copyCont does by hand today.
- **What is shown:** the bar is the most likely place on the page showing; the page changes only when the estimate puts
  most of its weight on another page and has done so for a time that grows with the distance (a turn to the next page
  at the written moment stays as early as today; a leap across the piece needs about a second more). Run-throughs keep
  today's tracker turns.
- **Built in stages:** (1) the lab estimate on recorded sessions, scored against today's follower with the same keys;
  (2) the move model and likelihoods fitted, then frozen; (3) shadow mode: ScoreAtlasDev runs it beside today's
  follower and tester sessions record what each would have shown (nothing changes on screen); (4) it takes over page
  decisions only, then the bar; (5) the old rules removed once it has won everywhere.
- **Ships when** it helps the public set and doesn't hurt the owner's recordings (three tempo seeds), the synthetic
  suites stay as they are, and a week of the owner's tester sessions agrees.

## Left to the builder

Grid size and update rate if the iPad needs less work; how the tempo states share with the learned tempo map; the exact
cost curve for page decisions (fitted, not hand-set).
