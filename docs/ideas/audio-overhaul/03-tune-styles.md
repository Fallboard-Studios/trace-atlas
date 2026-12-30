# Idea: Audio overhaul phase 3 — tune styles and the song character

**Status: idea, 2026-12-20 ([the overview](00-overview.md)). Next: `interview-me`, spec, tasks.** Needs phases 1 and 2.

## Problem statement

How might the singer's tunes come in several distinct styles, each a set of numbers over shared dials, with each song
drawing one through its theme, so tunes stop sounding alike?

## Crawford's decisions (2026-12-20)

- Styles from dials; Hymn is today's tune. **First build: Hook, Groove and Drift.**
- **One song character per song**, weighted by theme; the character carries the tune style now and leans chords,
  development and swells in later phases.
- He will point at reference tunes rather than describe melodies; traits are measured, notes never copied.

## From the listening board's first round (Crawford, 2026-12-23)

- On Hymn's round 1 (phase 2's board, Kryndara's song 1) the one tune he did not like was the verse's candidate 2:
  "the unsyncopated quarter notes that just did steps ... it's almost ONLY walks on down beats, and that is boring."
  He named no other. Walks are not the trouble: "i don't mind walks".
- What that tune drew (read from the board's own code): `walk` with `short-short-long` in both A and B, so every note
  starts on a beat, and move odds that step about 73% of the time. Chorus candidates 2 and 7 also draw `walk`, beside
  a rhythm with off-beat eighths.
- **His ruling: a rule for this phase, not the board now. An idea's two cells include at least one with a note off
  the beat.** Hymn's on-beat-only cells are `walk`, `long-short-short` and `short-short-long`; pairing any two of them
  makes a tune with nothing off the beat. A round file cannot say this (it can only replace the cell list), so it is
  tune-maker code.
- Claude's lean, not ruled: the rule is per style, beside "each style lists the cells it may draw" below (Groove needs
  more than one off-beat cell, Drift may waive it), and the sweep counts it. Whether Hymn takes it, which would change
  the tunes worlds sing today, is for the interview.

## What the code says (verified 2026-12-20)

Why tunes sound alike (`TUNE_CELLS`, `writeBody`, `TUNE_FORMS`):

1. Every cell starts on slot 0 and fills the chord: no rests but the half close and the breath.
2. Lengths are 2, 4, 6, 8 slots on even starts; no off-sixteenth starts, no note across the chord's middle, no
   anticipation.
3. One way to move: a stepwise figure, moved / again / inverted, then a landing.
4. One shape: an arch inside about an octave with one high point.
5. Four forms (sentence, answer, middle, halves).

Themes already draw a per-song pick, `song.direction` (a `SONG_PICK_KEYS` weighted pick in `themes.ts`), the pattern a
`song.character` pick follows.

## Recommended direction

**New rhythm (on phase 1's beat-group cells):** cells with rests, off-beat starts, anticipations (a note a sixteenth
before the chord change, sounding into it), repeated-note pulses and sixteenth runs. Each style lists the cells it may
draw; the slot-8 rule becomes per style.

**New moves:** repeat (same note, allowed to run for Hook and Chant), chord-tone moves (Fanfare's arpeggio), runs.
Pentatonic and chord-tone palettes are subsets of what a chord already plays, so they ease the reserve; blue notes
need a reserved back slot like a passing step.

**New forms:** `aaaB` for Hook; a two-chords-per-idea option for Drift.

**The styles** (first build in bold):

| Style | Busy | Off-beat | Space | Palette | Motion | Shape | Range | Repetition | Form |
|---|---|---|---|---|---|---|---|---|---|
| Hymn | 3–6 | none | half close | step scale | steps | arch | ~octave | moved, one note varied | four families |
| **Hook** | high, sixteenths | some | little | step or pentatonic | repeats and steps | flat / wave | ≤ a fifth | near literal on every chord | `aaaB` |
| **Groove** | mid | lots, anticipations | rests on downbeats, short phrases | step, some blue | repeats, steps | wave | narrow | figure loose | answer |
| **Drift** | low, long notes over bar lines | none | lots | pentatonic | slow skips | falling / arch | wide, slow | loose | two chords an idea |
| Fanfare | mid | dotted | little | chord tones | leaps of 3rds–5ths | rising to a held top | up to a tenth | moved | sentence |
| Chant | mid | some | some | step | sits on one note, moves at phrase ends | flat | narrow | literal | answer |
| Cascade | high | some | after runs | step | octave runs | falling | wide | sequence | sentence |
| Folk lilt | mid | dotted swing | some | pentatonic | skips of thirds, turns | arch | ~octave | moved | answer |

**The draw:** a `song.character` pick key (in `SONG_PICK_KEYS`), weighted per theme, drawn per song on its own
stream. Classic spreads evenly. First-cut leans per theme are in `05-harmony-and-mood.md`'s theme table (shared). A
character is `hymn | hook | groove | drift` in this phase.

**Verse and chorus:** a later option lets a chorus draw a busier character than its verse. Not in the first build.

**The pin:** `?tune=hook` (beside `pinnedSinger`) forces a style for a listen.

**The sweep** gains per-style checks: Hook's repeat is literal, Groove has off-beats, Drift has space; today's checks
become Hymn's.

**Tempo fit:** a style must suit the theme's tempo band (Trench 25–45 BPM, Polar Low 120–160). Either a theme's weights
exclude styles that don't fit, or a style plays half-time or double-time; the spec picks one.

## Key assumptions to validate

- Every style's tune still passes `tuneNeeds` (every sung note is a note its chord plays).
- Hook, Groove and Drift are told apart blind on the board.

## Not doing (and why)

- Fanfare, Chant, Cascade, Folk lilt: numbers after the first three prove the dials.
- A change to the singer's sound per style (open question).
- A user control: phase 7.

## Open questions

1. Reference tunes for Hook, Groove and Drift (two or three each).
2. Tempo fit: exclude by weights, or half-time / double-time?
3. Does the singer's envelope or glide change with the style? Claude's lean: not in this phase.
4. Names: the Melody aspect already has `chanting` and `hypnotic`; the character names need their own.
