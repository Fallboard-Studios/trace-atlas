# Idea: Audio overhaul phase 6 — the song level: endless setlist, the world's theme, tempo, swells and other settings

**Status: idea, 2026-12-20 ([the overview](00-overview.md)). Next: `interview-me`, spec, tasks.** Needs phase 3; parts
can split into their own specs (setlist and theme; tempo and settings; swells).

## Problem statement

How might a world play songs that never repeat yet still feel like one world, with each song's tempo, space, feel and
automation following its character and theme?

## Crawford's decisions (2026-12-20)

- "We don't really need to limit how many songs are played per world. Why repeat when we don't have to?"
- "The world's theme sometimes finds its way into bridges, band parts etc. occasionally of other songs."
- Swells "need to be brought in here as well", and themes should impact how they work.
- Dynamics and rubato were raised; slowdowns and meters belong to a clock item of their own, later.
- Transport and export later, room left for them.

## What the code says (verified 2026-12-20)

- The setlist: the opener (song 0, played once), then 3 or 4 songs round and round (`SONG_SYSTEM.md`, "The setlist and
  its draws"). Songs are worked out from the world's key and memoised.
- Tempo is one per world (`bpmSeed.ts`, the theme's `bpm` band, the Tempo slider); the hold (`holdFor`) follows it.
- The break: `GAP_SECONDS` (5) of silence after each song (`gapBars`).
- Swells (`src/systems/audioSwells.ts`, 979 lines): a trigger roll each sixteenth (FX Rate = `swellFrequency`), a
  random eligible target, a ramp out and back over FX Length (`swellDuration`) by up to FX Depth, written through the
  store so sliders move. Targets: global EQ and filters (`SWELL_GLOBAL_TARGET_IDS`); robot volume, layer gains and
  detune, ADSR, sends (`SWELL_ROBOT_ATTRIBUTE_IDS`). Rolls seeded by measure. Reads no section, chord, singer or
  intensity. No theme band sets the swell settings.
- Per-note expression exists but is random: Dynamics, Accents, Rests (the Performance aspect), Humanize (ms scatter).
  Tempo never changes.

## Recommended direction

### An endless setlist
- Song N is a pure function of the world and N; any song can be reached by number (transport, export).
- Alike rules across neighbours: a song may not repeat the character, key or shape of the two before it.
- The memo keeps only the last few built songs.
- **The opener is the world's theme song** and returns every few songs (first cut: every 5th).
- The Song aspect (phase 7) deals by song number.

### The world's theme in other songs
- The opener chorus's idea A figure (as moves in steps) is the world's theme. Stored as steps on each chord's scale,
  it fits any song's key and chords, and takes the host song's character rhythm and mood.
- Appears as: a bridge singing it instead of its own tune; a band quote of it; an intro or outro hinting its first two
  or three notes.
- About one song in three, never two in a row; a draw per song on its own stream. If cameos keep it in the ear, the
  opener can return less often.

### Tempo per song
- Each song nudges tempo from the world's (about ±10%); the change happens in the silent break, so the clock never
  changes mid-song. The Tempo slider stays the world's centre. A character may lean half-time or double-time feel.

### Settings by character and theme

| Setting | Idea |
|---|---|
| Delay time | Character picks the rhythm: dotted eighth (Hook, Groove), long wash (Drift), slapback (Fanfare) |
| Humanize | Tight for Hook and Groove, loose for Drift and Folk lilt |
| Song length | Hook shorter, Drift longer; the break's length could follow the theme |
| Key, song to song | Consecutive songs move to a related key (up a fourth, relative minor), giving the world a home key |
| LFO rates | Synced LFOs lock to phrase lengths (one cycle per 4 bars) |
| Width, pedals | Choruses wider; a pedal can come in for one section as a song swell |
| Compressor | Hook can pump lightly with the beat (a beat-synced gain swell, not true sidechain) |

### Expression

- **Dynamics:** strong beats a little louder (from the meter's grouping); the singer swells toward its high point and
  eases at phrase ends; the band builds over the bar before a chorus.
- **Feel:** a groove per character (swung eighths, laid-back bass, pushed Hook): systematic micro-timing, not random.
- **Articulation:** legato inside a phrase, detached at its end, by character; grace notes and turns for Folk lilt.
- **Not now:** free rubato (fights the one clock, replay and export); slowdowns at endings wait for the clock item.

### Swells that follow the song
- **Song swells on purpose:** a rise over the bar before a chorus peaking on its first bar (filter opens, highs up); a
  wetter, darker bridge; the filter closing into an ending (ties to thin and fade endings).
- **Targets by section and character:** chorus brightness and width, bridge sends and darkness; Drift slow filter and
  reverb, Groove short envelope moves.
- **Rate scales with intensity;** swells start on bar lines and run 2, 4 or 8 bars.
- **Random swells stay,** smaller, as a background layer.
- **Seats protected:** no volume swells on the singer or the bass seat; timbre swells are fine.
- **Theme bands:** `swell.rate`, `swell.length`, `swell.depth` and weights over the target pool become theme keys
  (generation only; sliders stay editable). Float: rare, long, shallow, filters and sends. Polar Low: frequent, short,
  deep, volume and EQ. Undertow: detune and filter. Beacon: almost none.
- **Transport:** a jump to another song cancels swells in progress and restores their values first.

## Key assumptions to validate

- Building song N directly (without songs before it) gives the same song as playing up to it.
- A tempo change in the break is inaudible as a change (only the next song is faster or slower).

## Not doing (and why)

- Meters and slowdowns: a clock item of their own, later. (Chords of different lengths are phase 5.)
- Free rubato.

## Open questions

1. Opener return: every 5th song, less often, or never (cameos only)?
2. Tempo nudge size: ±10%?
3. Which settings land in this phase versus a follow-up?
