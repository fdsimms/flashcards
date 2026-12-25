---
paths:
  - "src/tools/earTraining/**"
  - "src/anki/earCards.ts"
  - "src/ui/Ear*.tsx"
  - "src/ui/earChoice.ts"
  - "src/ui/SkillEar.tsx"
  - "src/ui/useEar*.ts"
  - "tests/tools/earTraining/**"
---

# Ear training

Tinpan's ear training (the owner's songwriting app, fdsimms/songbook) as skill cards: a card is a step ("Adds 6m"), not
a sound. It asks 8 questions made up on the spot, since with a fixed clip the learner comes to know the clip. "Your
songs" stays in Tinpan, and Production ear (`src/tools/ear`) is a separate practice tool with no cards.

- **The cards carry no language tag, on purpose.** `drillOfTags` gives nothing for them, so what's written for a
  language's drills (lessons, spoken answers, words to know first, the server's automatic adding) never sees them.
  Code that must see them asks `earStepOf` (cards.ts). A new rule for every skill card has to handle both.
- **A step's `id` is in its card's tag for good.** Titles, choices and order can change; an id can't.
- **An answer is only marked.** The rating is the learner's tap, as on every skill card (`tests/tools/noGrading.test.ts`).
- **Steps are in groups that go on side by side** (`EAR_GROUPS`, questions.ts): a step waits for the one before it in its
  group, and a group's first for the last of the group it builds on, never for another branch. Inversions don't help with
  7ths, so holding one back for the other would only make the steps take longer.
- **The ladder is `earReleasable` and `earCoverable`**, merged into the session's plan by `skillRelease.ts`. A step whose
  own card isn't there is skipped over, so a mode can start at any step of its first group (`keySteps`) or past it. A step that
  a settled later one asks all of is set aside, which leaves at most six chord cards and four note cards coming back each week.
- **Questions are drawn from a shuffle, not by leaving out the last few answers.** With all but one left out, the
  order repeats once every answer has come up, as Tinpan's did before its own fix.
- **A step that adds something asks about it more** (`answerCounts`): three of the eight questions, and one for each chord
  with the same lowest note (3m for 1/3), or the bass alone would answer it. What its group added earlier is likelier than the
  rest, since the group's last step stands for all of it.
- **The steps, chords and voicings are Tinpan's** (`src/core/ear.ts` there), so change them in both. The ids aren't: a step
  that asks what an older Franki step did has that step's id.
- **Sounds are made on the phone** (synth.ts, in slices so the screen keeps moving) and written to the caches folder.
  The next question's is made while this one is answered (`ready`), so a new kind of sound is made ahead too.
- **A step's name on the stairs is a number, so its color is never the only sign**: a flat one is outlined, a wrong one
  struck through, a right one checked. The stairs stay put from question to answer; what's above them scrolls.
