# Intent: Tune styles, the first round — Hook, Groove and Drift beside Hymn

Confirmed via `interview-me` on 2026-12-29 (seven questions, then the restate: "yes, write the intent file"), ahead of
a `spec-driven-development` pass. This is roadmap 109, phase 3 of the audio overhaul: Stage 10 of [plan.md](../todo/plan.md), from
[the idea file](../ideas/audio-overhaul/03-tune-styles.md), under [the umbrella intent](audio-overhaul.md).

Lines marked **(Claude's)** were not ruled on. Claims about today's behaviour were read against `main` at 26474f12.

## Outcome

Each song draws one kind of tune, its **character**: Hymn (today's), Hook, Groove or Drift, leaned by the world's theme.
A listener hears what kind of song it is from the tune alone. The three new styles are records beside Hymn in
`TUNE_STYLES` (`src/data/tuneStyles.ts`), written by the same tune maker (`src/engine/tuneMaker.ts`).

## Why now

The singer's tune "is a little boring" (Crawford, 2026-12-20): the tune maker knows one kind of melody. The groundwork
(roadmap 105) and the listening board (roadmap 106) that this phase needs are both shipped.

## What the code does today

- **Every song is Hymn's.** `SongCharacter` is `'hymn'` alone (`src/types/song.ts`), and `songFrom`
  (`src/engine/songForm.ts`) sets it on every song. A section may carry a `character` of its own; nothing sets one.
- **Every rhythm fills its chord.** Hymn draws from ten cells (`TUNE_CELLS`, `src/data/tuneTables.ts`) of three to six
  notes, each 2, 4, 6 or 8 slots long (a slot is a sixteenth of a chord). A cell cannot hold a rest. Silence comes only
  from the half close and the breath after a landing.
- **Some rhythms are off the beat already.** Seven of the ten cells start a note on an off-beat eighth. `walk`,
  `long-short-short` and `short-short-long` do not. The idea file's "Off-beat: none" for Hymn is too strong. No note
  starts on an odd slot.
- **The dull pairing.** An idea's two cells must differ in note count, so the all-on-the-beat pairs are `walk` with
  either of the other two. They are about 7% of free draws (worked out from the table, before a song's used cells are
  taken out).
- **No note crosses a chord change.** Every note ends inside its chord. In `cutInBars` (`src/engine/tuneBars.ts`) a
  note that reaches a bar line is cut and struck again.
- **Tempo is half dealt with.** `holdFor` gives a chord 1 bar under 80 BPM, 2 from 80, 4 from 160, so a slot of the
  tune lasts about 0.19 s at its shortest in a seeded world. Only slow themes strain a busy tune: in Trench (25–45 BPM)
  a slot lasts 0.33 to 0.6 s.
- **A singer keeps one voice.** Its envelope is drawn at spawn. `singerAttackCap` (`src/data/bands/singer.ts`) caps its
  attack by the shortest note in the whole cell table, two slots, whatever style may draw it.

## Behavior

### The three styles

Crawford's reference tunes give **traits, never notes**: how busy, how off the beat, how wide, how much it repeats.

| Style | Reference | What the tune does |
|---|---|---|
| Hook | Daft Punk, "Around the World" | Short, narrow and busy, with sixteenths; mostly steps and repeats; nearly the same on every chord |
| Groove | Stevie Wonder, "Superstition", the sung line | Short phrases that push against the beat, with gaps for the band |
| Drift | Satie, "Gymnopédie No. 1" | Long, slow notes with lots of space; the tune comes in after the downbeat |

The idea file's style table holds the first-cut dials.

### The off-beat rule (Crawford)

- An idea's two cells include at least one with a note that starts off the beat.
- **Hymn follows it too.** Some songs in today's worlds therefore get a different tune. The three on-the-beat cells
  stay in Hymn's list; they are only never paired with each other.
- Hook follows it. Groove needs more off-beat notes than the rule asks. **Drift is let off.**

### The draw, by theme (Crawford)

- One character a song, drawn from weights the theme sets, on a stream of its own. It depends only on the world and the
  song's place, never on what played before.
- **A clear lean, with surprises:** a theme's favourite gets about half its songs and the others share the rest.
- **A style that cannot work at a theme's speed has a weight of 0 there.** Hook is 0 in Trench, Floe and Float. No style
  is played at half or double time to make it fit.
- **A weight per theme is enough:** a slow world of a theme that allows Hook (Classic, Wreck and Open Water can seed 40
  to 50 BPM) may still draw one.
- The weights, in parts of ten (Claude's first cut; "weights are fine", Crawford):

| Theme | BPM | Hymn | Hook | Groove | Drift |
|---|---|---|---|---|---|
| Classic | 40–100 | even | even | even | even |
| Float | 40–60 | 5 | 0 | 1 | 4 |
| Anchor | Classic's | 5 | 1 | 2 | 2 |
| Shatter | 110–140 | 1 | 5 | 3 | 1 |
| Undertow | Classic's | 1 | 1 | 3 | 5 |
| Trench | 25–45 | 3 | 0 | 1 | 6 |
| Tidepool | 90–120 | 2 | 5 | 2 | 1 |
| Floe | 30–55 | 4 | 0 | 1 | 5 |
| Thicket | 50–80 | 2 | 1 | 5 | 2 |
| Wreck | 40–65 | 5 | 1 | 1 | 3 |
| Open Water | 45–75 | 3 | 1 | 1 | 5 |
| Vent Field | 90–125 | 1 | 3 | 5 | 1 |
| Beacon | 50–80 | 2 | 5 | 2 | 1 |
| Polar Low | 120–160 | 1 | 3 | 5 | 1 |

### The bridge (Crawford)

- About one bridge in three takes another character: any of the others the theme allows, by the theme's own weights. A
  weight of 0 holds here too, so a Trench bridge is never a Hook.
- Only the bridge's tune changes. Its chords, band and swells do not.
- The verse and the chorus always share the song's character.

### Notes across a chord change (Crawford)

- A note may ring across a chord change **only if it belongs to both chords**, so its letter is the same on both sides.
  This serves Groove's early notes and Drift's long ones.
- Where no such note fits, the note starts on the change, as today.
- Melody Logic in CLAUDE.md stands as written.

### The singer's sound (Crawford)

- The singer's voice does not change with the character.
- The shorter attack that sixteenths need applies **only in themes that can play a Hook**. Trench, Floe and Float
  singers keep the cap they have now. Elsewhere a singer may start its notes more sharply than today, in every song it
  sings, a Drift one included.

### How it closes (Claude's; in the restate he confirmed)

- On the board, Crawford tells the four characters apart without being told which is playing, and would keep at least
  one candidate of each new style.
- Then he listens in Kryndara and a few themes.

## Style / constraint

- **Seeded and deterministic.** New draws go on their own streams. The off-beat rule changes Hymn's tunes on purpose;
  there is no "keep the existing sound" clause (pre-v1).
- **It must keep working when the setlist becomes endless** (phase 6): nothing here may count on a short, repeating
  list of songs.
- **Every sung note is a slot of its chord,** never a pitch string. `tuneNeeds` still reserves what a tune needs.
- **Beyond the off-beat rule, Hymn's numbers stay as they are** (Claude's; in the restate he confirmed). This answers
  the umbrella's open question 12 for this phase.
- **Themes only shape generation.** The weights are a new pick key, as `song.direction` is in `SONG_PICK_KEYS`
  (`src/data/bands/bandKeys.ts`). No slider is clamped, and moving the Tempo slider does not redraw a character.
- **No new code that assumes four beats or sixteen steps.** New rhythm is written as beat groups.

## Out of scope

- **Pulse, and the kinds of tune Crawford's own list asks for: a later stage of its own** (Crawford, 2026-12-29). Pulse
  is a stand-in name for minimalism: a short, even figure that goes round and changes very little at a time. His list:
  *Music for 18 Musicians*; *Koyaanisqatsi*; Radiohead, "Treefingers"; Bon Iver, "Lisbon, OH"; Jon Batiste and Cory
  Wong, *Meditations*; Bill Frisell, *Blues Dream*; The Postal Service. They are **not** references for Hook, Groove or
  Drift.
- **Fanfare, Chant, Cascade and Folk lilt:** Stage 11.
- **Songs that never repeat:** wanted (he said so again in this interview), and already phase 6's.
- **Chords, band development and swells that follow the character:** phases 4 to 6.
- **A chorus with a different character from its verse.**
- **A singer's sound per character.** Phase 6 already plans settings by character.
- **An early note that belongs to the coming chord alone.** Turned down for now because it breaks Melody Logic. If
  Groove sounds stiff on the board, it is a CLAUDE.md change for Crawford to make.
- **Any control for the listener** (phase 7). Character names show in developer tools only.
- **Retuning the singer's room or the band** (phase 4).

## Rulings after the restate (Crawford, 2026-12-29)

- **The later phase for his list and Pulse is a stage of its own,** apart from Stage 11. "New themes" in his answer
  means new kinds of tune, not new world themes.
- **Names:** Hook, Groove and Drift are fine for now. A naming pass comes before phase 7 shows them.
- **This phase is roadmap 109.**

Nothing is open for Crawford before the spec.

## Known implementation note (not yet spec'd)

- **What the style record lacks.** `TuneStyle` says nothing about rests, off-beat needs, notes across a change, how
  literally a figure repeats, or a palette. `TuneCell` cannot hold a rest.
- **Rules in the maker that fight Hook:**
  - no note may sound three times running (`thrice` in `writeBody`), which also stops Groove's repeats;
  - the body's last statement always has one note changed, so no repeat is fully literal;
  - `octaveNear` counts on a window of 12 semitones or more, and the board's `candidateFaults` asks for ten or more of
    room above the start. Hook wants a fifth (7).
- **Drift's wide window.** `octaveShift` counts on a window that spans three octave numbers at most.
- **Forms.** Hook's `aaaB` and Drift's two chords to an idea are new. `TUNE_FORMS` has forms for two, three and four
  passes, so `aaaB` needs an answer for shorter sections.
- **Ringing across a change** needs a way to hold a note over a bar line, and a slot for it in both chords: the reserve
  must count it on the second chord too. The band's sung-bar test (`isSungBar`), the calm and busy changes, the harmony
  and the counter-melody all read notes that stay in their chord.
- **Drift's silences lift the band.** `isSungBar` asks whether the tune sounds in a bar's second half, so an empty bar
  gives the band its room back. The spec says whether that is wanted.
- **The attack cap** must read the cells of the styles the loaded theme can draw. For Trench, Floe and Float to keep
  their cap, no Hymn, Groove or Drift cell may hold a note under two slots. With one-slot notes Classic's cap halves,
  from 0.375 s to 0.1875 s. Aspect deals (`aspectDeal.ts`) call `singerBands` too.
- **The bridge and the memo.** `songFrom` picks styles from section plans that carry no `character`, while `songTunes`
  reads the finished song. The two must agree (groundwork spec §7.3). The spec also says whether `sameSong` reads the
  character.
- **The tune sweep.** `src/systems/tuneSweep.ts` prints two slots a position and checks Hymn's rules, among them that no
  note crosses a strong beat and that the breath starts at the chord's middle. Each style needs checks of its own, and
  the off-beat rule needs one.
- **The pin.** The idea file wrote `?tune=hook`. The developer's pins are parts of `?pin=` (`src/utils/debugParams.ts`),
  so a part such as `tune:hook` fits better (Claude's).
- **The board** shows the newest Hymn round only, and shows each candidate's rhythm. It needs a pick of style, a first
  round for each new style, and a way to listen without seeing which style is playing.
