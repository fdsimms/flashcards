---
paths:
  - "src/tools/skills.ts"
  - "src/tools/skillRelease.ts"
  - "src/tools/tableHolds.ts"
  - "src/tools/lessonFirst.ts"
  - "src/tools/drillRound.ts"
  - "src/tools/drillOrder.ts"
  - "src/tools/spellingCards.ts"
  - "src/tools/tenseCards.ts"
  - "src/tools/caseCards.ts"
  - "src/tools/conjugationTables.ts"
  - "src/tools/verb*.ts"
  - "src/tools/*/verbGroups.ts"
  - "src/tools/groupMiss.ts"
  - "src/tools/formSets.ts"
  - "src/ui/Forms*.tsx"
  - "src/tools/adjectiveDrills.ts"
  - "src/tools/german/declension.ts"
  - "src/tools/aspectExamples.ts"
  - "src/tools/contrasts.ts"
  - "src/tools/frameLesson.ts"
  - "src/tools/grammarCards.ts"
  - "src/tools/takesCards.ts"
  - "src/tools/hearingCards.ts"
  - "src/tools/pictureCard/**"
  - "src/tools/unitTalk.ts"
  - "src/core/skillTag.ts"
  - "src/core/drillLimit.ts"
  - "src/core/deckTree.ts"
  - "src/core/queue.ts"
  - "src/anki/skillCards.ts"
  - "src/anki/skillSettings.ts"
  - "src/ui/Skill*.tsx"
  - "src/ui/useSkillPicture.ts"
  - "src/ui/DrillScore.tsx"
  - "src/ui/Conjugation*.tsx"
  - "src/ui/VerbLesson.tsx"
  - "src/ui/useConjugationGate.ts"
  - "src/ui/Review.tsx"
  - "server/mcp/franki_mcp/skills.py"
---

# Skill cards

Moved out of `scheduling.md` and `CLAUDE.md`, so it loads with the drills' own code (`CLAUDE.md`, "Rules that load by path").

**A drill is many answers in one card, and Review was built for one.** A new kind of skill card settles each of these before it
ships:

- whether it can be answered without sound (`isHeardDrill`, `src/core/skillTag.ts`);
- what it shows when left unrated and reopened (`src/tools/drillRound.ts`: `resumeOf`, and `isDrillQuestion`, which drops a kind of
  question it doesn't know);
- that each step is timed on its own (`AnswerClock`, `src/core/session.ts`: a lap for each change of the drill's `steps`);
- that a hold covers cards already started (`heldForLessons`, `src/tools/tableHolds.ts`);
- and that nothing on the question side names the answer (`grammarCue`, `src/core/grammar.ts`, is what a grammar point's pill says
  until the answer is shown).

**Skill cards (`src/tools/skills.ts`) are the one way practice reaches the collection**: Add skill cards (Deck options) writes Basic
notes through `saveNote` after a preview the learner approves (`src/anki/skillCards.ts`), or the MCP's hourly job writes them for a
deck whose automatic switch the learner turned on (`skillSettings.ts`), and a drill card in Review is rated by the learner's tap, its
suggested rating only outlined.

**A skill card lies on an indigo table** (`ReviewTable`, `tableKind`; the owner's choice from a mock, 28 December 2026,
over an indigo card, a "Practice" band or squared paper). A new card's table is blue and one whose answer won't count
is gray. The card keeps its own color, which in a mixed deck says its language, so nothing new marks a kind of task by
coloring the card.

**Skill cards' reviews sit outside the limits; their new cards share the new limit** (`isSkillNote`, `src/core/skillTag.ts`):
a note tagged `skill` uses no review room, is offered whatever review room is left, adds no review to today's
studied counts (`studiedToday`, `answerCounts`), isn't counted by a progress gate (`inProgressCount`) and isn't
in a deck's `unstudied` count (nor is a card on hold: "Add new words" is offered by that count, and it has to hold only cards that can come up). A *new* skill card takes new room like a word and its first answer counts as
introduced, down the whole path, so a skills subdeck can't offer a language deck more new cards than that
deck's limit. Every
one of those reads `TreeQueueInput.skillCards` (`skillCardIds`), which is required so a new caller has to decide.

**A card with nothing left to ask never comes up blank** (the owner's choice, 28 December 2026, over keeping the learning
steps and asking a new round every time). A round's questions had right aren't asked again that day, so once all of them
have, Good leaves the learning or relearning steps (`drillCleared`, `AnswerContext.goodGraduates`), and a card that comes
back anyway (Again, Hard) draws a new round.

**A drill card's longest interval is a week** (`answerParams`, `DRILL_MAX_INTERVAL_DAYS` in `src/core/skillTag.ts`),
whatever its preset says: a drill asks a few questions drawn from many, and the words it draws from grow (a month
learned after the dates card went months out waited that long). It's applied through the card's params,
not a preset of the Skills subdeck, which also holds words. It is `GURU_INTERVAL_DAYS` and no shorter, or a
step would never settle and the next never open. Review brings a card due past its cap within it when it
loads (`drillDueTooFar`; Anki has no cap). A step a later one of its ladder asks everything of
(`coversEarlier`) is set aside once that one settles (`coverable`, tagged `skill::covered`); after `STOP_SUGGESTED_AFTER`
clean weeks (`cleanWeeks`) Review and Skill cards offer Stop practicing (`skill::stopped`). A step set aside stays
suspended, in the app and the MCP alike (`setAsideOf`, `setAsideTags`).
**A drill that is one thing to know has no cap** (`drillMaxDays`, `src/tools/skills.ts`): a grammar point that takes its words as written
(docs/grammar.md step 8) and a frame of one sentence, which FSRS spaces like a word. A point that changes the word (`forms`) has a month. None is offered Stop practicing. **A missed sentence starts the next round** (`missedSentences`). **A frame that takes
its word as written asks one sentence** (`drillQuestions`) and is answered like any card, with no marks and no rating outlined; one that asks for a form of the word asks three. Points start in the catalog's order, as many at once as the deck
starts drills a day, one just corrected in a conversation first, each once the points it `needs` have settled (`neededPoints`; docs/grammar.md step 8), frames in course order, one asking a case or tense after its lesson (`releasable`), with words 4 days out (`fitsSentences`). A frame a point asks has no card of its own (`coverable` sets an old one aside,
`uncoverable` gives it back when the point stops asking it). A point's card asks only the point itself: a pattern with a word of its own is a frame.
**A frame's card opens with its lesson while it is new** (`frameLessonHead`, `frameLessonExamples`, `src/tools/frameLesson.ts`; `Drill.lesson`), as a grammar card does: its pattern, `lesson` text and examples from the deck's words, ended by Got it, which starts the card. It reopens from Review's menu, or from the card's pill once the answer is shown, and never rates.
**A deck starts `drillsPerDay` new drill cards a day** (Deck options; else 1, or 2 in a deck past `BIG_DECK`; `heldDrillCards`), by `noteRank` (`src/tools/drillOrder.ts`): the course's order, not when each was added.

**A Picture card makes a picture of the learner's own words and asks five things about it** (`src/tools/pictureCard/`, group `picture`,
one card for a language with `SCENE_LANGUAGES`; the owner's choice from a mock, 1 January 2027: silly pictures, an elephant on a
refrigerator, over likely ones). The pictures are put together from the cards' drawings (`cast.ts`; `npm run catalog:cast` after one changes), and the
sentences are written by rule on the phone (`sentences.ts`), so it needs no server and never says something wrong.
- **The word is recalled before it's seen.** What's in the ring is named, or where it is said, and marked by the learner. Finding a
  word in the picture is only for one they recognize and can't say yet (no meaning → word card going). `dealPicture` orders the
  questions so none gives away a later one's answer, and a wrong tap names what was tapped in English when its word is still to be asked (`later`).
- **Only words known well enough for a sentence** (`fitsSentences`) are in one, the words for where things are included. It waits for
  `pictureMissing`'s words, and is put back to waiting only once it's a word short of that (`KEEPS`).
- **A wrong first try is a miss, even when it's put right.** `picked` is 0, 1 or -1 (shown) for what's tapped or put in.
- **Something new to put in a picture** has to be told apart at a thumbnail's size from everything else there (`ALIKE`, `Hold.not`, `lip`):
  a hat in the basket looked like a loaf of bread. Draw every one in every place, in light and dark, and look.

**Spelling cards type a whole word** (`src/tools/spellingCards.ts`, Thai; `skill::spell::<note id>`, not a drill step; the
owner's choice from a mock, 28 December 2026, over typing only the hard letters: they want to get faster on the keyboard).
A card per settled word, shortest first, `SPELL_CARDS_A_DAY` new ones, added by `useVerbCards` while the deck's skill cards
are automatic, in `<deck>::Spelling`, with their own FSRS memory: a miss never moves the word's card. A new one is copied
with the word on screen, which never counts as had right (`SkillDrill`'s `spell.copy`); later ones are asked from meaning
and sound, with Next letter. Wrong, or Next letter used, outlines Again; right outlines Good. No weekly cap. Their new cards
are gathered ahead of the drill cards (`spellingFirst`), which would otherwise keep them waiting.

**Tense and verb cards are typed, and their answers are forms practice** (`src/tools/tenseCards.ts`, `verbCards.ts`). A
tense card (one per tense, a ladder by `after`) asks `TENSE_QUESTIONS` forms of the learner's settled verbs, missed forms
first and always one regular one, and waits for `TENSE_MIN_VERBS` verbs with the tense filled in (`tenseMissing`); it keeps
the weekly cap. A verb card (`skill::verb::<note id>`, not a drill step) asks its verb's irregular forms (marked
`<span class="irregular">` in Forms by the MCP) in the tenses its language's tense cards have reached, has no cap, and is
added and released by `useVerbCards` (`planVerbCards`): only in a deck with automatic skill cards and Tenses on, at most
`VERB_CARDS_A_DAY` waiting or started a day, and set aside as `skill::learned` once done (`verbLearned`). Each typed answer
is written as a `PracticeRecord`; the outlined rating is `tenseRating` (an accent slip is Hard), and only the tap rates.
**Verbs are taught a group at a time, and no card asks one whose group hasn't been practiced** (docs/grammar.md, "Verb groups"; the
owner's choice, 26 December 2026): -ar, then -er, then -ir, then the stem changes. Anything new that asks for a verb's form gets its
verbs through `taughtVerbs` or its words through `taughtFillers` (`src/tools/verbTeaching.ts`; Review's drills through `cardLesson`), or
it asks for a pattern nobody taught. **Nouns' case endings, articles and adjective endings are too** (docs/grammar.md, "Noun and
adjective groups"): a case's singular, then its plural, its adjectives after its nouns, German a case at a time, and Norwegian and Japanese adjectives a kind at a time. One new verb lesson and one
noun or adjective lesson a day (`heldForTables`). A case, tense or adjective card that waited for a lesson takes the
lesson's mixed round as its questions for the day (`lessonReview.ts`; docs/grammar.md, "Verb groups").
Practice forms has the groups to pick from (`formSets`), and one not taught yet opens its lesson. A new rule in a language's `verbGroups.ts`, `nounGroups.ts` or `adjectiveGroups.ts` adds its line to `tests/fixtures/verb-group-models.txt`.
**Case cards and noun cards are the same for Polish, Russian and Greek nouns** (`src/tools/caseCards.ts`): a case card
(group `declension`, one per case of `CASE_LADDERS`) is a tense card whose `tense` is a case, asking nouns' `case · singular`
and `case · plural` lines; the nominative singular is the word itself and never asked, so the nominative's card asks the
plural. A noun card (`skill::noun::<note id>`, `WORD_CARDS.noun`) is a verb card for a noun, switched by Cases, added only
after a miss on an irregular form (never up front), with its own `VERB_CARDS_A_DAY` allowance. German has no case cards.
German's are its **articles and endings** instead (`src/tools/german/declension.ts`, group `articles`): five rungs (der, ein/kein/mein,
an adjective after der, after ein, with none), each asking a preposition from Which case and a phrase of the learner's own nouns
(their Forms lines give the noun's own case form) and `cat::quality` adjectives, typed in the preposition's case; endings are
worked out by rule (`adjectiveStem` holds the exceptions). A wrong answer says which case the preposition takes and which case
was typed. It writes no practice records.
**The same group asks adjectives in the other languages** (`src/tools/adjectiveDrills.ts`, `ADJECTIVE_RUNGS`): Polish, Russian
and Greek a phrase of a `cat::quality` adjective and a noun after a preposition, typed in its case (singular, then plural; the
adjective's line is picked by the noun's gender, animacy and Polish's virile plural), Norwegian the indefinite (et stort hus, mange
store biler) and the definite with double definiteness (den store bilen), and Japanese an adjective's negative, polite and
linking forms. The forms come from the adjective's Forms lines (`forms.py`); an adjective is never a tense, case or word
card's word (`TenseVerb.adjective`).
**Which word fits waits for its set's words, or for `needs`** (`ContrastSet.needs`, `waitsFor`): a set of particles or endings
(は and が, por and para, one action or ongoing) waits for none, or for its `lesson`, and a choice that is an English name is a `label`. **Aspect in
the learner's own examples** (`src/tools/aspectExamples.ts`, `ASPECT_OWN_STEPS`, Russian and Polish) is a Which word fits card
whose sentences are the Context lines of their verbs with an AspectPartner, labeled imperfective or perfective, the bold verb
taken out; each question carries its own pair (`ContrastQuestion.set`), and the card waits for `ASPECT_MIN_SENTENCES` of them; Practice's In a sentence offers the same sentences under one chip (`inScope`).
**A Which word fits card has its meanings sorted** (`src/tools/contrastSort.ts`, `sortDue`; `useSkillSort.ts`, `SortBoard.tsx`; the
owner's choices from a mock, 28 December 2026: one meaning at a time, over all of them on a board at once, and a step of the card there
already, over a card type of its own): six short English meanings, each dragged onto the word it goes with, or the word tapped. A
new card opens with its words' rules (`SkillContrastLesson.tsx`), then the sort, then its sentences; a review has the sort after its
last sentence only when one was missed. It leaves no marks and never moves the outlined rating. A finished one is kept
(`CardRound.sorted`) so the card doesn't deal it again before it's rated. A card like this always has Next and its results, one sentence
or three (never `single`), or a lone miss would end the card before the sort. A new set needs its meanings in
`<language>/contrastSorts.ts` (`tests/tools/contrastSort.test.ts` fails without them); the learner's own aspect examples have none.
Practice's Sort meanings (`SortMode.tsx`) is the same board whenever it's wanted.
