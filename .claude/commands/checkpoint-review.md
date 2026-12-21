---
description: Review every task built since the last checked checkpoint (run in a fresh session, at a checkpoint)
argument-hint: <task file name, e.g. audio-overhaul-groundwork>
---

The name is: $ARGUMENTS

If no name is given above, work it out: run
`git log -1 --name-only --format= -- docs/tasks` and use the task file that
commit touched. If it touched more than one, stop and ask me which file. Name
the file at the top of your report.

The task file is ./docs/tasks/<NAME>.md and its spec is ./docs/specs/<NAME>.md,
where <NAME> is the name in UPPER_SNAKE_CASE (for example
`audio-overhaul-groundwork` gives `AUDIO_OVERHAUL_GROUNDWORK.md`).

If this session built any of the tasks under review, say so before anything
else: this review is meant for a fresh session.

Follow code-review-and-quality across all five axes on every task built since
the last checked checkpoint of the task file. If no checkpoint is checked yet,
start at the first task of the file. Find their commits with `git log` and name
the tasks and the commit range at the top of your report.

Read first: those tasks' sections, the spec sections they cite, and CLAUDE.md.
Then read the change as one diff (from the commit before the first task's to
the last task's), and the full files where the diff alone doesn't show the
context.

Each task was already reviewed alone against its acceptance criteria. Spend
your effort on what that misses:
- seams between tasks: what one task built and a later one uses differently
- code an early task added that a later one made dead or duplicate
- drift from the spec that built up across tasks
- cost on the measure tick and the audio path
- tests that overlap across tasks, or pass by coincidence

Report only; change nothing. Run `npm run build:types`, `npm run lint` and the
test files the tasks name, and say what you ran.

Give a verdict (APPROVE or CHANGES NEEDED), then findings grouped as Required,
Consider, Nit and FYI, each with file:line and, for Required, the failing
scenario. If an axis has nothing (security likely), say so in one line. End
with what you did not check.
