# Nightly review of tester sessions (design, short)

**Owner's request (2026-12-16):** "when a new following is uploaded to the cloud, a notification is sent to you somehow,
so that you can automatically review it and then give me a report and a game plan for how you're going to deal with
the issues you've uncovered in your diagnostic, as well as a to-do list." Then: "I think we can just check once a day
at 11 PM after I go to sleep so that you can run overnight."

**Why:** the owner tests in the evening, puts the iPad down, and wakes up to a diagnosis instead of having to ask for one.

## Approaches

1. **A scheduled check (chosen).** A scheduled task starts a fresh cloud session every night at 11 PM Pacific; it lists
   the test box (`tools/tester_fetch.mjs list`) and reviews whatever is there. It runs in this environment, so it gets
   the test password (the network secret for api.atlas619.com) and the Google Drive connector.
2. **The server pushing a notice.** Not possible on its own: the reading server can't start a Claude session, and a
   webhook from `watch_url` only reaches a chat while that chat is alive.
3. **Hourly checks.** Proposed first (a report within an hour); the owner chose once a day, which costs a fraction of the
   credits and fits when they test.

## Design

- Schedule: every day at 23:00 America/Los_Angeles (kept on the hour: it has to come after the owner's last test). A fresh
  session each time; push notification when it finishes with something to say.
- Nothing waiting: one line, stop.
- Each session: fetch it, read `summary.txt`, `session.json` (timeline, events, context) and the pictures; work out where
  the owner really was (a transcription of the recording aligned with the sheet music it followed, the lab's answer-key
  method; tools on Drive with the lab notes); find wrong pages, late/early/missed turns, getting lost, wrong or missing
  highlights, misplaced bar boxes, slow or failing note listening. It may replay the recording through the engine in a
  scratch copy to test an idea overnight.
- Report (final message, also `report.md` next to the session in Drive): line 1 the most important thing; what went well;
  each problem with its moment in the recording and the likely cause in the code; a game plan per problem (what would
  change, how it would be measured with the usual rule: helps the public set, doesn't hurt the owner's recordings, three
  tempo seeds; which version number); a to-do list, most important first.
- **Nothing is fixed, committed or pushed** without the owner's yes (the same rule as the daily maintenance task).
- Storage: copy each session to Drive "ScoreAtlas/Recordings/Tester sessions/<id>" (FLAC parts, the rest as is, the report),
  check every file is there, then delete it from the server.
- Failures said plainly: a 400 "didn't reach this session" means the password secret isn't set for the environment; a
  403 means the app and the secret hold different passwords.

## Left to the run

How deep to go per session (a 30-second session needs less than a 20-minute one), which replays are worth running.
