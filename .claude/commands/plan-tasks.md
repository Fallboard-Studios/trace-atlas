---
description: Turn a spec into a task file
argument-hint: <spec name, e.g. audio-overhaul-groundwork>
---

The name is: $ARGUMENTS

If no name is given above, work it out: list the files in ./docs/specs/ that
have no task file of the same name in ./docs/tasks/ (leave out the template).
If there is exactly one, use it and name it back to me before you start. If
there are several, take the one changed most recently (`git log`, or untracked
in `git status`) only if it is clearly the newest; otherwise list them and ask.

The spec is ./docs/specs/<NAME>.md and the tasks go to ./docs/tasks/<NAME>.md,
where <NAME> is the name in UPPER_SNAKE_CASE (for example
`audio-overhaul-groundwork` gives `AUDIO_OVERHAUL_GROUNDWORK.md`). If the spec
does not exist, stop and tell me.

Follow the planning-and-task-breakdown skill. Turn the spec into tasks from
./docs/tasks/TASK_TEMPLATE.md.

- If the spec still has open questions that change the tasks, list them and stop.
- One task is one commit: scope S or M, split anything larger.
- Every task has a Proof line (RED test with its file, or a named look or read
  for docs, CSS, copy and deletions), acceptance criteria that cite the spec
  section, the mutants that must fail, a Verification command, Dependencies and
  Files.
- Group tasks into slices that each end in a PR, with a checkpoint after each
  phase and a stop gate wherever I have to listen or look.
- Check that every file and function a task names exists, or is created by an
  earlier task.
- Do not write code.
