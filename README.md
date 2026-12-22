# ScoreAtlas lab runs

This branch holds the lab's tests of ScoreAtlas's score following on **public** pieces, run on GitHub's computers (`.github/workflows/lab.yml`).
It isn't the app: that is on `main`. Nothing here comes from the app's users.

- The scores (`lab/ab/mu5`, engraved again with MuseScore), readings of them (`lab/ab/omr`), bar times and note lists come from
  [ASAP](https://github.com/fosfrancesco/asap-dataset) (F. Foscarin and others) and [MAESTRO](https://magenta.tensorflow.org/datasets/maestro) (C. Hawthorne and
  others), both CC BY-NC-SA 4.0; so are these files, changed as said here. The recordings are fetched from MAESTRO by the jobs, not kept here.
- `lab/inst-*` is [Audiveris](https://github.com/Audiveris/audiveris) 5.9.0 (AGPL 3) with the patches in `server/audiveris-patches` of `main`; versions being tried have their
  difference as `lab/inst-*.patch`.
- `testsound` is made-up playing of made-up pieces (synthesized by the tools in `tools/` of `main`), for the app's own tests.
- The rest is ScoreAtlas's own code.
