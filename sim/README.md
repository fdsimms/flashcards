# The learner simulation

A made-up person learns Polish with Franki for an hour a day, through the app's own code, so a change to what the app
teaches when can be tried over six months in a few minutes. It is for finding pacing problems (what comes when, what
never comes) and for comparing two ways of using the app. It is not a prediction of how well anyone will do.

```bash
npm run sim                                  # the arms: ways of using Franki for the same hour
npm run sim -- review-10 --days 90           # one arm; its result goes to node_modules/.cache/sim/
npm run sim -- report                        # a table of every result there
npm run sim -- course                        # whether each course unit's words are enough to start its grammar
npm run sim -- sentences th --unit 6         # every sentence a unit asks, or a whole course without --unit
```

Options: `--days` (180), `--seed` (1), `--minutes` a day (60), `--tune-every` (3, see "What isn't like the app"),
`--drills` (New drill cards a day; the app's own number for the deck when not given),
`--memory` (lower forgets more), `--twins` and `--practice` (scale the two assumptions a result could rest on).
An arm at 15 new cards a day takes under a minute for six months. One with a daily goal takes about ten. `npm test` runs
only a few days.

## What is real and what is made up

**Real:** the queue and its limits, FSRS, the holds on lookalikes and unreleased reverse cards, what comes first
(`boostFor`), the skill cards and when they are released, the course and its suggestions, the prompt to add words, the
daily goal and Today's plan. `franki.ts` calls the functions the screens call, and does itself only what the screens do
between them. If the app changes, a run changes.

**Made up:** the learner (`learner.ts`, `study.ts`) and the test they take (`exam.ts`).

| File | Holds |
|---|---|
| `franki.ts` | One language deck and its review sessions, on the app's code |
| `learner.ts` | Who is learning (`LearnerProfile`), and how they remember and forget |
| `study.ts` | How they answer a card and how long it takes, and what the plan's other activities practice |
| `words.ts` (Polish), `frenchWords.ts`, `germanWords.ts`, `greekWords.ts`, `japaneseWords.ts`, `norwegianWords.ts`, `russianWords.ts`, `spanishWords.ts`, `thaiWords.ts`, `wordList.ts` | What a filled-in note says of each course word, and the words after the course |
| `exam.ts` | The test outside Franki |
| `arms.ts`, `run.ts`, `report.ts` | The ways of studying, the day loop, and the results |
| `course.ts` | The course check, which needs no learner |
| `sentences.ts` | Every sentence a course asks, to read before a change to it goes in, which needs no learner either |

To run it for somebody else, write another `LearnerProfile`.

## The learner's rules

The learner never uses FSRS's own formula: one who forgot the way FSRS predicts would make its schedule look right
whatever it did. Where a paper could only be read in its abstract or a summary, the rule takes its direction from it and
its size is ours, marked **assumed**.

| Rule | From | Size |
|---|---|---|
| Each study leaves a trace that fades as a power of time, and fades faster when the thing was still fresh, so spaced practice beats cramming | [Pavlik & Anderson 2005](https://kilthub.cmu.edu/articles/journal_contribution/Practice_and_Forgetting_Effects_on_Vocabulary_Memory_An_Activation-Based_Model_of_the_Spacing_Effect/6617648) (Japanese and English vocabulary) | Fitted, see below |
| Words of one kind learned in the same week get in each other's way (colors, family, numbers), and the words of one scene don't | Tinkham 1997 (Second Language Research 13(2)) and Waring 1997. [Nakata & Suzuki 2019](https://www.cambridge.org/core/product/F58BA8D70385603B9C42E408BFCB8A10) and Ishii 2015 found little or no lasting difference, only more mix-ups | Assumed. `--twins 0` turns it off |
| A word that looks like English can be guessed, and is kept better | [de Groot & Keijzer 2000](https://zendy.io/title/10.1111/0023-8333.00110) | Assumed |
| Saying a word is harder than recognizing it, and fades a little slower once learned | de Groot & Keijzer 2000. [Schneider, Healy & Bourne 2002](https://experts.colorado.edu/display/pubid_52638) | Assumed |
| Studying one direction helps the other in part | [Griffin & Harley 1996](https://link.springer.com/article/10.3758/BF03211316), Webb 2009 | Assumed |
| A sentence pattern or an ending gets surer with practice along a flattening curve, and saying it and understanding it are separate skills | [DeKeyser 1997](https://www.cambridge.org/core/journals/studies-in-second-language-acquisition/article/beyond-explicit-rule-learning/B71581638BF89873F61F03EA1E747E5A) | Assumed |
| Meeting a word in passing (a text, an example sentence) teaches far less than recalling it | [Webb, Uchihara & Yanagisawa 2023](https://link.springer.com/article/10.1007/s10648-023-09809-2), Karpicke & Roediger 2008 | A quarter of a card's answer. `--practice` scales it |

**Fitting.** The papers' own numbers couldn't be checked, so the model's were chosen for an average learner to remember
about what FSRS's default weights expect, since those summarize many people's reviews. On FSRS's default schedule the
average learner remembers 87% at gaps of 1 to 3 days, 93% at up to three weeks, 93% at up to two months and 91% after
that. The beginner is set lower: 76%, 89%, 89% and 87%. `tests/sim/learner.test.ts` holds this. One known weakness: over
years it forgets too little. [Bahrick and others 1993](https://digitalcommons.fiu.edu/psychology_fac/50) are reported
to have found about 60% kept five years after 13 sessions 56 days apart, where this model keeps over 90%. It agrees with
them that 13 sessions 56 days apart do about as well as 26 sessions 14 days apart. So read nothing into it past a year.

**How long things take.** An experienced learner's times, slowed by 1.3 for a beginner: 5 seconds to recognize a word,
6.2 to say one, 5.4 to hear one, 3 more the first time, 5.7 for each question of a drill, and 55 for a grammar lesson.

**Rating.** Good when right and Again when wrong. On a drill card, the rating the app suggests.

**The hour is strict.** Study stops at the minute, and what's left waits for tomorrow.

## The exam

For each unit of the course, sentences nobody was shown: one of the unit's patterns, two of its words and one earlier
word. The score is the chance of getting the whole sentence, averaged over all 24 units, so an unreached unit counts as
zero. Compare it between arms. On its own it says little.

## What isn't like the app

- The deck has Anki's default options: 200 reviews a day (new cards included), steps of 1 and 10 minutes and 90%
  retention, with 15 new cards a day from Start from zero and 20 on its Skills subdeck. The learner raises a limit whenever
  the daily goal offers to, except the 200 in `review-60-keeps`.
- The daily goal is tuned every third day, not daily. Over 24 days both gave much the same run (443 and 456 words
  started, 19 and 18 grammar points), and it takes half the time. `--tune-every 1` is the app.
- The words' tags in `words.ts` were written for this, not read from real notes, and their forms are placeholders.
  Words past the course get the facts of a random course word.
- The learner takes every offer to add words or skill cards at the end of a session, and adds words nowhere else, except
  in the arms that say so. Every note is well made and complete.
- Nothing is heard, spoken or shown, so sound, pronunciation and the screens are not tested.
- Practice from the plan is counted by its minutes, not by what the tool would really ask.
