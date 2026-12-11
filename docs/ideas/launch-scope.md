# Idea: Launch scope — a music box, not a music generator

**Status: refined with Crawford in one `/idea-refine` session, 2026-12-02.** The direction is confirmed; nothing is
interviewed, specced or built. Each numbered item under [Scope](#scope-in-order) gets its own interview, spec and plan
when its turn comes. This doc replaces the world melody's direction (roadmap
[95](../todo/roadmap.md#95-the-world-melody-a-tune-each-world-keeps-sung-by-its-robots), its
[idea](world-melody.md)): the world tune is to be removed and feature C is not continued. [plan.md](../todo/plan.md)
was re-ordered to this list the same day, and the six items outside the line were closed.

**Revised 2026-12-02, in a second session ([songs and sections](songs-and-sections.md)).** Scope items 1 and 2 are
now that doc's five steps, built in its order. Three things written below no longer hold: a visit does not draw an
arrangement (a section's variation says who sings); the chords are not a meander with no structure (a song's sections
pick progressions tagged for them, in one mood); and the fleet's journey, its spans and each company's own comings
and goings give way to one song form. Items 3 to 8 stand. If that doc's first step does not sound like songs, items 1
and 2 as written here are the fallback.

Crawford's points, Claude's leans and the open questions are kept apart below. A lean is not a decision.

## Problem statement

How might we get Trace Atlas to a launch that a curious non-musician enjoys in two minutes and Crawford would leave on
for twenty, by finishing a short list of named things and closing everything else?

In Crawford's words: "This needs to be a music box, not a music generator. I've gotten too large in the
backlog/roadmap etc."

## What Crawford wants (his words and decisions, 2026-12-02)

### The list

"I need to fix melodies (i have a much simpler idea than what we've been doing), the mix, add chord progressions,
update the content & the ui, then add the docs module. I might cut some options for users, or maybe simplify them a
bit. At that point i think i'm ready to launch."

### His notes, as he wrote them

**New melody:**

1. "we already have a melody and harmonies written per company. Let's just use that, no need for this other
   primary/secondray melody stuff. We'll remove most of the new code related to that by teh end of this."
2. "The UI determines the robot hierarchy (lead, second chair, third chair), which is assigned round robin style. The
   first lead robot (top on mobile, top left on desktop) is the "primary" lead whose melody is used as the basis for
   the rest of the company."
3. "robots still have their own melody determined at spawn which they play either as a freelancer or as the primary
   lead."
4. "when a company changes, all robots recalculate their company melody as needed."
5. "similar to today, robots should play (based on their role) either the primary lead's melody or create their own
   harmonies with the harmony rules devised today for the soon-to-be-gone primary/secondary melodies. Second chair
   should gravitate towards 2 steps away, third chair is broader than that."
6. "variants: we'll need to go through each variant and decide how it works in this new system. Just removing the idea
   of primary/secondary melodies and instead using the robot's melody (or the company melody/harmony) is likely fine."

**The mix:** "Done after the new melody, just fine tuning options overall and for the themes."

**Chord progressions:** "1) Write new chord progressions. 2) tag them 3) have the system meander through related
progressions."

**The content:** "Once over, consider easing up on sci fi."

**The ui:** "New logo, replace inter, clean up EVERYTHING." (The app has no Inter: its faces are Rajdhani, Titillium
Web and Fugaz One. Asked which he meant: "don't know what i was thinking, disregard." So no font change is asked for.)

**The docs:** "New component that helps users understand what they're looking at."

### His decisions in the session

- **The first audience is curious non-musicians:** friends and strangers who like the look and the sound and do not
  know synth words.
- **Arrangements: a visit has a character.** Each time a company comes out, it draws one arrangement for that visit,
  from a short list. "variants can be cut, i'm also open to new ones."
- **Alternating is in.** It is how a member's own melody is still heard.
- **Chords: a tagged meander with no controls.** No Mood row and no tag filter. "C major is home." How many
  progressions is to be decided.
- **If the list runs long, the docs module slips first.**
- **He makes the logo.**
- **CLAUDE.md follows:** "we'll need to update claude.md probably a lot."
- **All ten of Claude's subtractions and additions are in** ("i like it all"); they are written into
  [Scope](#scope-in-order) and [Not doing](#not-doing-and-why) below.

## What the code says (verified 2026-12-02)

- **A company today is one voice and one rhythm, with notes by chance.** A seeded company's members inherit their
  founder's voice, register and rhythm settings, so they play its onsets and note lengths exactly, but each member's
  notes come from its own `compositionSeed` ([COMPANIES.md](../COMPANIES.md), "A seeded company is a family"). So his
  note 1 is half true, and the new melody changes one thing: where a member's notes come from.
- **The roster's order is already the hierarchy.** A company's tiles are the locale's robots in roster order, filtered
  by `companyId` (`src/utils/rosterRows.ts`), not `Company.robotIds` order. The first tile is the founder, the robot
  that already sets the company's voice, rhythm and pace. A robot from earlier in the roster that is moved into a
  company becomes its first tile, so it would become the lead.
- **What goes.** On `main` the world tune is `worldTune.ts` (591 lines) and `tunePresentation.ts` (306 lines), with 90
  lines that name it across 21 other source files: 30 in `AudioEngine.ts`, and the dial's path through the store, the
  save, the link, the band table and the copy. Feature C adds 2,063 lines on `feature/world-melody-c`, which is not
  merged.
- **The tune and the chords are tied today.** The world tune reads the chord table's commonest notes, so a chord edit
  can rename a tune's notes. A company melody is slot indices, as every robot melody is, so new progressions cannot
  break it.

### Measured: how full a company lead's melody is

A scratch probe over the 288 seeded company leads of the 121 sim worlds, each lead's melody as spawn composes it
(the harness of `melodyDevelopment.worlds.test.ts`):

| Read | Leads |
|---|---|
| Notes a bar, median | 5 |
| Three notes a bar or fewer | 33.7 % |
| Different pitches a bar, median | 3 |
| One pitch, repeated | 19.4 % |
| Four or more notes and three or more pitches | 51.4 % |
| Never develops (max intensity 0) | 27.8 % |

By world: 26 of 121 have no lead with four or more notes and three or more pitches, 28 have every lead there, and 44
have a lead on one pitch. That bar is Claude's, a first cut. Freelancers read the same as leads, since both draw from
the same bands.

## Recommended direction

**The world tune goes, and a company sings its lead's melody.** The first robot in a company's row is its lead. The
other members take seats by round robin (lead, second chair, third chair) and play either the lead's melody or a
harmony of it by the chair rules built for feature C. A robot keeps its own spawn melody and plays it as a freelancer,
as a lead, and in the alternating arrangement. The lead's melody already repeats every bar and already develops on the
company's journey, so a repeating tune that develops comes with no new machinery.

**A visit has a character.** A company comes and goes as one (roadmap 94), so a visit is a unit that exists. Each
visit draws one arrangement from a short list. The spans of the fleet's journey, the presentation draw, the singing
order, the quick and slow singers, the dip and the Melody dial all go with the world tune.

**The chords become a catalogue the world wanders through.** Tagged progressions, a walk between related ones worked
out from the seed and the measure alone, and a home the walk returns to. Nothing on screen.

**Then the polish, in an order that writes nothing twice:** the mix once the notes have stopped changing, the options
before the words, the words before the look, the docs last.

### The arrangements (candidates)

At most four ship (Claude's cap). One ships only if Crawford can tell it from the others in a blind listen.

| Arrangement | What it is | From |
|---|---|---|
| Section | Lead, second chair and third chair by seat, for the whole visit | static |
| Growing | All on the lead's melody, then one seat at a time moves to its chair | growing; sparse folds in |
| Alternating | Two bars of the arrangement, then two of each member's own melody | alternating; in by Crawford's word |
| Trading | Two companies swap bars, each on its own arrangement | mixed |
| Round | The chairs sing the lead's melody half a bar late | new |
| Pass the notes | The melody's notes are dealt round the seats | new; what wandering wanted to be |
| Guest | A freelancer sits in on a company's melody | new; gives duet a meaning |

Duet and wandering as built do not carry over: both passed one world tune round the fleet, and inside a family a seat
swap is one voice in one register.

## Scope, in order

Each "done when" is Claude's first cut, to be settled in the item's own interview. Items 1 and 2 are revised by
[songs and sections](songs-and-sections.md#scope-in-order) and stand as written only as its fallback.

1. **Melody.** The company melody by seat, the arrangements by visit, the world tune and its dial removed. Build from
   `main`; `feature/world-melody-c` is kept as a parts bin (the chord ladder, the chair rule and its rolls, the
   role-keyed keep, the lead 3 dB over its chairs) and is not merged. A member that is not the lead has its own
   Density, Motif Length, Note Variance and Pitch Repeat dimmed while they do nothing. *Done when* the world tune is
   off `main`, and on the three preset worlds Crawford knows a company by its tune on its second visit.
2. **Chords.** Backlog
   [7](../todo/archive/backlog-archive.md#7-audio-tagged-chord-progressions-seeded-mood-chain--tag-filter)'s catalogue and seeded
   chain, without its tag filter or Mood row. C major is home. *Done when* the catalogue plays as a walk worked out
   from the seed and the measure alone, and a 20-minute listen leaves home and comes back.
3. **Mix.** Fine tuning, overall and for the themes, once the notes have stopped changing. *Done when* the three
   preset worlds pass the 20-minute listen on desktop and on one phone, with each theme visited once.
4. **Options.** An Advanced switch that hides controls; none is deleted. *Done when*, with Advanced off, a robot's
   screen shows only controls a stranger hears within a few seconds of moving.
5. **Content.** A once-over that eases the sci-fi. A list of renamed terms is written first. *Done when* a stranger
   can say what each nav item and control name does.
6. **UI.** A list written in one sitting and then closed (the shape of backlog
   [62](../todo/backlog.md#62-misc-review-items-a-bucket) and
   [63](../todo/backlog.md#63-style-fixes-a-bucket)); restyle, not rebuild. Crawford's logo. *Done when* the list is
   empty and the logo is in.
7. **Docs.** One line on the Deck that says what this is, early. Then the component (roadmap
   [51](../todo/roadmap.md#51-guide-a-read-only-branch-that-teaches-the-whole-app)). The component slips first.
8. **Launch checks.** A bounded accessibility pass (backlog [61](../todo/backlog.md#61-accessibility-review):
   keyboard, focus, contrast, reduced motion), a check on an iPhone, the preset links last (backlog
   [45](../todo/backlog.md#45-off-screen-crawfords-three-preset-links)), then roadmap
   [59](../todo/roadmap.md#59-launch).

Items 1 to 3 change what a seed plays, so they land before the preset links.

## Key assumptions to validate

- [ ] **A lead is worth harmonising.** The probe says about half are. Change the bands (see the first open question),
      run the probe again, then Crawford's ear on the three preset worlds.
- [ ] **Chairs on one rhythm read as harmony, not mud.** Build the seat rule behind a dev switch and listen before the
      world tune is deleted.
- [ ] **Crawford can write progressions that keep the slot convention** (the root at slots 0 and 5, the fifth at slot
      1, which melodies lean on). Write two first and listen. A shared pool of chords would make each later
      progression a list.
- [ ] **The words alone pass the stranger test if the docs slip.** After the content pass, watch three non-musicians
      for two minutes each.
- [ ] **iPhone Safari plays it cleanly.** Three parked items wait on an iPhone or a Mac (backlog
      [42](../todo/backlog.md#42-audio-does-a-long-pause-on-ios-safari-come-back-measure-first), roadmap 53's Safari
      look, backlog 75's Back check).
- [ ] **Hidden controls still hold.** A hidden control keeps its seeded value, so themes, saves and links are
      untouched by the Advanced switch.

## Not doing (and why)

- **The world tune and feature C.** Replaced by the company melody. Their chair rules are kept.
- **Editors of any kind:** chords, notes, time signatures, scrubbing, loops, sound export. They make a composition
  tool. This puts roadmap
  [90](../todo/roadmap.md#90-the-score-editable-chords-a-clock-with-two-rulers-hand-edited-parts), backlog
  [20](../todo/archive/backlog-archive.md#20-audio-user-authored-progressions-and-tags-editor-ui--maybe),
  [86](../todo/archive/backlog-archive.md#86-world-move-the-whole-world-to-a-measure),
  [87](../todo/archive/backlog-archive.md#87-composition-loops-recordings-from-measure-to-measure-links-at-a-measure) and the editing
  half of [65](../todo/backlog.md#65-robot-a-melody-strip-under-the-accents-slider-and-later-editing-the-notes)
  outside the line, with roadmap [32](../todo/roadmap.md#32-robot-melody-history--configuration-scrubber) (a history
  of a robot's past settings) beside them. Crawford closed all six on 2026-12-02 ("close all six"); 65's read-only strip stays open, after launch.
- **The Mood row, a tag filter, chords of varying length.** Controls and machinery the box does not need to wander.
- **Deleting controls.** Hiding is one flag and can be undone; deleting touches the store, the save and the link.
- **Groove, telemetry, the neighbourhood map, atmospherics** (backlog
  [6](../todo/backlog.md#6-audio-groove-feature),
  [18](../todo/backlog.md#18-telemetry-charts-of-notes-played-jobs-worked-fleet-activity),
  [25](../todo/backlog.md#25-neighbourhood-map-coherent-districts-and-the-visited-log),
  [10](../todo/backlog.md#10-visuals-atmospheric-animations)). After launch, as plan.md already has them.
- **A font change.** Not asked for.
- **New roadmap numbers before launch.** A new idea goes on one "after launch" list.

## Open questions

- **A fuller band for every lead, or one guaranteed tune per world?** Whether every company's lead is drawn with more
  notes, or only one company's lead a world. Crawford asked for it in plain words; answered in chat on 2026-12-02 and
  not yet decided.
- **Which four arrangements ship,** and by what odds a visit draws one. Decided by ear.
- **How many progressions,** and what "C major is home" pins: the home progression's key, or the chord every
  progression leads back to.
- **Which controls stay on screen with Advanced off.** Settled when item 4 opens, screen by screen.
- **What the meander's seed is:** the world's name, as the tempo's is, or its coordinates.
- **CLAUDE.md.** Its Melody Logic guardrail names the world tune, and its reference list describes the world tune's
  docs. Crawford rewords the guardrail; the rest follows the build.

## What comes next

The interview on item 1, the melody, opened on 2026-12-02 and paused at its third question. It led to
[songs and sections](songs-and-sections.md), whose step 1 shipped as roadmap 97 on 2026-12-03; the melody interview
resumed and closed the same day as its step 2 ([the company melody](../intent/company-melody.md), roadmap 99). [plan.md](../todo/plan.md) holds the
order, and roadmap 95's entry
points here.
