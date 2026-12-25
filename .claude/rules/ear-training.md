---
paths:
  - "src/tools/earTraining/**"
  - "src/anki/earCards.ts"
  - "src/ui/Ear*.tsx"
  - "src/ui/earChoice.ts"
  - "src/ui/SkillEar.tsx"
  - "src/ui/useEarSound.ts"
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
- **The ladder is `earReleasable` and `earCoverable`**, merged into the session's plan by `skillRelease.ts`. A step waits
  for the nearest one before it that has a card, so a ladder can start anywhere. A step that a settled later one asks
  all of is set aside, which leaves at most three chord cards and four note cards coming back each week.
- **Questions are drawn from a shuffle, not by leaving out the last few answers.** With all but one left out, the
  order repeats once every answer has come up, as Tinpan's did before its own fix.
- **The steps are the ones Tinpan had when they were ported** (7 for chords, 8 for notes). Tinpan has since split them
  into more, so a step's number there isn't its number here.
- **Sounds are made on the phone** (synth.ts, in slices so the screen keeps moving) and written to the caches folder.
  The next question's is made while this one is answered (`ready`), so a new kind of sound is made ahead too.
- **A step's name on the stairs is a number, so its color is never the only sign**: a flat one is outlined, a wrong one
  struck through, a right one checked. The stairs stay put from question to answer; what's above them scrolls.
