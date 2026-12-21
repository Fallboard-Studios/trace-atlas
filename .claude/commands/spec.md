---
description: Write the spec for an intent file
argument-hint: <intent name, e.g. audio-overhaul-groundwork>
---

The name is: $ARGUMENTS

If no name is given above, work it out: list the files in ./docs/intent/ that
have no spec of the matching name in ./docs/specs/ (leave out the template).
If there is exactly one, use it and name it back to me before you start. If
there are several, take the one changed most recently (`git log`, or untracked
in `git status`) only if it is clearly the newest; otherwise list them and ask.

The intent is ./docs/intent/<name>.md. The spec goes to
./docs/specs/<NAME>.md, the same name in UPPER_SNAKE_CASE (for example
`audio-overhaul-groundwork` gives `AUDIO_OVERHAUL_GROUNDWORK.md`). If the intent
file does not exist, stop and tell me.

Follow the spec-driven-development skill. Write the spec for the intent from
./docs/specs/SPEC_TEMPLATE.md.

- Check every claim about today's code against the repo, and name the file and
  function for each.
- If the intent conflicts with a CLAUDE.md constraint or guardrail, stop and
  tell me; do not write around it.
- Proofs follow CLAUDE.md: tests exercise code, never file text; a change with
  no behaviour gets a named look or read, not a test. Do not copy test steps
  from specs written before 2026-10-23.
- No "keep the existing sound" or compatibility clauses.
- Put what you had to assume under Open Questions, with your recommendation for
  each. Do not start on tasks.
