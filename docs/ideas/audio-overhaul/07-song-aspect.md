# Idea: Audio overhaul phase 7 — the Song aspect: choosing characters on Connect

**Status: idea, 2026-12-20 ([the overview](00-overview.md)). Next: `interview-me`, spec, tasks.** Lands after UI
Phase A builds Connect's Fine-tune group, and before UI Phases B to E name it.

## Problem statement

How might a listener steer what kind of songs a world plays, without an in-world control?

## Crawford's decisions (2026-12-20)

- "This could be user controlled somehow, maybe through aspects instead of in-world controls."

## What the code says (verified 2026-12-20)

- Aspect families (`src/data/bands/aspects.ts`): `melody, envelope, distance, voice, motion, performance`, all
  robot-side ("a family's keys are robot bands or sends, never `bpm` or a global row"). Each is a pick list; the deal
  (`dealAspects.ts`) seats one option per family per robot, dealt over companies. None picked = as theme.
- Song keys are the theme's alone ("no aspect family owns one, since a song map is the world's").
- Picks are carried in the payload and the link (`LoadingIdentity.aspects`), and a change retransmits the world.
- The Melody family's options include `hypnotic` and `chanting`.

## Recommended direction

- A new **Song** family (name open) on Fine-tune, beside the others; options are the characters.
- **Dealt over songs, not robots:** picks are dealt over song numbers (the endless setlist), so each song gets one
  character. Pick Drift and Groove and the songs alternate. None picked: the theme's weights decide.
- **The first world-side family:** the deal and `resolveBands` gain a world-side path.
- **Saved and linked like any aspect;** changing it retransmits, as every aspect does. An untouched world saves and
  links as before.
- **Mood** (phase 5) could be a second small family or an option row; open.
- The character's name can show on World's song line ("Drift, in A") once the transport strip exists.

## Not doing (and why)

- An in-world control.
- Exposing the board: it stays dev-only.

## Open questions

1. The family's name ("Song", "Character", other) and option names that don't clash with the Melody family.
2. Mood as its own family, or inside Song?
3. Does picking one character alone make every song that character (Claude's lean: yes)?
