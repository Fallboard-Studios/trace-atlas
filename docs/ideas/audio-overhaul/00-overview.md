# Idea: The audio overhaul — song characters, a bass seat, a band that answers, and songs that never repeat

**Status: refined with Crawford in one thread, 2026-12-20, ahead of `interview-me` and `spec-driven-development`.
Nothing is specced or built.** Read against `main` at PR #707 (the pitch walk merged). This overview carries the
decisions and the order; each phase has its own idea file beside it (`01-…` to `07-…`), written so one build session
can start from one file. The files live in `docs/ideas/audio-overhaul/`.

Crawford's decisions, Claude's leans and the open questions are kept apart in each file. A lean is not a decision.

## Problem statement

How might we make a world's songs sound like they have character, unity, clarity and variety, so a listener hears a
real tune with a real band under it, each world sounds like its theme, and the music never simply loops, while keeping
everything seeded, deterministic and ready for a transport and an export later?

## Why

- Crawford, 2026-12-20: the singer's tune "is a little boring". The tune maker knows one kind of melody: every cell
  starts on the downbeat, never rests, never syncopates, and every line is the same stepwise arch with one landing
  shape (`TUNE_CELLS`, `TUNE_FORMS`, `writeBody` in `src/engine/tuneMaker.ts`). The pitch walk polished that one style.
- Bass is "often missing completely" (Crawford): nothing in a song asks for it (phase 4).
- The band's development "is barely noticeable" (Crawford): the room caps the group in front at as written whenever
  the singer sings, and the change recipe saves its audible moves for last (phase 4).
- Themes set sound, tempo and intensity, but no musical character, so two slow themes differ only in timbre.

## Crawford's decisions (2026-12-20)

- Melody **styles** built from shared dials, today's tune kept as one style (Hymn). First build: **Hook, Groove and
  Drift** beside Hymn.
- A **dev-only listening board** is built **before** the styles, so his ear tunes the numbers.
- Chords and development are designed **with an eye to the styles from the start**: one **song character** per song
  leans the tune, the chords, the band's development and the swells.
- The listener chooses characters through **an aspect** on Connect, not an in-world control.
- **Bass must be represented** reliably.
- The band **sometimes quotes the tune**, or parts of it.
- The band **may share the singer's octave**: no register rule.
- **No limit on how many songs a world plays**: no repeating setlist.
- The **world's theme** (the opener's figure) **finds its way into other songs** now and then: bridges, band parts.
- **Minor chords and minor-centred songs** are welcome.
- **Keep all fourteen themes** for now; the new attributes should pull the overlapping ones apart, chosen carefully.
- The singer's **ducking and cap** were added because the singer wasn't noticeable; **retune them after** all this.
- Swells (FX Rate, Length, Depth) are part of this, and **themes should shape them**.
- Transport (play, pause, previous, next) and export are **later**, but the design must leave room for them.
- Time signatures **X/4 with X from 3 to 16** are wanted **later**; nothing else but /4.
- **Chords of different lengths are welcome** ("I'm not against different lengths"): phase 5.
- The audio overhaul goes **before the UI overhaul**, except that UI Phase A (structure only) can run alongside.

## The phases

| # | File | What it delivers | Changes the sound? |
|---|---|---|---|
| 1 | `01-groundwork.md` | `TuneStyle` record (Hymn byte for byte), meter-ready cells, shared "start a song" function, theme-sheet columns | No |
| 2 | `02-listening-board.md` | Dev-only board: eight candidates, Keep/Bin/Love, export; dials for Hymn and the room | No (dev only) |
| 3 | `03-tune-styles.md` | New cells and moves; Hook, Groove, Drift; the song character draw by theme; the pin | Yes |
| 4 | `04-band.md` | Bass seat and voice budget; the band quoting the tune; development recipes; room retune | Yes |
| 5 | `05-harmony-and-mood.md` | Chord leans per character; chords of different lengths; minor-centred songs around `vi7` | Yes |
| 6 | `06-song-level.md` | Endless setlist; world theme returns and cameos; tempo per song; delay, Humanize, swells by character and theme | Yes |
| 7 | `07-song-aspect.md` | The Song aspect on Connect's Fine-tune (after UI Phase A) | Yes (user choice) |

**Later, as one clock item of their own:** other time signatures and slowdowns at endings. Both change how long a
measure is in seconds, so they belong together. The Score (roadmap 90) is closed, so this needs its own roadmap entry.
Transport and export also come later.

**Chords of different lengths are in** (Crawford, 2026-12-20: "I'm not against different lengths"). Lengths in whole
bars, or half bars, don't change how long a measure is, so they don't need the clock work: they land in phase 5, with
groundwork in phase 1.

## Rules every phase keeps

- **Melody Logic holds:** a note is a slot of its chord, never a pitch string; letters are worked out, never stored.
- **Seeded and deterministic:** the same world and song number play the same thing. Nothing keeps a running count.
  A new draw goes on its own stream so it shifts no existing draw unless the spec says so.
- **A song depends only on the world and its song number** (and the loading identity), never on what played before.
  So a transport can jump to any song, and an export renders the same song.
- **Parts stay separable:** the singer, the bass seat and any quote each stay one robot's notes (one MIDI track each,
  later).
- **No new code that assumes four beats or sixteen steps:** read `BEATS_PER_MEASURE`, and write new rhythm as beat
  groups (phase 1).
- **Themes only shape generation:** new theme keys set loading bands; no slider range or edit is clamped.
- **An untouched world** still saves and links as it does today, apart from what a phase deliberately changes in
  the sound (pre-v1: no "keep the existing sound" clause).
- **The board judges it:** each phase that changes the sound ends at a listen on the board (a gate Crawford owns).

## The dials (shared words for every style and character)

| Dial | What it controls | Today (Hymn) |
|---|---|---|
| Busy | Notes per chord (cell note counts) | 3 to 6 |
| Off-beat | Notes starting between beats, and anticipations a sixteenth before a chord change | Never |
| Space | Rests inside a phrase; pickups and rest starts | Only the half close and the breath |
| Note palette | Chord tones, pentatonic, the full step scale, blue notes | The step scale |
| Motion | Repeats, steps, skips, leaps | Mostly steps |
| Shape | Arch, rising, falling, wave, flat | Arch |
| Range | How wide the tune spreads | 19-semitone window |
| Repetition | How literally the figure returns | Moved, one note varied |
| Form | How ideas lie over passes | Four families |

## The eight styles (names are stand-ins)

Hymn (today), **Hook**, **Groove**, **Drift** (first build), then Fanfare, Chant, Cascade, Folk lilt. Each is a preset
over the dials; descriptions are in `03-tune-styles.md`. "Chant" clashes with the Melody aspect's `chanting`, and the
naming pass must avoid it.

## Open questions (whole overhaul)

1. Do the eight styles cover what Crawford has in mind? Which are missing, which cut?
2. Is a character drawn per song (recommended), per world or per section?
3. Does the singer's sound change with the character (shorter envelope for Hook, more glide for Drift)? Claude's
   lean: not in the first build.
4. Reference tunes: two or three each for Hook, Groove and Drift (song names, game themes or short recordings), to
   set first-cut numbers. Traits are measured, never notes copied.
