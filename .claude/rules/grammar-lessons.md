---
paths:
  - "server/reader/src/franki_reader/grammar_points.json"
  - "src/core/grammar.ts"
  - "src/tools/frames.ts"
  - "src/tools/*/frames.ts"
  - "src/tools/grammarCards.ts"
  - "src/tools/courses.ts"
  - "src/tools/courses/**"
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
  one, and one with a meaning of its own goes in the point's `words`, which holds the card until it has been reviewed once.
  **Check this by hand**: the test sees a word the course teaches too late, and can't see one it doesn't teach at all, as ใน was.
- **Read the sentences before opening the PR**, drawn from the words known by that unit: "The bowl is under the table." is fine
  and "This is my sir." is not. Mend an odd one in the word's
  facts (`src/tools/nounFacts.ts`, `verbFacts.ts`) or the sentence's rule (`oddPairs.ts`).

`NEVER_ASKED` and `TAUGHT_LATER` in the test list the lessons written before it that still break a rule. They only get shorter:
fixing one fails the test until it comes off the list.
