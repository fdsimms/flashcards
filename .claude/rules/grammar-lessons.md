---
paths:
  - "server/reader/src/franki_reader/grammar_points.json"
  - "src/core/grammar.ts"
  - "src/tools/frames.ts"
  - "src/tools/*/frames.ts"
  - "src/tools/grammarCards.ts"
  - "src/tools/courses.ts"
  - "src/tools/courses/**"
  - "src/tools/oddPairs.ts"
  - "src/tools/nounFacts.ts"
  - "src/tools/verbFacts.ts"
  - "src/tools/englishNouns.ts"
  - "src/tools/englishVerbs.ts"
  - "src/tools/elision.ts"
  - "src/tools/skillWords.ts"
  - "tests/tools/lessonWords.test.ts"
---

# Grammar lessons

`docs/grammar.md` has the catalog's format and the reasons behind the course. These are the rules for writing or changing a
lesson, each broken once by a lesson that read fine on its own page: the Thai one on where things are taught six place words,
asked two of them, and came up before ใน had been studied. `tests/tools/lessonWords.test.ts` holds a lesson to the ones it can
check, in every language, and says which word is the problem.

- **Three close words at most in one lesson.** Words alike in meaning learned together get mixed up. More than three is a
  second lesson in a later unit, on the scene that needs them: in, on and under with the home, beside and behind with asking
  the way.
- **Every word a lesson is named for has a sentence.** A card only asks its patterns (`FramePattern.point`), so a word with none
  is explained once and never practiced. Add the pattern in the same PR as the lesson.
- **A word it only mentions is left out, or is a lesson of its own.** Up to three may be explained without a sentence. The
  exception is a table of one word's forms or irregulars.
- **A lesson is no place to meet a word for the first time.** Each word its sentences use is taught by its unit or an earlier
  one, or the test fails: a form of a word is listed there with its word (`FORMS`), and only grammar the lesson itself is for is
  let off (`SMALL_WORDS`), never a word with a meaning of its own, as ใน was. The words the lesson is about, and one every
  sentence of it needs (ไป in "ไปกับ_"), also go in the point's `words`, which holds the card until each has been reviewed once.
- **Read the sentences before opening the PR**: `npm run sim -- sentences th --unit 6` prints every one a unit asks, with the
  words known by that unit (no `--unit` for the whole course). "The bowl is under the table." is fine and "This is my sir." is
  not. Mend an odd one in the word's facts (`src/tools/nounFacts.ts`, `verbFacts.ts`) or the sentence's rule (`oddPairs.ts`).
  It prints the same thing every time, so the output from before and after a change to a rule can be compared. The word forms
  are stand-ins ("rodzina~3"), so it shows whether a sentence makes sense, not whether its endings are right.
- **The English picks one answer and doesn't contain it.** Where the language has two (either aspect, ты and вы), the English or a
  chip says which. A meaning never uses the word it asks for (peso is "currency of Mexico"), except euro, by the owner's choice.

The test has no list of lessons let off for asking too little or for a word taught too late, and gets none: write the sentence, or
move the word. `EXPLAINS_MORE` is the one list there, each with its reason.
