# riding agent progress

heartbeat: 2026-12-14T23:11:30Z

## Done
- (nothing yet) Run started; baseline builds and all 34 tests pass.

## In progress
- Item 1, two physics modes (Realistic and Fun), in a new file `src/modes.js`, hooked into `simulate` in `src/ski.js`.

## Next
- Item 2 (sense of speed and close calls), item 3 (flips, new file `src/tricks.js`), then 4-8 in order.

## Decisions
- Fun mode keeps today's physics as its base, so the existing gold times and tests stay valid. Realistic is a new, slower, true-to-life parameter set with its own gold times.
- With no mode given, `newRun(course)` and `simulate` behave as they do today (Fun).

## For the other agents
- Planned interface (will be confirmed here when pushed):
  - `settings.physics` is `'fun'` or `'realistic'`. `newRun(course,{mode})` stores it as `p.mode`.
  - Records and ghosts will be stored per mode through a helper in `src/modes.js`.
  - I will keep my edits to `simulate` in `src/ski.js` small and put new logic in new files, to keep merges easy for the mountain agent.
