# Grammar points

One catalog of grammar points that every part of Franki refers to by id, so grammar can show up
wherever it helps: Read & Listen's texts, Forms practice, Explain, a page for each point. Decided on
12 November 2026 at the owner's request, after weighing an Anki note type for it (below, "A card per
point, not a note per point").

## The catalog

`server/reader/src/franki_reader/grammar_points.json`. Read & Listen's server reads it at startup
(`grammar.py`) and the app bundles it (`src/core/grammar.ts`), so the phone can name a point with
Read & Listen off. It sits in the reader's package so the server's image carries it with no step of
its own; the app imports it from there.

Each point has:

- **`id`**: `<language>.<name>`, like `es.preterite`. **Ids are permanent**: the owner's choices
  are stored by id and every text records the ids it was written with (`texts.grammar`), so a
  renamed id orphans both. Change the name instead. A removed point's id is skipped where texts
  still name it (`grammar.marks`).
- **`language`**: Read & Listen's language code. `tests/core/grammar.test.ts` fails the build if
  the app's list and the reader's `Language` drift apart, and the server refuses a language it
  doesn't have.
- **`name`**, **`note`** and **`example`**: as the Grammar screen and the reader show them. `note` is
  what the point does in a few words ("Comparing two things") and holds no example; `example` is
  its examples, shown apart under an "Example" label so one isn't read as the point itself (the test
  checks the note has no colon). User-facing copy, so American English and no em dashes (the test
  checks the dashes).
- **`forms`** (optional): the Forms field's groups this point is, as Forms practice reads them
  (`present subjunctive` in `present subjunctive · yo: espere`). Matched ignoring case and spacing
  (`grammarPointForForms`). A group links to one point at most in a language. Groups the MCP's
  Forms fill writes are checked against it (`server/mcp/tests/test_forms.py`); a hand-written group
  in another language just needs the same spelling.
- **`cue`** (optional): what the point's card calls it until the answer is shown, so the learner knows which of several
  ways to say the sentence is wanted without being given it. Most points need none: `grammarCue` (`src/core/grammar.ts`)
  takes the English in parentheses from a `word_named` point ("กำลัง (in the middle of)") and drops the parentheses from
  any other. Write one where that leaves nothing, a word of the language, or an example that isn't the sentence asked
  ("it's cold" over "It's sunny today"). `tests/core/grammarCue.test.ts` checks every point with a card.
- **`needs`** (optional): the points it is built on, by id. A point needs another when its sentences
  use a form that the other's lesson teaches, or one made from it: Greek's θα γράψω has the stem of
  έγραψα, and Spanish's hablaría is the future's stem with the imperfect's endings.
  Its card doesn't start until each of theirs has settled (step 8). Only a clear case is listed, since a
  prerequisite can take a month to settle: a point that only mentions another, or teaches the form itself,
  doesn't need it. Each is an earlier `level` in the same language, and earlier in the course (the test checks).
- **`words`** (optional): the words of the deck its sentences are said with besides the one in the gap, as a
  note's Entry has them (`อยู่ใน_` needs ใน). Its card doesn't start until each has been answered once (step 8), and
  its course teaches each by the point's unit (`tests/tools/courses.test.ts`). List only words with a meaning of their
  own that have a note, not the ones the point itself is about (อยู่), and only ones a plain pattern asks. Keep it to
  about three: words close in meaning taught together get mixed up, so a longer set is two points, as `th.location`
  (in, on, under) and `th.beside` (beside, in front of, behind) are.
- **`explanation`**: the point's page text: when to use it, how it's formed and what it's confused
  with, with examples and their English. Paragraphs are split by a blank line, and `**...**` marks
  words in the language (`explanationParagraphs`). User-facing, so the same copy rules; the test
  checks every point has one, with marked words, closed `**` and no em dashes. Written for the
  owner to check. A point whose forms are a table (a verb's endings by person) writes it as `|` lines with a `## ` heading over it, as `fr.imperfect` does; `explanationBlocks` (`src/core/grammar.ts`) reads them.
  **Write it like a textbook lesson, not a summary** (the owner's choice from a mock, 29 December 2026, over comparing
  sentences before any explanation, and over one dense paragraph): say what it is in everyday words, show example
  sentences on lines of their own (`> Piję kaw**ę**. = I'm drinking coffee.`, the `**` marking the part that changes),
  and give each further use its own line and example. A noun case's card shows the first paragraph, the examples under
  it, its group's rule and the `## Also used after` section. So the first paragraph says what a form is for,
  never how it's made: the rule under it says that. Every point is written this way, and Your topics and the points Claude
  writes are asked for the same (`EXPLANATION`, `grammar_topics.py`). So are the sentence patterns' lessons (`FramePattern.lesson`),
  which are shorter and need no headings.
- **`related`**: points worth comparing it with, by id, in the same language (the test checks).
- **`level`**: the point's place in its language's order of difficulty, 1 the easiest and each
  number used once per language (the server refuses to start without one, and a test checks the
  numbers). The Grammar dial (architecture.md, Grammar) suggests the lowest-level point not yet
  practiced or known. The order is the owner's to correct.
- **`jlpt`** (optional): Japanese's JLPT level, 5 for N5 (the easiest) up to 1 for N1; the server
  refuses a number outside 1 to 5, and a test checks every Japanese point has one and no other
  language does. The levels are the owner's to correct. The Grammar screen shows each as a badge,
  and its "I know grammar through" control sets points by it (`level_choices`, `PUT
  /api/grammar/level`): at that level or easier becomes Know it unless practiced, harder becomes
  Don't know it, practiced or not. Nothing about the level is stored: each point keeps its own choice,
  and the control shows whichever level the choices match (`knownThroughLevel`), none once a point
  is changed by hand.
- **`known`** (optional): the point reads as Know it until the owner chooses otherwise
  (`store.load_grammar`). For grammar in nearly every line, which the cap on points not set would
  otherwise keep out of texts: Japanese's ます and past.

Each point's **finder** stays code, in `grammar.py`, `grammar_europe.py` and `grammar_japanese.py`,
keyed by id. The server
won't start if a point has no finder or a finder has no point (`_load`), so a point can't be offered
for texts and then never found. A point Claude writes once a language's catalog is nearly
used up is the exception: its finder is data (`grammar.FinderSpec`, marker words and the neighbors
that rule a match out), checked against its own examples before it is kept
(docs/read-and-listen/architecture.md, Grammar, Points Claude writes).

**The owner's choices** (Practice, Don't know it, Know it, not set) are stored on the server, as
before (docs/read-and-listen/architecture.md, Grammar). The catalog is what a point is; the server
holds what the owner has decided about it. One change is made without asking: a practiced point
that has been learned moves to Know it and the next takes its place, shown on the shelf with Undo
(docs/read-and-listen/architecture.md, Grammar, Rotation).

## A card per point, not a note per point

A note type for grammar was considered and set aside: a point is mostly its finder, which a note
can't hold, so a point added in Anki would be offered and then do nothing; a fixed card tests
remembering the rule rather than using it; and Read & Listen never grades FSRS from exposure. The
collection had no grammar notes to bring over.

That still holds for a card with fixed text. Since 1 December 2026 a point does have a card (step 8
below, the owner's choice from a mock), but it is a skill card: a Basic note that only says which
point it is, whose face in Review is a few new sentences to say each time. So the card schedules the
point with FSRS, and what it asks is using the point, never recalling a rule.

## Verb groups

A language's verbs are taught as a textbook does, one way of making a tense at a time: Spanish's -ar
verbs, then -er, then -ir, then the ones that change their stem (pienso). The owner asked for it on 26
December 2026, after the Polish present asked for "interesujemy" with nothing ever having taught
-ować verbs: "we should teach separate conjugation paradigms separately should we not?"

**A group is a rule, and a verb is in the first group whose rule gives every form its note has**
(`src/tools/verbGroups.ts`; each language's rules are `src/tools/<language>/verbGroups.ts`, in the order
they're taught). So nothing is tagged by hand, and a verb the rules don't cover (tener, iść) can't be taken
for one of a group. A new rule's forms go in `tests/fixtures/verb-group-models.txt`, read through by
somebody who knows the language, since the test only checks the rule against that file.

**No card asks a verb whose group hasn't been practiced** (`src/tools/verbTeaching.ts`, `verbLessons.ts`),
whether it's a tense card, a grammar point, a frame or a verb card, and cards already in
Review are included. A card with nothing left to ask waits, and opens with its group's lesson: the rule, then
the new verb whole beside one of each group known already, its column tinted (the owner's choice from a mock,
26 December 2026, over a table of endings alone). A card that can ask something goes on, and teaches the next
group first when it comes up. A tense's first group opens with what the tense is for.

**The practice** (`src/tools/conjugationTables.ts`, `ConjugationPractice.tsx`; the owner chose it from a mock,
23 December 2026, after being asked to conjugate in sentences with hardly any practice making the forms) fills
in one of the deck's studied verbs, then asks six forms mixed: half of the new group, half of the groups
known. An answer made the way another group makes it says so ("You used the -ir ending. barrer is an -er
verb: -emos, not -imos.", `src/tools/groupMiss.ts`), there and on the cards. It is never a rating.

**A case, tense or adjective card that waited for its lesson is reviewed by that mixed round** (`src/tools/lessonReview.ts`):
Finish goes back to the card, which shows the first answer to each prompt and waits only for the rating (the owner's choice
from a mock, 29 December 2026: the fill-in table stays, and the rating is on the card, not inside the lesson; before it the
card asked three more forms straight after). A grammar point's or a frame's card asks sentences, so still asks them, and a
verb's or noun's own card still asks its verb.

**A verb of no group is met on its own** (`src/tools/verbOnItsOwn.ts`): once the tense's groups are done, a card
brings in one new one at a time, and shows its table, the forms the usual endings don't give in gold, before the
first question about it. A verb whose forms were typed before counts as met.

**One new group of verbs and one of nouns or adjectives a day, whatever the language** (`heldForTables`,
`src/tools/tableHolds.ts`; the owner's choice, 26 December 2026, over one lesson a day of any kind, after "WAY too much
verb conjugation in one review session", when two tables of 22 forms each came up together). Every other card
with nothing to ask stays out of reviews until a later day, and Not now puts today's off. A tense practiced
before it had groups counts as its first one.

**Practice forms is by group too** (`src/tools/formSets.ts`, `FormsPractice.tsx`; the owner chose chips from a mock,
26 December 2026, over a row for each group with its verbs and a count). Each kind of form picked has the groups the deck
has verbs of, so a learner can practice only -ir verbs, and other words by part of speech. Every group already taught is
on until it's tapped off. **A group whose lesson is to come opens the lesson and its practice instead** (the owner's
choice, over asking its forms with no lesson), and is on afterward, here and on the cards. That lesson was asked for, so it
isn't one of the day's new groups. Verbs of no group are "Other verbs": they need no lesson, and a round brings in one new
one, its table before the first question.

A tense whose verbs are all made one way (Spanish's future) is one group, and one with nothing to learn verb by
verb has none.

## Noun and adjective groups

Case endings are taught the same way (26 December 2026): Polish, Russian and Greek nouns a kind at a time in each case, then the
adjectives that go with them, and German's articles and adjective endings a case at a time. Everything under "Verb groups" holds
for them too, with these differences.

**A noun's lesson is one case in one number, and the singular comes first** (the owner's choice from a mock, over a case's singular
and plural at once): every kind of noun in the genitive singular, then the genitive plural in lessons of its own. The case's card
asks only the singular until then. Its key is the Forms line itself, `genitive · singular` (`src/tools/lessonKeys.ts`). The rules
are `src/tools/<language>/nounGroups.ts`, and the kinds follow the ending taught, not a textbook's declension numbers: "people and
animals" is a kind of its own in the accusative because its ending is. A noun whose stem changes in a way that has a rule (pies,
psa) is a later group; one that has none (rok, lata) is met on its own.

**The table sets one noun of each kind known beside the new one, with a row for each case known** (`src/tools/lessonTable.ts`; the
owner's choice from the mock, over the new case alone with more examples). A language's first case has only one row to show, so its
lessons are a list of nouns.

**Articles and adjectives are a case at a time** (`src/tools/phraseGroups.ts`): a row for each gender, a column for each case known.
They're practiced as phrases of the deck's own words (`src/tools/phraseLessons.ts`), typed whole, since the noun can change too
(den Kindern). In Polish, Russian and Greek a case's adjectives wait for its nouns, so a phrase never asks a noun's form that
hasn't been taught.

**Norwegian and Japanese adjectives are a kind at a time**, since they have no case endings but don't all change the same way
(`src/tools/norwegian/adjectiveGroups.ts`, `src/tools/japanese/adjectiveGroups.ts`; the rows of their tables and the Forms lines each
is read from are `src/tools/adjectiveRows.ts`). Norwegian: most adjectives, those with no -t (viktig), those in -en, -el and -er
(åpen), those that end in a vowel (ny), and then "the big car" for all of them at once (`definitePhrases.ts`). Its table has the
adjective on its own under "en bil, et hus, to biler" (the owner's choice from a mock, 26 December 2026, over whole phrases).
Japanese: い adjectives, then な adjectives, on each of its three cards in turn (the owner's choice, 26 December 2026, over all of the
い forms first). Which kind an adjective is of is read off its own forms, never its spelling: きれい ends in い and is a な adjective,
and fersk takes a -t that norsk doesn't. Liten, bra and いい are of no kind and are met on their own. A lesson's key is the card's
rung (`adjectives negative`), as a German article's is.

## A course for each language

Since 5 December 2026 a language can have a course: units in order, each a scene with about twenty
words, its grammar points and its sentence frames (`src/tools/courses.ts`, Polish's in
`src/tools/courses/polish.ts`, and one file each for Thai, Russian, Spanish, French, German, Greek, Norwegian and Japanese, each 24
units through A2, every unit with its `goal`, which the course card and Your level show). All were planned goal first: a unit's points are the
grammar its goal needs, and its words were picked by how often the language uses them, then by the
scene (Polish redone that way on 5 December 2026, with 17 points added for it). Each unit also has, by its end, the
fitting words every grammar and sentence card it teaches waits for (`tests/sim/course.test.ts`). In Polish 16 words moved for
that on 23 December 2026, everyday verbs and things to Unit 1 and linking words to Unit 2. In Thai 12 cards moved to later
units for it on 24 December 2026, with no word added or moved: ครับ and ค่ะ, ไหม, ของ and อยาก are taught by Units 3 to 5, and the sentences about feelings in Units 18 and 19. ใน (Unit 5), and หน้า and หลัง (Unit 7), are there for the two lessons on where things are. ที่ไหน moved to Unit 6 for the lesson on question words, and ยังไง and ทำไม came in as words when that lesson was cut from seven to three. Signs and everyday replies (entrance, push, closed, "same to you",
"no problem") came in on 23 December 2026, 20 in Polish and 8 in Thai: the simulated learner had met none of them by day 90. **"I don't understand" and "say that again" are in
Unit 1** as whole phrases (23 December 2026), since a conversation needs them from the first day; the words in them are taught in Unit 22. It is data written once and checked by the owner,
never made up on the fly, and it decides only what comes next:

- **Progress is read from the cards and their review log each time, never stored.** A word counts once
  a card of it has settled, and still counts when that card is forgotten later (`hasSettled`), so a
  finished unit stays finished; a unit is done at 90% of its words settled and every grammar, frame,
  Listening and Replying card it has settled. One with no card in the deck, or whose card the learner stopped, doesn't hold a unit back.
- **The course moves on once everything in a unit has been met**, not once it is learned (`unitMet`; 23 December 2026,
  the owner): 90% of its words answered at least once, and every grammar and frame card it has. The bar measures the
  same thing, so it is full as the unit changes. Until then Today showed Unit 1 for about six weeks, while the words
  of Units 2 to 6 were already coming; the simulated learner now moves on after two (`sim/`). A unit that gains words or
  a card once the learner is past it stays behind them (`behind`: most of its words started, and a later unit met).
- **The current unit's words come before other new cards** (`courseWordsIn`, a group of their own in
  `boostFor`), after the shares kept for waiting grammar and sentence cards (`DRILLS_FIRST_PERCENT`)
  and for the skills' own words (`SKILL_WORDS_PERCENT`), within the day's limits. Words a waiting card
  could use come with them (`slotWordsWanted`). A word that can't come up (`CourseWord.waiting`) holds
  nothing back, and the next unit's start once every word of this one is
  started, not settled, so words keep coming while the grammar catches up (soft gating).
- **A unit's words the deck lacks are offered first in Suggested words**, under a heading for each unit ("Unit 2:
  Family"): one heading over them all made a later unit's words look like the one under way's (25 December 2026). Opened from a
  unit's page, that unit comes first and only its words start ticked.
- **Grammar cards are released in course order** (`pointFrames` sorts by `coursePosition`, then the
  catalog's level; the MCP writes their notes in that order from `frames_catalog.json`'s `course`), **and so are
  sentence frames** (`releasable`, by `courseFramePosition`), two unstarted at a time, so a later unit's don't take the
  place of this one's. A point also waits for an earlier unit's whose words are in the deck and still being learned
  (`wordsToCome`, `src/tools/lessonFirst.ts`): passing over those taught Unit 4's negative, which has four patterns and so
  needs few words, before the accusative it changes. Points of one unit don't hold each other. For the same reason the
  words brought forward are one unit's at a time (`slotWordsWanted`).
- **A typed case or tense drill starts once its lesson has been answered**, where the deck has that lesson's card
  (`lessonBefore`; `LESSON_NAMES` holds the points named otherwise), **and so does a sentence that puts its word in one**
  ("I'm afraid of ___", a genitive), unless the course teaches the sentence first, as a phrase. A drill says a verb's
  person in English as well (`personLabel`).
- **Read & Listen's grammar follows the grammar cards** (store.py's `from_cards`;
  docs/read-and-listen/architecture.md, "A course language follows its grammar cards"): a point
  whose card has settled (FSRS stability of a week or more and recall still at 80% or better) is Know
  it in texts, one being learned or faded is practiced, so the course never asks for a point to be
  set by hand and nothing offers to set a point with a card.
- Today shows one Courses card that opens and closes (`CourseCard.tsx`'s `CourseCards`; open until closed, kept in `coursesOpenStorage.ts`), with a row per course (`CourseSummary`: the unit, its bar, words studied and what to add, then how many words to add when the deck lacks some, `courseSummary`). A row opens the course's own screen (`CourseScreen.tsx`): the unit under way in full, then **All units** (`CourseUnits.tsx`, the owner's pick from a mock of two layouts), where each says where it stands (`unitRow`) and opens its own page, since a unit's cards can still be being learned once the course has moved on from it. Its gear opens the options of the deck the course reads (`course.deck`), since a course has no settings of its own. Today's plan names the unit with how
  many of the day's new cards are its words ("6 of 10 from Unit 3").
- **Each unit lists the Practice tools that fit it** (`CourseUnit.tools`): the card's Practice row
  has a button for each, opening it in the course's language and on the script mode or the sounds it
  names (Thai's first units work through tones, consonants and vowels; the market units, numbers and
  money). A tool never touches a card, so it doesn't count toward the unit.
- **Two kinds of card use a unit's words together** (25 December 2026, the owner, from a mock: "I'm only ever going to do things that are part of
  my normal daily card reviews"). A **Listening** card plays a short conversation on the unit's topic and asks one question about it. A **Replying**
  card has someone say something to the learner, who answers aloud or typed (`src/tools/unitTalk.ts`; docs/read-and-listen/architecture.md, "Listening
  and Replying cards"). There is one of each per unit, for every language with a course. They are skill cards like the others, so they are added in Skill
  cards or by the automatic switch, share the day's limit on new skill cards, and come after everything else in their unit (`drillRank`).
  - **They start once the unit's words have been started** (`unitsStarted`), one unstarted card of each kind at a time (`TALKS_AT_ONCE`).
  - **They count toward the unit being done, and never hold up the next unit**: `UnitProgress.done` waits for them once they are in the deck, `unitMet` doesn't look at them.
  - They took the place of a check at the end of each unit, and of an audio lesson and a scene listed as things to finish: in a month one lesson had
    been made and none heard.
- **Today's plan takes its Read from the unit under way**, a text on its scene with its words being studied (once 3 are, `PlanOffer.unit`), else one from
  the shelf. When a scene's turn comes it's the scene of the last unit met (`sceneUnit`), since its words are all in Review (Just talk still takes turns with it).
- **A pattern can take one aspect only** (`FramePattern.aspect`, read from a verb note's `perfective`
  or `imperfective` tag): Polish's future (będę with an imperfective), perfective (a finished action,
  said in the past since a perfective's Forms field lists no present) and imperfective (a whole day
  of doing something) are taught that way. A verb with neither tag fits none of them.
- **Polish's się goes before the verb once something is said before it** (`polishOrder`, `src/tools/polish/wordOrder.ts`): a note has
  uczyć się, and the sentence says Chcę się uczyć, On już się nauczył, Proszę się nie bać. A pattern is written with one gap.
- **A pattern lists the other taught ways to say its sentence** (`FramePattern.also`), shown under the answer as "Also said" and
  counted right, so a learner who says one knows they got it. When a lesson teaches a new way to say what a pattern already
  says, add it there, at most three, with a `note` for who it's said to. It has to be right with every word the pattern
  takes (`skip` and `only` leave words out of one entry). `tests/tools/frameAlso.test.ts` checks the shape, not the language:
  read the sentences.

- **A unit's audio lesson and scene are optional practice**, buttons in its Practice row beside the tools (`CoursePractice.tsx`): an audio lesson on
  its scene from its words (up to 15, the ones being studied first), and Situations on the scene. Nothing waits for either, nothing is marked done, and Today never asks for
  them. They were rows with a circle to fill until 25 December 2026, which read as a debt.
- **A level is done once every unit of it is done** ("A1 done" on the card and on Your level, `levelsDone`), labeled as Franki's own count rather than an
  official test.
- **Start from zero is the course's first units** for a language with a course: Suggested words
  offers the course's words first even on an empty deck, and the path's lessons take the units'
  scenes in order.

A unit's frames are frames Polish says with no point (want to and can at the café, need to at work,
as the owner chose to keep the modals as frames). A Polish frame that changes with the speaker's
gender is said about a man instead ("On właśnie _"), so it has a card before Speaking about yourself
is chosen. `tests/tools/courses.test.ts` checks every point a unit teaches
has a pattern and every frame has one without a point.

**Russian's came on 25 December 2026**, from an audit that found it had the least of any language here: no patterns of the
app's own and 13 points. It has the goals and scenes of Polish's, which is close enough to share them, with its own words, 21
more points (это with no "is", у меня есть, идти and ехать, мне холодно, который) and its own sentences
(`src/tools/russian/frames.ts`). What Polish doesn't need:
- **The English says what picks the word.** "Excuse me, do you ___?" is вы and "Hi, do you ___?" ты; "I'm walking to" is идти
  and "I'm driving to" ехать. Asked as "Do you ___?" or "I'm going to", a learner who gave the other one would be right and
  shown as wrong.
- **В becomes на before the nouns that take it** (на почту, на вокзале), learned noun by noun, so they are listed
  (`russianBefore`, `src/tools/elision.ts`), with во, со and об where Russian says them. Nouns whose place form isn't their
  prepositional (в лесу, на полу) are left out of "It's in ___" (`PLACE_IN_U`), since the Forms field has only о лесе.
- **Masculine animals are left out where этот or который would have to change for them** (этого кота; `HE_ANIMALS`).

**Spanish's came on 25 December 2026**, the Spanish of Mexico (coche, computadora, boleto, ustedes and no vosotros), with 30
points beside the nine tenses it had. What the others don't need:

- **A noun's plural is worked out, not read** (`regularPlural`, `src/core/plural.ts`; `form: 'plural'`): a Spanish or a French
  note has no line for it, and the rule covers nearly every noun (limón, limones). A note's Plural field wins, and "-" there
  says it has none.
- **A sentence about more than one is a frame of its own** where the verb or the article changes with it: Me gusta el café and
  Me gustan mucho los tacos, Me duele la cabeza and Me duelen los ojos.
- **A verb with se follows who the sentence is about** (`reflexiveFor`, `src/tools/reflexive.ts`): Quiero levantarme, ¿Vamos a
  levantarnos? One said of nobody in particular keeps the se (`FramePattern.impersonal`): Hay que levantarse.
- **la and una are el and un before a stressed a** (`beforeWord`): el agua, un hambre. Those nouns are listed, since the spelling
  doesn't say.
- **Its words are matched without ¿ and ¡ and without an article** (`courseKey`), so a note with the Entry "el agua" is the
  course's agua.
- **Its finders are in `grammar_spanish.py`**, by the word's ending and the words around it. A form two tenses share (hablamos)
  counts as neither.

**French's came on 25 December 2026**, the French of France said every day (on for "we", petit déjeuner, week-end), beside the
tenses it had. What the others don't need:

- **The passé composé with être is a point of its own** (`fr.passe_etre`, after `fr.passe_compose`, which is now avoir's alone),
  since it is about fifteen verbs to know and the participle matches who did it. It is asked of a man and of a woman ("Il est
  déjà ___", "Elle est déjà ___e"), and those verbs are left out of avoir's sentences (`ETRE_VERBS`, `src/tools/french/frames.ts`).
- **Some of a thing is du or de la, none of it is de, and en stands for both**: Je voudrais aussi du café, Je n'ai pas de café,
  Du café ? Tu en veux ? They are asked of words that aren't counted (`FramePattern.nouns`).
- **Patterns are written with the plain words**, and `beforeWord` puts them as they are before a vowel or joined: de l', à l',
  cet, mon amie, j', n', at the start of a sentence too (De l'ail ?). Que isn't one of them, so a pattern says "qu'il" itself.
- **Aller and penser are in no sentence** (`NEVER_ALONE`, `src/tools/frames.ts`): "I want to go" is Je veux y aller, and "I have
  to think" is réfléchir, where the pattern would give Je veux aller.
- **Its finders are in `grammar_french.py`**, with the tenses still in `grammar_europe.py`. They read a curly apostrophe as a
  straight one, and a word that is a noun and a verb (la montre, le goûter) by the words around it.

**German's came on 25 December 2026**, the everyday German of Germany. What the others don't need:

- **The word order is put right after the slot is filled** (`germanOrder`, `src/tools/german/wordOrder.ts`), since where a verb's
  parts go depends on the sentence around them: Ich stehe früh auf, Ich will früh aufstehen, um früh aufzustehen, weil ich früh
  aufstehe. The same goes for sich and for a verb of more than one word (Musik hören). A pattern is written as if every verb
  were one word.
- **A noun is asked in its case from its Forms field** (`form: 'accusative · singular'`), and its article and any describing word
  from its gender (`src/tools/german/frames.ts`, `accusative` and `dative`): Ich nehme den Kuchen, Ich helfe meinem Bruder. A noun
  whose note has no forms isn't asked in those sentences.
- **Sich is mir or dir, not mich or dich, when the verb has an object of its own** (`src/tools/reflexive.ts`): Ich putze mir die
  Zähne.
- **Liking something and liking to do something are two frames**: Ich mag Kaffee and Ich schwimme gern (`like-to`). English says
  both with "I like".
- **Its finders are in `grammar_german.py`**, by the words around each word, as most German endings have several jobs. Its cases
  and tenses stay in `grammar_europe.py`.

**Greek's came on 25 December 2026**, everyday modern Greek as it's spoken in Athens. What the others don't need:

- **A verb's form carries its particle in the note** (να γράψω, θα γράψω), so "Θέλω _" is whole. Where a sentence says the
  particle itself, or puts a word between the two (Θέλω να το _, Μην _, Αν _), the form's own is left out (`wordAsSaid`,
  `src/tools/elision.ts`).
- **Την, στην and μην lose their ν before some consonants** (`beforeWord`): τη Δευτέρα, μη φύγεις. Τον, έναν and δεν always
  keep it. A pattern is written with the ν.
- **A word stressed on its third syllable from the end gets a second accent before μου** (`withSecondAccent`): το τηλέφωνό μου.
- **The words around a noun agree with its gender and its case together** (`agreeing`, `src/tools/greek/frames.ts`): Έχω έναν
  καινούργιο καναπέ, Η λάμπα είναι καινούργια. The noun's form is read from its Forms field, so one whose note has no forms isn't
  asked in those sentences.
- **What nobody has named is neuter** (Είναι ακριβό), which is a line of the describing word's Forms field
  (`ADJECTIVE_FORM_LABELS`). A sentence about a person says it of a man, whose describing word is the one on the card.
- **Commands are listed in the pattern**, since a note has no line for them, and "don't" is the form after να (Μη φύγεις).
- **Cold, hungry and thirsty are verbs** (Κρυώνω, Πεινάω), so that lesson's words are its own, as Russian's Мне холодно has.
- **A Greek form has no romanized line**, so a sentence that changes its word shows none.
- **Its finders are in `grammar_greek.py`**, by the words around each word, with simplemma saying which are verbs. Its cases and
  tenses stay in `grammar_europe.py`, less a command (κόψε) and "would" (θα ήθελα), which have points of their own.

**Norwegian's came on 25 December 2026**, everyday bokmål. What the others don't need:

- **"The" is the noun's own ending**, so most sentences about a thing ask its `definite · singular` line (`the` in
  `src/tools/norwegian/frames.ts`): Hvor er stasjonen? A noun whose note has no forms isn't asked in those.
- **Min, din and vår come after the noun, and agree with the ending it's said with** (`agreesAs`, `src/tools/frames.ts`): bilen
  min, huset mitt, jenta mi, but boken min, since a feminine said with -en takes the masculine words.
- **A verb's own words go around what the sentence has** (`norwegianOrder`, `src/tools/norwegian/wordOrder.ts`): Nå står jeg opp,
  Jeg lager fortsatt mat, Jeg slår det på, Jeg venter på det. Seg is put in there too, as meg, deg or oss, so a pattern is
  written with one gap.
- **I becomes på before the places that take it** (på skolen, på kjøkkenet, på Island), learned place by place, so they are listed
  (`SAID_WITH_PAA`, `src/tools/elision.ts`).
- **Its finders are in `grammar_norwegian.py`**, which takes a word for a verb when it has a present participle (snakkende), since
  -er is a verb's present and a noun's plural. Its tenses and passive stay in `grammar_europe.py`.

**Japanese's came on 25 December 2026**, everyday polite speech (です and ます). What the others don't need:

- **A word is written as its note has it, kanji included, with its kana under it** (`roman`), so the first units practice kana
  with the Script and Writing tools.
- **A sentence takes a form of the word, and one the note has no line for is made from one it has** (`DERIVED_FORMS`,
  `src/tools/frames.ts`): 作り方 from 作ります, 食べなければ from 食べない, 高すぎます from 高くない. Not for a verb with する in "how to",
  which is 運転の仕方, or one written with its object.
- **A describing word changes too**: 高くないです, 暑かったです, and な before a noun (静かな店; `ADJECTIVE_FORM_LABELS`). One that is
  also a noun (元気, 便利) gets its forms from the server as 静か does.
- **What is alive is there with います, and a thing with あります**, so a sentence with あります takes no animal
  (`FramePattern.inanimate`, by the word's meaning).
- **Keigo is last and has no card**, since which verb is respectful is a choice no gap shows.
- **Its finders are in `grammar_japanese.py`**, by what Sudachi says a word is and by the words around it: から is "from" after a
  noun, "after" after て and "because" after the rest. A verb before a noun describes it (読む猫, "the cat that reads"), so a
  sentence's last word is marked (`LastWord`), or 読む。猫が would be one too.

## The grammar book

Since 24 December 2026 a language can have a grammar book to browse (`src/tools/grammarBook/`; Polish, Thai, then Russian, each
chosen from a mock): the same points and lessons, put in chapters (`polish.ts`, `thai.ts`, `russian.ts`) and by what you want to say (`goals`), with pages of the
book's own where the catalog has none. It takes the place of the list in Practice, Grammar (`BookContents.tsx`), and opens
from a language deck's overview, the pull-down search and a word's form. A language with no book keeps the list.

- **A page is a point, or one of the book's own** (`OwnPage`, id `<language>.book.<name>`, `polishPages.ts`, `thaiPages.ts`, `russianPages.ts`). A point needs a
  finder on the server that spots it in a sentence, which gender, word order or a page about two words mixed up can't have,
  so those are pages and not points: nothing drills them or has a card for them, though a page can name a Practice tool that
  does (`practice`). A page about two words takes them from its Which word fits set (`contrast`, `contrastPage.ts`).
  `tests/tools/grammarBook/book.test.ts` checks that every point of the language and every such set has its place, so a new
  one fails the build until it's put in a chapter.
- **All of it is in the app**, so it works offline and with Read & Listen off. `pageOpens` says whether a point's page can be
  opened and `pageRoute` where; a link to a page uses both, never a check of its own. Read & Listen adds what needs its
  server to a point's page: the choice (for a point with no grammar card), lines from your texts, the lesson, the drills and Ask Claude about this.
- **Related pages** (`RelatedPages.tsx`) lists a page's `related` ones as rows, each with its name and what it covers
  (25 December 2026, the owner, from a mock: as chips under "Compare with", with a tag for how texts use each, nobody could tell what they were).
- **Endings are shown on the learner's own words** (`yourWords.ts`), read from the Forms field of their notes and never made
  up: the studied ones first, one of each kind of noun before a second of any. With none, the page says so and gives the rule alone.
- **Look up takes a form, an ending or a word that decides a case** (`lookUp.ts`): "okien", "-ach", "bez". A form that can be
  several things lists them all, as the sentence decides and the look up doesn't have it. What can be typed differs by
  language, so each book has its own wording for it (`GrammarBook.lookUp`): Thai has no forms, and takes a small word, an
  English word with several ways into Thai ("can") or a noun to count.
- **Small words** (`thaiSmallWords.ts`): Thai has no endings, and a word's place does their work. A word with several uses
  has each of them listed with where it sits, and those show on its page, in the look up and in "What it does here" on a
  word tapped in a text (`hereIs`, `smallWords.ts`; `WhatItDoes.tsx`). `hereIs` names one use only when the words around it
  settle which it is, and lists them all otherwise (ให้ between two verbs can be "for", "let" or "so that"): a wrong reason
  is worse than a list. The page about ได้ puts it before and after a verb the learner studies (`dai.ts`); its verbs are
  written out, since the English changes with each.
- **The classifier page is the learner's own nouns** (`counted.ts`): the Classifier field of their notes, grouped, with
  a number, กี่, นี้ or ไหน put around the one picked. A noun with more than one is under each. A noun counts in English only when
  its note is tagged `en::count` ("two dogs"), so "two rices" never shows.
- **Why this form?** (`why.ts`), on a tapped word's form, names what in its sentence asks for the form: a preposition or verb
  from Which case (`cases.ts`), a negative, a number. It says so only where that's sure, and otherwise gives the form's uses. It
  doesn't ask Claude.
- **Russian shows its stress on every line of the book and of its lessons** (the owner's choice, 25 December 2026: always, with no
  button for it). It's put on as a line is drawn (`shownStress`, `src/tools/russian/stress.ts`), from a list of the book's own
  words checked against Wiktionary (`stressWords.ts`), so the catalog, the speech, a word's look-up and Ask Claude keep the
  plain spelling. A spelling with two stresses (моря, дома) goes by its page or the words beside it. A new Russian line
  fails `tests/tools/russian/stress.test.ts` until its words are in the list. What isn't marked: a point Claude wrote, whose
  words aren't in it, and the forms in tables on the learner's words, since the Forms field has none (the word itself has,
  from its Stress field).
- **Russian's own parts**: both verbs of a pair in each time, on the learner's pairs (`verbPairs.ts`, by AspectPartner), a grid
  of the four verbs for going with their prefixes (`going.ts`, held to the catalog's tables), and words told apart by their
  stress alone (`stressPairs.ts`), which only Read & Listen's voices can say. Look up takes a form typed with е for the ё
  it stands for, and says so.
- **Where you are is read, never kept** (`whereYouAre.ts`): the unit and its card from the language's course, a line each
  ("Unit 5: At home", "You're learning it now."; a page has no tag beside them for how texts use the point), the last line corrected on a point from the corrections already on the phone, and the same idea in the learner's other languages
  (`elsewhere.ts`). Reading a page changes nothing.
- **The pages were written by Claude**: Polish's and Russian's forms were checked against Wiktionary, Thai's letters, tones, numbers, times and
  dates against the app's own tools (`thaiPages.test.ts`), and the explanations are for the owner to read. A new book is a `GrammarBook` in `book.ts`'s `GRAMMAR_BOOKS`, and nothing on a screen names Polish.

## The plan

Step 1 (this file's first version) is the catalog itself, with nothing on screen changed. Each later
step is its own PR, and each that changes a screen is mocked up for the owner first (CLAUDE.md,
"Mock up a proposed UI change").

2. **Forms practice** (built 12 November 2026; the owner chose from a mock). Each prompt carries its
   form's point (`formGrammar`, by the note's language and the form's group), and the drill's result
   card names it under a rule once the answer is shown, never before: a point's examples can give a
   common verb's form away (fueron is ser's and ir's). Points set to Practice in any language
   (`GET /api/grammar/choices`, read by `practicingPoints`) steer it: a drill asks their forms after
   the ones still owed right answers and before the rest (`askRank`), and Practice forms starts with
   their kinds of form selected, saying why (`practicedGroups`, `practicedGroupsLine`) while that is
   still the selection. With Read & Listen off, unreachable, or slower than `CHOICES_WAIT_MS`
   (3 seconds), practice goes on as before; the grammar line still shows, from the bundled catalog.
3. **Explain** (built 12 November 2026; the owner chose from a mock). Under a line's explanation,
   "Grammar in this line" has a chip for each point the finders find in it (`points_in`), with its
   choice ("Preterite · Practicing"). Tapping one shows the point's note and the three choices, as on
   the Grammar screen (a point with a grammar card has no choices, and its chip says Practicing or Learning while the card is being learned). The points come with each explain answer (`grammar`), found when it's asked
   and read with the choices as they stand, so explanations kept from before show them too, and
   Claude is asked nothing new. Only points a finder can spot get a chip: a form shared with another
   tense (compramos) gets none. Tagging each of Claude's notes with its point, checked by the
   finder, was the other option and was set aside.
4. **A page for each point** (built 12 November 2026; the owner chose from a mock and checked three
   sample explanations first). `read-grammar-point` (`ReadGrammarPoint.tsx`) shows the point's
   choice, its explanation and related points from the catalog, how often it came up in texts read
   with up to `EXAMPLES` (3) lines using it, the latest read first and one per text (`exposure.examples`,
   `GET /api/grammar/{id}`, the matched words underlined by `markedParts`), and Forms practice on
   its forms over the last 30 study days with the forms missed most (`pointPractice`) and a button
   to practice them (Practice forms opened on the language's deck with the point's kinds of
   form). It opens from the Grammar screen (a point's name), an Explain chip and the Forms drill's
   grammar line ("More about ..."; outside a language with a grammar book, the drill's link shows
   only while Read & Listen is on, as the page needs its server). **Know it is suggested, never set**: at least `KNOW_IT_ANSWERS` (20)
   answers at `KNOW_IT_SHARE` (90%) or more, for a point not already Know it (`suggestKnowIt`). A
   practiced point also moves to Know it by itself once learned, by the server's own rule (Rotation).
   "Not yet" is kept on the phone (`grammarHintsDismissed`, beside Forms practice's own results),
   and from then only answers given since count, so it comes back once 20 new ones clear the bar.
5. **Grammar drills** (built 12 November 2026; the owner chose from a mock). "Practice questions"
   on a point's page, and the Practice tab's Grammar tool (`src/ui/tools/GrammarTool.tsx`), which
   runs the round. No Anki cards, and reading never counts as an answer. Until 1 December 2026 these
   were spaced by point on a fixed ladder (1, 3, 7, 14, 30 days) worked out from the answers; the
   owner replaced that with a card per point in Review (step 8), so a drill is now practice asked
   for, never something due.
   - **Two kinds of question** (`POST /api/drills`, `drills.py`). "Which is this?": a line from a
     text read to the end, the point's words underlined, to name from the point and its `related`
     ones. Free, and its answer is the finder's; a line where a related point's finder matches the
     same words is left out. "Fill the gap": a short sentence Claude writes from the known words
     (the texts' own cached word list), with three wrong choices, kept only if the point's finder
     finds the point in the answer and in none of the wrong choices, with at most one word outside
     the known ones. Written in the background, `BATCH` (12) at a time up to `STOCK` (24) a point,
     at most `BATCHES_PER_DAY` (2) calls a point a day, starting when a point is set to Practice or
     Know it, and served never-served first. Their cost is reported under `drills` in `/api/costs`.
     A drill takes half of each point's questions from lines read where it can, and the rest from
     the stock. A Thai gap question doesn't name its point, since the word is the answer.
   - **The phone keeps each answer** (`grammar_answers`, restored with a backup) and sends them to
     Read & Listen's server, where rotation reads them, a grammar card's sentences among them
     (step 8). A drill is 10 questions.
   - **The Know it suggestion counts drills too**, with Forms practice (`suggestKnowIt`).
6. **Study pages** (built 15 November 2026; the owner chose from a mock). The Practice tab's Grammar
   row opens a list of a language's points in the order they're learned (`GrammarTool.tsx`), each
   with the choice made for it and opening its page. (The list was grouped by what was due, with a
   count on the Grammar row and on Today, until the ladder went: step 5.) A point's page (step 4) now leads its About card with the
   point's one-line note, shows three example lines at once (each its own tile: the line, its
   translation behind a tap, and the text it came from as a link; Shuffle under them,
   `GET /api/grammar/{id}?examples=3&shuffle=<seed>`), lists what it can be practiced with, and
   shows "Texts written from now on will use this" only right after a choice is changed there.
   - **A point named after its own word has no "which" question and no plain gap**
     (`word_named` in the catalog, `practiceKinds`): the learner tapped the point, so the answer is
     given. Its drill, "Which one fits?", is gap questions where half need the point's word and
     half a rival's (its `related` points that are words too, `drills.serve`), each carrying
     `for`, the drilled point, so every answer counts for the point whose drill it is. A
     word-named point with no rival that is also a word (ต้อง, Polish "Future with będę", Japanese
     たい) has no drill and no Practice section: reading it in
     texts is the practice, and its card where it has one (step 8). Other points keep "which" and gap (shown as one row, Practice
     questions, since the server mixes them) and Forms practice.
   - **Not built yet**: Situations on a catalog point (it takes a `focus` since Your topics, below,
     so this is now small), and Sentences, which can't take a topic.
7. **Your topics** (built 15 November 2026; the owner chose from a mock). A grammar page for a topic
   the catalog doesn't have (Thai serial verbs), asked for by typing a few words on the Grammar
   screen ("New topic") and written by Claude on the server (`topics.py`). It is not a catalog
   point: there is no finder, so no "came up in texts", no schedule and no mark on generated texts,
   and nothing is graded or written to a card. The page is laid out as a point's: a lead line, About
   (the catalog's explanation format), example tiles (the source line says "Written for this topic",
   and **More examples** asks for a fresh set, one more Claude call, so it isn't Shuffle), and
   practice.
   - **Code checks only what code can**: the examples use at most one word outside the known ones,
     the parts to underline occur in the line, nothing has an em dash or a `|*~`, and fewer than
     three surviving examples makes the page fail rather than be repaired. Whether the grammar is
     *right* isn't checked, so every topic page says it was written by Claude and isn't checked
     against a grammar book.
   - **Written in the background**, as texts are: asking returns the page with status "writing" and
     the screen asks again every few seconds (`TOPIC_POLL_MS`). A failed rewrite or more-examples
     keeps the old page and shows the reason. Caps (`topics.py`) stop a runaway cost: topics per
     language, and Claude writes per study day.
   - **A topic can start from an image** (a photo of a grammar book's page, or a screenshot; off until
     Settings, Reading and listening, "Start a topic from an image" is on). New topic's "From an image" takes a
     photo, a library picture or a pasted image, shrinks it on the phone (`src/reader/topicImage.ts`) and
     sends it to `POST /api/grammar-topics/read-image` (`topic_image.py`), where Claude names the one grammar
     point on it. That only fills the title, which the owner can edit; the page is then written and checked
     as a typed topic is, so nothing about it follows the book and nothing is graded. The image isn't kept
     on the phone or the server (only the call's cost is, under `topic_images` in `/api/costs`), and reads
     are capped a day (`MAX_READS_PER_DAY`, in memory).
   - **Practice is Situations only**, opened with the topic as its `focus`: the other person works
     the structure in naturally and the end-of-scene feedback says how the owner's lines used it.
     Sentences stocks one sentence per reviewed word, so it can't be steered by a topic and isn't
     offered. Catalog points can use the same focus later.
8. **A card per point in Review** (built 1 December 2026; the owner chose from a mock, after using
   Bunpro: lessons and spaced practice, but whole short sentences to say and no gap to fill).
   `src/tools/grammarCards.ts`, with the skill card machinery in `src/tools/skills.ts`.
   - **A point's sentences are frames.** A language's pattern for a sentence frame names the point
     it is practice for (`FramePattern.point`: `ja.tai` on
     `_です` with the たい form). The point's card asks `GRAMMAR_QUESTIONS` (4) of them each time,
     the English as the prompt and the learner's own known words in the slot (`fitsSentences`: the next review 4 or more days away, sooner than a settled word's week), going round the
     point's frames. One slot and one known word keeps every sentence short. Missed it and Got it
     only add up to the rating that is outlined; the learner's tap is the rating.
   - **The first showing is the lesson**: the catalog's explanation, which is in the app, and three
     examples made on the phone from the same frames (`lessonExamples`), so it reads with
     no connection and with Read & Listen off. They're chosen for the round the lesson opens: a
     sentence for every kind of word it asks (`wordKind`: the ending the form swaps, or the gender),
     four when it asks four. The lesson page Claude writes (step 4) is still
     there, opened from a point's page. A point the learner already knows is
     practiced like any other (the owner's choice, 23 December 2026).
     **Ask Claude about this** opens Ask Claude with the lesson as the card
     (`cardForClaude`: the point's name, its explanation and the catalog's examples), with
     questions about grammar offered (`GRAMMAR_QUESTIONS`).
   - **Plain first, then the rest.** A pattern marked `later` (the negative and the past: 食べたく
     ない, 食べたかった) joins once the card has settled, a review a week or more out. A form the
     note's Forms field doesn't list is made from one it does (`DERIVED_FORMS`).
   - **Points start in the catalog's order** (`level`), each once the ones before it have been answered
     at least once, or can't start for want of words the deck hasn't got (`releasable`; waiting for a settled review chained points a week apart).
     As many can be waiting to be answered as the deck starts new drill cards a day (Deck options, New drill
     cards a day), so raising it for one language starts its grammar faster. Unless changed it is 1 (23 December 2026,
     the owner: a few a day in every language ran to twice the day's goals), or 2 in a deck with a goal of 20 minutes or
     more, or 15 new cards a day where it has no goal (25 December 2026, the owner; `BIG_DECK`).
     That limit is for every kind of drill card, and its places go in the course's order (`drillRank`,
     `src/tools/drillOrder.ts`): a unit's points, then its sentences, then the drills of the tools it lists, then its Listening and Replying cards. In a language with
     no course the points come first. In two simulated months of Thai, 1 a day started 30 of the 46 points, and 2 or 3 a day started 44, for about a minute more a day.
     In three of Polish at 15 new cards a day, 2 a day let the learner say 58% of the exam's new sentences instead of 51%.
   - **A mistake chooses the next lesson** (23 December 2026, the owner: "How can we get grammar to a strong rating?").
     A point corrected in Situations, One-minute talk, Sentences, a Replying card or the journal whose card hasn't started comes next, ahead of
     its turn and with the day's first place (`correctedPlace`, `src/tools/correctedPoints.ts`), since the learner already
     tries to say it. A case ending's mistake is its case's lesson. The server lists them (`GET /api/corrections/points`,
     "Mistakes that come back" in docs/read-and-listen/architecture.md). It changes only which card starts, never a rating.
   - **A point built on another waits until that one is known well** (`needs` above, `neededPoints`; 24 December 2026, the
     owner, who met θα without knowing the simple past's stem). Known well is settled, a review a week or more out. The
     points after it go ahead meanwhile, unless they are built on something unsettled too, and it comes next once it can
     start: holding them all stopped the simulated Polish course's grammar for a month while the genitive settled. A card
     already live is held back if it was never answered (`holdable`), and one started is never taken away. A point with no
     card, stopped, or that can't start for want of words locks nothing. A card started before this and not yet settled
     stays out of reviews until then, keeping its progress (`heldForGrammar`; 26 December 2026, the owner). Skill cards says "Starts once you know the simple
     past well". The simulated beginner took three to five weeks to settle the Greek simple past, and over seven in one run of three.
   - **A point waits until each word its sentences are said with has been answered once** (`words` above, `pointWordsWanted`;
     24 December 2026, the owner, whose อยู่ lesson taught six place words at once and asked for ใน before its card had come
     up). A lesson also practices each word it is named for: Polish's mój, twój, nasz only ever asked "Whose is it?". Answered, not settled: the lesson explains the word again, so it only mustn't be the first place it's met. Those
     words come up ahead of other new ones (`slotWordsWanted`), a card already live is held back if it was never answered, and
     one started is never taken away. Skill cards says "Starts once you have reviewed ใน".
   - **Which word fits comes after the lesson that explains its choice**, where one does (`ContrastSet.lesson`,
     `lessonBefore`): Greek's one action or ongoing, preterite or imperfect after the imperfect. It waits for the
     lesson's first answer, then takes the next place (`drillRank`).
   - **What a point's card waits for.** A card waits for four sentences its plain
     frames can make from the deck, the number a round asks, from at least three words (`pointMissing`); a frames card waits
     for five words.
     While either waits, the deck's new words that fit its slots come first in Review, with the
     course's words, or with the skill words' quarter of new words in a language with no course's words
     waiting (`slotWordsWanted`, `boostFor`), and stop once it has enough.
   - **No weekly cap** (`drillMaxDays`, `answerParams`): where a point's sentences take their words as
     written (Jeg skal ___), a Good says the pattern is known and FSRS spaces it like a word. **A point whose
     sentences change the word** (`GrammarStep.forms`: a past tense, a case) **is put off a month at most** (26 December 2026,
     the owner): the card is one memory to FSRS but a form per verb to the learner, and two clean rounds,
     eight sentences, sent it 79 days out. A month and not the drills' week, since a language has up to 30 of these points.
     Over six simulated months of Polish it took under half a minute more a day.
   - **A missed sentence starts the next day's round** (`missedSentences`, `markSentence`; 26 December 2026, the owner), a
     frame's that changes its word's form and a Which word fits card's too (the learner's own aspect examples included,
     `aspectRound`), as a tense card asks the forms missed and a dates drill the months. FSRS
     brought the card back sooner for håpet and it then asked four other verbs, since a round leaves out what was asked lately.
     It stays first until it's had right on a later day: right again the day it was missed is the answer just seen. One that
     can't be asked now keeps its place.
   - **A frame a point asks has no card of its own.** None is written for it, and one written
     before is set aside once the point's card is running (`coverable`, tagged `skill::covered`).
   - **A card's sentences are kept as drill answers too** (`cardAnswers`, kind `card`, once a study
     day), so Read & Listen's rotation and the Know it suggestion go on counting how a point's
     practice goes. Never the rating.
   - **A card asks only the point itself** (the owner's choice, 2 December 2026): its plain
     sentence, and its own negative and past. A pattern that adds a word with a meaning of its
     own stays a frame with its own card, though it uses the point's form: まだ…ています (still),
     อาจจะ (might), ว่าจะ (planning to), Ich kann, Je voudrais. The first build put those in the
     point's card, which made one card of several things to know; `uncoverable` gives such a
     frame's old card back. Greek's "One action or ongoing" (`el.aspect`) is the exception, with "tomorrow", "all day",
     "today" and "every day" in its sentences: the point is which form follows, and those words are what decides it.
   - **One new thing in a lesson** (26 December 2026, the owner, who found the θα lesson too full). The lessons on θα and να
     also taught which of the verb's two forms follows. They now teach the one-action form alone, made from the simple past,
     and the choice is a lesson of its own once both have settled, with its Which word fits card after it.
   - **A sentence said of yourself follows Speaking about yourself** (Settings, Speaking; 4 December
     2026): a pattern with `speakers` (Polish "Już _", zrobiłem or zrobiłam, for `pl.past`) is said in
     the learner's own form, and left out until they choose (`setSpeakerForms`, src/tools/frames.ts).
     Which word fits does the same with a sentence's `speaker`, each written in both versions.
   - **Introducing yourself is in Unit 1** (23 December 2026), as each course's first goal says: "My name is ___" and
     "I'm from ___", in every language with a course. A name isn't a word anyone studies, so its pattern
     brings its own examples (`FramePattern.names`) and the card waits for nothing but its turn; anything asking which of
     the deck's words a frame takes skips it. "I'm from" takes a country or a city (a place tagged `en::name`), so Unit 1
     has six of them. Polish **z** and **w** become **ze** and **we** where Polish says them so (`beforeWord`,
     src/tools/elision.ts), in every pattern with either.
   - **A word of the right kind can still make nonsense of a sentence** ("How much is the sun?", "I wish you a
     prescription.", "Thank you for sleeping."), as about one in six did over 180 simulated days. `fillersFor` leaves those out
     in every language, by their English:
     - **Nouns and describing words** go by lists of what doesn't fit (`src/tools/oddPairs.ts`). A new sentence that few
       things fit gets a rule there, and a word no list names is offered as before. Every sentence with a noun in its gap has a
       rule or is listed as suiting any noun, or `tests/tools/oddPairs.test.ts` fails.
     - **Nouns in a sentence about liking, a habit or someone in the learner's life** go by facts instead (24 December 2026):
       `src/tools/nounFacts.ts` says whether people like it, hate it, get hooked on it, used to it or sick of it, and who is
       "my friend" and who is "the waiter". Those were nearly all of the odd sentences left ("The spoon makes me happy.", "I'm proud
       of the repairman."). It is looser than with verbs on purpose, as there are far more nouns: a thing the table doesn't have
       is left out of these sentences only, and still goes in every practical one ("Where is the ___?"), and food and
       activities are offered unless the table says otherwise. Every thing and person of the courses has a line, or the
       test fails.
     - **Verbs** go by facts (24 December 2026). `src/tools/verbFacts.ts` says of each verb whether it's done on purpose, can
       be a favor, takes a while, is ever done, is fun and so on, and `VERB_SENTENCES` in `oddPairs.ts` says which of those each
       sentence needs: "Thank you for ___" needs a favor. Every sentence with a verb in its gap has an entry in every
       language, and every verb of the courses has its facts, or `tests/tools/oddPairs.test.ts` fails. A verb the table
       doesn't have is offered only where any verb fits, and only when it's said with "it" or its note says its English
       (`eng::`), since "I might figure out." is wrong in any sentence. **A bad pair is mended by correcting the verb's
       facts**, which mends every sentence at once, and by the sentence's `not` list only when the facts are right.
     - **The learner can say a sentence is odd** ("This sentence is odd", in Review's "…" menu; 24 December 2026). The word's
       note gets a tag, `odd::<frame id>` (`oddTag`, src/tools/frames.ts), and `fillersFor` leaves the word out of that one
       sentence everywhere. Another sentence takes its place on the card, unanswered (`insteadOf`, src/tools/oddSentence.ts),
       and Undo brings the first back. A tag syncs, and it's how the MCP's `odd_sentences` finds the notes and facts to mend. After
       Undo has gone, taking the tag off in the note editor lets the word come up there again.
     - **A verb that takes an object** (`trans`) is offered in Thai and Japanese too, which leave the object out where English
       says "it": อยากซื้อ is "I want to buy it." The other languages need a sentence with the pronoun (`withObject`).
   - **The forms these ask are filled in by the server**, once a day, for the languages it's turned on for
     (`src/anki/formsFill.ts`). Starting a language from zero turns it on, unless it was turned off, since a sentence or a
     lesson that asks a form waits for words that have one: over 90 simulated days, 28 lessons came with the forms filled
     in and 9 without. The switch is in Deck options, Skill cards.
   - **Nearly every point has a card**: all of a course's, in its order (`src/tools/courses/`), and every language with points
     here has a course.
     A point gets a card when a pattern
     names it; nothing else is needed. German and Polish modal verbs have none: each of their
     sentences is a word of its own (can, must, would like).
   - **A pattern can ask a noun's case form** (4 December 2026): `form` is a verb's line
     (`FORM_LABELS`) or a Polish, Russian or Greek noun's (`CASE_FORM_LABELS`, `genitive · singular`),
     or another language's noun's (`NOUN_FORM_LABELS`), or a Greek describing word's neuter or a Japanese one's form before a noun (`ADJECTIVE_FORM_LABELS`), so Polish "Nie mam _" asks nie mam kawy, for `pl.negation`. A word without the line doesn't fit,
     so "I don't like _" asks only nouns, never an activity's verb.
   - **A point that needs two clauses keeps one slot**: the other clause is fixed ("If I ___,
     I'll tell you.", ___たら、教えます; "I'm staying because I have to ___.", Ich bleibe, weil
     ich ___ muss), so the sentence stays short and only the point's own half changes.
   - **Most of those take a form from the verb's Forms field** (`form: 'preterite · yo'`,
     `'perfect · participle'`), which the MCP fills for Spanish, Polish, Russian, French, German,
     Greek and Norwegian (`FORM_LABELS`, held to the server's tables by `test_frames.py`). French
     is said of "il", so no form meets je's elision (j'aimais). A perfect with haben or avoir
     leaves out the verbs that take sein or être (`skip`). Greek's forms carry their particle (θα
     γράψω, να γράψω), and a verb's form has no romanized line.
   - **A frame the learner or Claude adds can name a point too** (`add_frames`, 2 December 2026),
     which is how a point with no sentence of the app's gets a card (Polish modals): the point
     must be one of the catalog's in the pattern's own language (`patternProblems`), and
     `suggest_frames` lists them. A pattern can ask for a form of the verb in any language whose
     notes have forms (`FORM_LABELS`: Japanese, Spanish, Polish, Russian). The server builds the
     point's card from the frames in use, as it does a frames card (`grammar_groups`), and both
     suites run the same vectors. A point with only a `later` sentence has no card, so that frame
     keeps its own (`framePoint`).
   - **A table can gain a tense and reach the notes already filled** (`lacks_groups`,
     `added_lines` in the MCP's `forms.py`): a verb whose Forms field holds most of its table gets
     the new group's lines added after the ones it has, and no line already there is changed.
     Spanish's participle and gerund and Greek's perfect and pluperfect came that way.
   - **What has none, and why.** The Spanish imperfect subjunctive and the German passive, which
     want a sentence of their own shape. A choice no slot shows (Japanese keigo).
     The German genitive, which Which case's own skill cards drill.

## Case and aspect

Added on 28 November 2026 at the owner's request (#837: Sentences asked for points it couldn't
name). Every case but the nominative, and Russian and Polish verb aspect, are catalog points with
finders like any other: Russian genitive, dative, accusative, instrumental and prepositional;
Polish genitive, dative, accusative, instrumental and locative; perfective and imperfective verbs
in both; German accusative, dative and genitive; Greek genitive and accusative. Each case point
links its Forms group, so Forms practice names it.

The Polish forms the course teaches early (5 December 2026) are read from Morfeusz the same way,
each only when every reading agrees: the present (an imperfective verb's fin, and mieć's six forms,
which are also nouns), the imperative (or an imperative and a noun where the word opens its clause:
pokrój, nie mów), the vocative (mamo, not panie), the plural (domy, dzieci; książki only after są,
te or a number), a number with its noun (dwa jabłka), and the comparative and superlative (wyższy,
najlepszy, with bardziej, niż and najbardziej). The rest are words (`grammar_europe.py`): pan and
pani, mój and czyj, ten and tamten (not to or ci), iść and jechać, że, trzeba and można, który after
its noun, bo, jeśli, and żeby except after a verb of wanting.

Polish negation and the genitive (`pl.negation`, 4 December 2026) is found the same way: **nie**,
its verb, and a word after it that can be in the genitive, or the noun after an adjective there
(nie mam czasu, nie piję zimnej wody), never one a preposition takes (nie idę do sklepu). It is a
point of its own beside the genitive so it can have a card.

- **Found only where it can't be anything else.** A false find is worse than none: under Don't
  know it it sends a good draft back, and in Sentences it names grammar the line doesn't use.
  - Russian and Polish (`grammar_morph.py`) use a morphological analyzer, pymorphy3 and Morfeusz,
    each loaded on the first line in its language (about 27 MB and 47 MB of memory). A word counts
    only when every reading the analyzer knows is in one case (книгу, psem), or a preposition right
    before it, or before an adjective before it, allows only one of them (о сестре, w szkole). книги,
    domu and an indeclinable кофе count as nothing. A verb counts only when every reading is of one
    aspect; быть and być, two-aspect verbs (использовать) and words that are also nouns (стали)
    don't. The imperfective is counted only where there was a choice: never in the present tense.
    Morfeusz has no ARM Linux build, so on an ARM server Polish case and aspect are never found.
  - German and Greek (`grammar_europe.py`) are found from the words that show a case: German dem,
    einem, mir, ihm, im, zum (dative), des and eines before a genitive noun (genitive), einen, ihn,
    ins (accusative), and den, meinen, diesen only before a singular noun not in -en, since they are
    also the dative plural. Greek του, της, των (genitive, whether article or pronoun), τον, την,
    τις and σε's contractions (accusative), and τους only before an accusative plural, since it is
    also the genitive pronoun. το and τα are either case and count as neither.
- **Know it until the owner chooses** (`known`): case and aspect are in nearly every line, so as
  points not set they would use up the allowance for unknown grammar in every text. Don't know it
  works as for any point, and asks texts to leave it out, which for the genitive or accusative
  can't be done: the closest draft is served, as for any grammar miss.
- **A default Know it isn't drilled** (the owner's choice): `GET /api/grammar/choices` lists them as
  `defaults`, and the app leaves them out of the drill schedule (`scheduledPoints`). A point's page
  says so and offers "Practice on a schedule", which sets Know it as the owner's own choice. Choosing
  anything stores only that point (`store.set_grammar_many`), so the other defaults stay defaults.
  This applies to Japanese's ます and past too, unless a choice before 28 November 2026 stored them.
- **A point Claude writes isn't the same as a case** for finding one in the same line: it repeats a
  point only when that point's finder matches the same words (`written_points.check_point`).
- Explain's "Grammar in this line" shows the case and aspect points a line uses, as for any point.
