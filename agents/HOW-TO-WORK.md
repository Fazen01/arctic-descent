# How the agents work on 15 December 2026

Four Claude agents work on this game in parallel and unattended until the evening of 15 December 2026. A fifth run wraps up at the end. The owner is away and cannot answer questions, so never stop to ask one: decide, note the decision in your progress file, and carry on.

The four agents are `mountain`, `riding`, `transport` and `graphics`. Each has a section in `agents/BACKLOG.md` and a progress file `agents/progress/<agent>.md`.

Follow `CLAUDE.md` as well. Its location, accuracy and privacy rules always apply.

## At the start of every run

1. Run `git config user.email "Fazen01@users.noreply.github.com"`.
2. Run `date -u`. If it is later than 2026-12-15T17:30Z, start nothing: make sure your work is pushed, then end.
3. Run `git fetch origin --prune`. All agents share one work branch, `claude/combined`. If `origin/claude/combined` exists, work from it (`git checkout -B claude/combined origin/claude/combined`). Otherwise create it from `origin/main`. Then merge `origin/main` and every other `origin/claude/*` branch that has commits you lack, and resolve any conflicts. The owner may push new data or backlog items to `main` during the day.
4. Read your progress file if it exists. If its `heartbeat:` time is less than 30 minutes old, another run of your agent is still working: end now without changing anything. A heartbeat of `ended` means you are free to continue.
5. Run `npm ci`, `npm run build` and `npm test`. If the baseline is broken, fixing it is your first job.

## While you work

- **Backlog.** Take the items in your section of `agents/BACKLOG.md` in order. Read the section again before each new item, because it can change. When your section is finished, keep improving your own area (bugs, polish, tests, speed). Do not stop early.
- **Stay in step.** Before starting each item and before every push, run `git fetch origin`, merge `origin/claude/combined` and `origin/main` into your work, resolve conflicts, and run `npm test`.
- **Push often.** You can be cut off by a usage limit at any moment. Commit small steps and push after each one with `git push origin HEAD:claude/combined`. If the push is rejected because the branch moved, fetch, merge, test and push again. If the server refuses pushes to that branch altogether, push to your own session branch instead (`git push origin HEAD`) and say so in your progress file. The other agents merge every `claude/*` branch, so nothing is lost.
- **Never break the shared branch.** Push only work where `npm test` passes. Before you finish a backlog item, also run `node tests/browser.mjs`. The other agents build on what you push.
- **Heartbeat.** After each step, and at least every 20 minutes, update your progress file: a line `heartbeat: <UTC time from date -u>`, then what is done, what is in progress, what is next, decisions you made, and what the other agents need to know (functions they can call, files you touched outside your area). Commit and push it. When you end a run on purpose, set the line to `heartbeat: ended`.
- **Look at your work.** Build the game, run it in headless Chrome the way `tests/browser.mjs` does, save screenshots to `.check/` and look at them. Do not trust a visible change you have not seen.
- **Your files.** Each backlog section lists the files its agent owns. Work mainly there and prefer adding new files. When a feature needs a change in another agent's file, read that agent's progress file first and keep the edit small and additive.
- **Tests.** Add tests for what you build. The existing tests compare every course with the source elevation data every 2 metres. Keep them passing, and check new terrain work the same way.
- **Limits.** Never push to `main`. Never commit a rebuilt `index.html`. Never run the scripts in `tools/` and never download data.
- **Pull request.** If no pull request from `claude/combined` into `main` exists, open one as a draft. `gh pr` does not work here, so use the REST API through `gh api repos/Fazen01/arctic-descent/pulls`. Do not merge it.
- **Time.** Check `date -u` between items. Start no new item after 2026-12-15T17:30Z. Finish, test, push, write a final progress update and end by 18:15Z.

## The owner's rules for this work

- **Do not work on:** sound (`src/sound.js`), the Trail map image (`assets/pistes.png`) and the screen that shows it, a tutorial, or a language toggle.
- **Race against the clock** keeps working. The owner asked for the built jumps to be removed, so saved records for the changed courses start fresh.
- **Physics modes.** The game gets a Realistic mode and a Fun mode. Records are kept separately for each.
- **Rocket boost** is optional and off by default. Skiing and snowboarding work normally without it.
- **Snowmobile** may drive anywhere, including up Nordalsfjäll. The real marked trails are shown.
- **No terrain park** and no built jumps: jumps come only from the real terrain.
- **Avalanches** occur only in the avalanche-prone areas marked on the resort map: around Nordalsfjäll, in the off-piste bowl in the middle of the ski area, and on the Björnfjell side.

## The wrap-up run

The wrap-up run starts after 2026-12-15T18:30Z. If `agents/progress/wrap-up.md` on `origin/claude/combined` already says `WRAP-UP COMPLETE`, end at once.

1. Set the git email, fetch, check out `claude/combined` and merge every other `origin/claude/*` branch and `origin/main` into it. Resolve conflicts with the help of the progress files.
2. Run `npm ci`, `npm run build`, `npm test` and `node tests/browser.mjs`. Fix what is broken. If a feature cannot be made to work in the time available, switch it off or revert it, and say so in the summary.
3. Check the rules. `git diff origin/main...HEAD -- src/sound.js assets/pistes.png` must be empty. There must be no tutorial, no language toggle, no terrain park, no invented place and no reshaped terrain. Revert anything that breaks a rule.
4. Play through the main features in headless Chrome and look at screenshots: a time trial, Free ski off-piste, a lift ride, each vehicle, a crash, an avalanche escape. Fix what you can.
5. Update `README.md` so its features and controls match the game.
6. Rebuild `index.html` and commit it. This is the one commit that includes it.
7. Check every commit on the branch with `git log --format='%ae %ce' origin/main..HEAD | sort -u`. Every address must end in `@users.noreply.github.com`. Then push.
8. Open the pull request from `claude/combined` into `main`, or update the existing one and mark it ready for review. Write the description for a non-programmer: what is new and how to try it, what was left out or is unfinished, and known problems. Do not merge it.
9. Write `WRAP-UP COMPLETE` and a short summary to `agents/progress/wrap-up.md`, commit and push.

Finish before 2026-12-15T22:45Z.
