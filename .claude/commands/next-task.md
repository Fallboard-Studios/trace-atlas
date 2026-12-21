---
description: Build the next unbuilt task of a task file, one task only
argument-hint: <task file name, e.g. audio-overhaul-groundwork>
---

The name is: $ARGUMENTS

If no name is given above, work it out: run
`git log -1 --name-only --format= -- docs/tasks` and use the task file that
commit touched. If it touched more than one, or that file has no unticked task
left, stop and ask me which file.

The task file is ./docs/tasks/<NAME>.md and its spec is ./docs/specs/<NAME>.md,
where <NAME> is the name in UPPER_SNAKE_CASE (for example
`audio-overhaul-groundwork` gives `AUDIO_OVERHAUL_GROUNDWORK.md`).

Implement the next unbuilt task in the task file, one task only, using
incremental-implementation and test-driven-development.

Before starting:
- Check the current model. If it isn't Sonnet or Opus, stop and tell me.
- Run `git status`. If there are uncommitted changes other than `.claude/`,
  stop and tell me.
- Find the first unticked **Task** (not a checkpoint box) whose Dependencies are
  all ticked. Do not read the whole file: find the task by its heading, then
  read its section, the checkpoint that follows it, and the spec sections it
  cites.
- Name the task back to me before you write any code.

For the task:
1. Follow its Proof line. For a RED test, write the failing test first, cover the
   edge cases the Description and Acceptance criteria name, then make it pass.
   Make each mutant the criteria name, watch a test fail, and put the code back.
2. Run the task's Verification command, then `npm run lint` and
   `npm run build:types`. Run the full suite only where a checkpoint asks for it.
3. Before committing, launch the task-reviewer subagent with the task reference
   and the word "uncommitted". Give it nothing else: not your reasoning, not a
   summary of the change. It reports only; do not let it edit.
4. Triage its findings and tell me which are real and why the others are not.
   Fix the real ones the same way (failing test first if behaviour changes) and
   rerun the gates. If a finding would change the spec or cross a gate, stop and
   ask me.
5. Run the reviewer once more after fixes. If it still has a must fix, stop and
   tell me; do not loop.
6. Commit once the review is clean. Tick the task's boxes, add a Done line in
   the style of the Done lines already in the file, and use the task's commit
   message format. Do not push.

Stop and wait for me at any gate or checkpoint in the task file, at any
architecture question (CLAUDE.md says ask before changing audio or animation
architecture), and after finishing the one task.

Do not write tests that assert on source or file text. Do not skip or delete tests.
