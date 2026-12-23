---
paths:
  - "src/core/**"
  - "src/db/**"
  - "src/anki/writeback.ts"
  - "src/anki/deckStats.ts"
  - "src/ui/Review*.tsx"
  - "src/ui/DeckList.tsx"
  - "src/ui/DeckRowView.tsx"
  - "src/ui/DeckOptions.tsx"
  - "src/ui/CustomStudy.tsx"
  - "src/ui/Vacation.tsx"
  - "src/wanikani/**"
  - "tests/core/**"
  - "tests/db/**"
---

# Scheduling: FSRS, the queue, limits, undo

Moved out of `CLAUDE.md`, verbatim, so it loads only with the code it governs (see "Rules that
load by path" there). A comment that cites "CLAUDE.md" for one of these sections means this file.

## Scheduling

FSRS via `ts-fsrs`, wrapped in `src/core/scheduler.ts`; a card's whole FSRS state is `Card.sched`,
with dates as ISO strings. **A Review-state card is due for its whole study day** (its due instant
carries the time of day it was last answered); **a Learning/Relearning card is due at its exact
instant** (`isDue` in `src/core/queue.ts`). Once nothing else is left, learning cards come up to
the collection's learn-ahead limit early, and the review screen waits for the next one rather
than declaring the deck done.

**Learning steps are Anki's, applied on top of FSRS** (`stepOutcome` in `scheduler.ts`, from
rslib's states/steps.rs): the ts-fsrs engines run with no steps, for the memory state and
intervals, because ts-fsrs's own steps graduate a card on a step of a day or more and give Hard a
different delay. **FSRS counts the days since the
last answer as Anki does** (`daysSinceLastReview`): to the end of today's study day, never ts-fsrs's
own count between UTC dates, which made a step across UTC midnight a day's wait. Each deck's preset steps apply, else Anki's defaults. A
relearning card keeps the interval its lapse gave it (`relearnDays`), as Anki's does. A step crossing into a
later day is Anki's queue 3 (`isInterdayLearning`); its answers count as reviews and use the
review limit. **Leeches** follow the preset (`becameLeech`): tagged, suspended if it says so. **The
tag stays on, as in Anki, but a word that has recovered stops counting as a leech** (`isLiveLeech`,
`src/core/leechRecovery.ts`): every studied card of the note is an unsuspended review scheduled
`LEECH_RECOVERED_DAYS` (21) or more out. It's read from the cards each time, never stored or written
to Anki, since the learner's own searches and filtered decks use the tag; Trouble, Browse's marker,
a cram's missed words and Review's chip read it. **The mnemonic is asked for at the fourth
miss too** (`asksEarlyHint`, `src/core/leechHint.ts`), once, with no tag: the threshold comes many failed reviews late.

**Fuzz and the load balancer are Anki's, bit for bit** (`src/core/ankiFuzz.ts`, `loadBalance.ts`):
the ts-fsrs engines don't fuzz; intervals get Anki's fuzz from Rust's StdRng (ChaCha12) seeded by
the Anki card id plus reps before the answer, in f32 as Anki computes them, or the load balancer's
day from a snapshot taken when the session is built. `tests/fixtures/anki/fuzz-vectors.json` holds
outputs recorded from the real `anki` package; a change here has to keep matching them.

**Each deck schedules with its Anki preset's FSRS weights and desired retention** (`DeckParams`,
read from the collection's deck options when it's imported). `paramsForDeck` falls back to
the nearest ancestor deck, then to the `ts-fsrs` defaults. Every `review`/`previewIntervals` call
passes the deck's params; one that doesn't silently schedules with the defaults.

**Daily limits are per deck, from its Anki preset** (`DeckParams.newPerDay` / `reviewsPerDay`, or
a today-only limit from Custom Study on its day). A deck with no preset (one made in Franki with no
Anki collection) takes its own from Deck options (`DeckSettings.newPerDay` / `reviewsPerDay`, through
`queueInput`'s required `ownLimitsFor`), else `NEW_PER_DAY` / `REVIEWS_PER_DAY` in `src/core/config.ts`.

**A study session is built as Anki's v3 scheduler builds it** (`treeQueue` in
`src/core/deckTree.ts`, orders in `src/core/order.ts`; each rule's source in rslib is named where
it's implemented). Limits form a tree from the deck opened down: a card in Polski::Odmiana counts
against Odmiana's limit and Polski's when Polski is opened, but Polski's limits don't apply when
Odmiana is opened unless the collection's "apply all parent limits" is on. New cards studied today
also use review room, unless "new cards ignore review limit" is on. Steps within the day are never
limited. The preset's gather, sort, review and mix orders decide the order (Anki's new-card
position for new cards). A card is always scheduled with **its own home** deck's settings
(`cardHomeDeck`), never the parent being studied, and is studied in the deck it's in
(`cardDeck`): an Anki filtered deck takes its cards out of their home decks.

**A session's queue is built once and then changed by each answer, as Anki keeps it** (`src/core/sessionQueue.ts`,
`Review`). Building it reads every card in the collection, which held up the next card and Show answer on a
big one, so an answer only takes cards off: the card, the siblings it buried and the cards it holds back
(`heldByAnswer`, `src/core/answerHolds.ts`, worked out from the answered note alone), and puts the card back
among today's learning steps if it is one now (`comesBackToday`). Limits need nothing: a card took its room
when the queue was built. The queue is built again from every card when the deck opens or reloads, when
anything but an answer changes the cards (undo, the menu, an edit) or what a build reads (settings, Quiet
mode), at a new study day, and when its mixed stretch (`Queue.main`) runs out or nothing is left to show. So
a card that an answer lets in (a hold released, room a progress gate freed) comes at that build, not at once.
`tests/core/sessionQueue.test.ts` plays sessions both ways and fails on any answer where they differ.
**A build keeps the order the session started in** (`keepSessionOrder`, `src/core/session.ts`): the mix
spaces new cards by how many cards are left, so built from scratch the card on top is a new one only once
fewer reviews remain than new cards (150 reviews came before the first). It keeps each queued card's place,
drops what left, and puts a card that wasn't queued before after the card ahead of it in the built order.

**Today's counts include answers given on every device** (`studiedToday` in `src/core/queue.ts`):
Anki's cards are counted from the kept collection's own per-deck "studied today" counts (`ankiDeckStudied`,
`Deck.Common`), which every device's answers add to (Franki's too, `deckStats.ts`) on the deck they were
given in and every deck above it, so an answer given in a filtered deck on the desktop counts there, as
Anki's limits count it, and not against the card's home deck, which the review log can't tell. Without a
collection, the review log, and Franki-only cards from Franki's table. Counting Franki's table alone
offered new cards already studied in Anki that day. **A card Anki
buried today is held back until the next study day** (`isBuried`, from the card's `mod` when it
was imported); one buried on an earlier day is studied, as Anki unburies at each new day. **Answering
in Franki buries siblings as Anki does** (`siblingsToBury`, by the answered card's own preset's
Burying options), in Franki's tables and in the kept collection in the answer's own transaction
(queue -2), and undo restores them with the answer.

**Counts shown in two places come from one function.** The deck list (`deckRows`) and the review
screen both call `treeQueue`, with input from `queueInput`, so a deck never says "20 new" and then
opens with none. (Anki's own deck list counts a sibling its queue then buries, so with sibling
burying on Franki's list can show fewer than Anki's; the queues match.) A check that
predicts what another code path will do calls that code path's function; don't write a lookalike.
Anything that leaves cards out goes in through `queueInput` too, for both: lookalikes of a word just
seen (`heldCards`, `src/core/lookalikes.ts`) are loaded by `loadHeld` for the deck list and by
`useReviewForms` in Review, and a card held in one but not the other shows a count the deck can't open with.

**Skill cards' reviews sit outside the limits; their new cards share the new limit** (`isSkillNote`, `src/core/skillTag.ts`):
a note tagged `skill` uses no review room, is offered whatever review room is left, adds no review to today's
studied counts (`studiedToday`, `answerCounts`), isn't counted by a progress gate (`inProgressCount`) and isn't
in a deck's `unstudied` count (nor is a card on hold: "Add new words" is offered by that count, and it has to hold only cards that can come up). A *new* skill card takes new room like a word and its first answer counts as
introduced, down the whole path, so a skills subdeck can't offer a language deck more new cards than that
deck's limit. Every
one of those reads `TreeQueueInput.skillCards` (`skillCardIds`), which is required so a new caller has to decide.

**A drill card's longest interval is a week** (`answerParams`, `DRILL_MAX_INTERVAL_DAYS` in `src/core/skillTag.ts`),
whatever its preset says: a drill asks a few questions drawn from many, and the words it draws from grow (a month
learned after the dates card went months out waited that long). It's applied in Franki through the card's params,
not a preset of the Skills subdeck, which also holds the skill's words. It is `GURU_INTERVAL_DAYS` and no shorter, or a
step would never settle and the next never open. Review brings a drill card due further out than that into the week with Set Due Date when it
loads (`drillDueTooFar`): one scheduled before the cap, or answered in Anki. A step a later one of its ladder asks everything of
(`coversEarlier`) is set aside once that one settles (`coverable`, tagged `skill::covered`); after `STOP_SUGGESTED_AFTER`
clean weeks (`cleanWeeks`) Review and Skill cards offer Stop practicing (`skill::stopped`). A step set aside stays
suspended through releasing, holding and a resume, in the app and the MCP alike (`setAsideOf`, `setAsideTags`).
**A drill that is one thing to know has no cap** (`drillCapped`, `src/tools/skills.ts`): a grammar point's card (`src/tools/grammarCards.ts`,
docs/grammar.md step 8) and a frame of one sentence, which FSRS spaces like a word, and which are never offered Stop practicing. **A frame that takes
its word as written asks one sentence** (`drillQuestions`) and is answered like any card, with no marks and no rating outlined; one that asks for a form of the word asks three. Points start in the catalog's order, each once the ones
before it are answered or lack words, frames in course order, one asking a case or tense after its lesson (`releasable`), with words 4 days out (`fitsSentences`). A frame a point asks has no card of its own (`coverable` sets an old one aside,
`uncoverable` gives it back when the point stops asking it). A point's card asks only the point itself: a pattern with a word of its own is a frame.
**A frame's card opens with its lesson while it is new** (`frameLessonHead`, `frameLessonExamples`, `src/tools/frameLesson.ts`; `Drill.lesson`), the way a grammar card does: the pattern with its slot blank, its own `lesson` text, and examples from the deck's words, ended by Got it, which only starts the card. It reopens from Review's menu before the answer and See the lesson after. Being new is the only record of having seen it, so nothing is stored, and it never rates or schedules.

**Tense and verb cards are typed, and their answers are forms practice** (`src/tools/tenseCards.ts`, `verbCards.ts`). A
tense card (one per tense, a ladder by `after`) asks `TENSE_QUESTIONS` forms of the learner's settled verbs, missed forms
first and always one regular one, and waits for `TENSE_MIN_VERBS` verbs with the tense filled in (`tenseMissing`); it keeps
the weekly cap. A verb card (`skill::verb::<note id>`, not a drill step) asks its verb's irregular forms (marked
`<span class="irregular">` in Forms by the MCP) in the tenses its language's tense cards have reached, has no cap, and is
added and released by `useVerbCards` (`planVerbCards`): only in a deck with automatic skill cards and Tenses on, at most
`VERB_CARDS_A_DAY` waiting or started a day, and set aside as `skill::learned` once done (`verbLearned`). Each typed answer
is written as a `PracticeRecord`; the outlined rating is `tenseRating` (an accent slip is Hard), and only the tap rates.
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
(は and が, por and para, preterite and imperfect) waits for none, and a choice that is an English name is a `label`. **Aspect in
the learner's own examples** (`src/tools/aspectExamples.ts`, `ASPECT_OWN_STEPS`, Russian and Polish) is a Which word fits card
whose sentences are the Context lines of their verbs with an AspectPartner, labeled imperfective or perfective, the bold verb
taken out; each question carries its own pair (`ContrastQuestion.set`), and the card waits for `ASPECT_MIN_SENTENCES` of them; Practice's In a sentence offers the same sentences under one chip (`inScope`).

**A progress gate limits a deck's new cards by what's in progress** (`DeckSettings.gateCap`, set on
Deck options): new cards come in only while fewer than the cap are in progress in that deck and its
subdecks, and never more in a day than the gated deck's own daily new limit (`gateBudget`, so
turning a gate on doesn't release the whole cap at once); the daily new limits of decks under it
don't apply, and Custom Study's extra new cards are refused there. **In progress is read from the card's
current FSRS schedule every time, never stored** (`isInProgress`, `src/core/progress.ts`): started,
and not yet a Review scheduled `GURU_INTERVAL_DAYS` (7, WaniKani's Guru interval) or more out. So a
card that drops back under a week (a lapse, a shorter interval) counts again at once. Counting
correct answers instead was tried and dropped: FSRS spaces reviews too fast for "four right in a
row" to track how well a card is known. A gate on a deck above the one
opened still applies, so the review screen loads every card, not just the opened subtree.
`DeckSettings` is the app's own and an import never writes it; `DeckParams` is Anki's and every
import replaces it. A setting the user makes here goes in the first, with two exceptions. **The gate
itself**: for a deck the kept collection has, `gateCap` is kept in the collection (one config value,
`frankiProgressGates`, deck id to cap; `src/anki/progressGates.ts`), so a sync carries it and the
MCP's `set_progress_gate` can set it. Anki keeps the value but never applies it, as Franki's queue
does. `listDeckSettings` applies it over the phone's row without the lock, and `saveDeckSettings`
writes it there under the lock; a deck Anki doesn't have, and a gate saved before this moved, stay
in the phone's row until the next read moves them. **Anki options** (Deck options; `presetService.ts`)
are the Anki preset's own: they're written into the kept collection first, as every deck on that preset and
every device must agree, and sync sends them (`deckConfigJson`). That covers the preset's daily limits,
steps, maximum interval and desired retention, and the rest of Anki's groups (burying, leeches, easy days,
audio and the timer, Auto Advance, display order with the new card order: `savePresetMore`,
`src/core/presetMore.ts`), and each page says which decks the preset reaches. A deck's own Anki limits and
retention (Deck.Normal) still win over the preset's, and This deck only sets them (`saveDeckOwn`); its
own retention reaches its cards alone, not its subdecks', the way a preset's does (below).
**A new retention reaches the cards as Anki's deck options write it** (`applyRetentionChange`,
`src/anki/retentionWrites.ts`, in the preset's own transaction): every studied card of a deck without
its own retention takes the new `dr`, and Save asks, with the count, whether to reschedule ("Reschedule
cards on change"): review cards then get FSRS's interval at the new retention, counted from the last
answer, fuzzed or placed by the rescheduling load balancer (`rescheduleBalancedInterval`, which differs
from an answer's), with a Rescheduled review log row (`src/core/retentionReschedule.ts`). **Each card's
memory state is worked out again from its review log, as Anki does** (`memoryStateFromLog`,
`src/core/memoryReplay.ts`: rslib's `reviews_for_fsrs`, then fsrs-rs in f32, held to
`memory-vectors.json`), so a deck moved to a preset with other weights (Presets: choose, New, Use for
subdecks, Remove; `src/anki/presetEdits.ts`, held to `preset-vectors.json`) has its cards' states as Anki
would make them; a log FSRS can't read leaves the card with none. **Collection-wide preferences**
(Settings, Decks and cards, Scheduling: the day start, learn ahead, the time limit, how limits add up, the
load balancer) are written into the collection's config (`saveCollectionPrefs`,
`src/anki/collectionPrefsService.ts`) and into `CollectionSettings` at once.

**A Russian or Polish aspect pair starts on the same day** (`aspectPartners`, `groupPartners`, `src/core/aspectPairs.ts`): two
verb notes that name each other in AspectPartner are partners, and in `treeQueue` a new card whose partner's card of the same
kind is also new brings it in, beside it, in the place of the lowest-priority new card that isn't half of a pair, so the daily
limit usually holds. When every card gathered is half of a pair, the partner goes one over the limit rather than start
a day apart (the owner's choice, 25 November 2026). It changes only which new cards
are offered and where they sit, never a schedule: after the first answer the two cards are scheduled independently. It enters
through `queueInput` (`partnerOf`), so the deck list and the review screen agree.

**A daily goal sets a deck's new cards, never its reviews** (`DeckSettings.dailyGoal`, Deck options;
`src/core/dailyGoal.ts`): once each study day (`useDailyGoals`, or at once when the goal changes) the deck is
played forward `GOAL_DAYS` with the Stats forecast at candidate values, and the largest daily new card limit that
keeps every day at or under the goal is set: the deck's own limit (Anki's "This deck", `saveDeckNewLimit`, so the
other decks on its preset keep theirs), or Deck options' own limit for a deck with no preset (`goalTarget`). A goal
the scheduled reviews already exceed sets new cards to none (`over`). **A goal and a progress gate are never on
together**: turning one on turns the other off (`DeckOptions` toggle, `DeckDailyGoal`), the MCP refuses a gate on a
goal deck, and a deck that had both is settled when it is next tuned or opened (`withoutGateUnderGoal`, which drops
the gate's cap and the tuning worked out for it). **A retune never raises the day's new cards** (`neverRaisedToday`): answers
already given aren't in the load, so finishing the reviews and then retuning would offer another new card; a lower value applies at once, a higher one waits for the next study day. The goal is kept in the collection like the gate
(`frankiDailyGoals`, `src/anki/dailyGoals.ts`); the day's result is the phone's own (`goalTuned`). While a goal is
on, Deck options shows the value it sets rather than offering it. Turning it off puts back the value its first
tuning replaced (`goalReplaced`, `goalTurnedOff`), kept in the collection beside the goal (`frankiGoalReplaced`) so
whichever device turns it off has the value from before the goal, not one another device's tuning set.
**A goal counts cards or minutes** (`DeckSettings.goalUnit`, `GoalUnit`; Deck options' Cards / Minutes control). A minutes
goal prices each forecast day by the deck's own times (`goalSeconds`): the new cards started that day at the seconds a new
card takes in all (its learning answers added up), everything else at the seconds a review takes, from the last 30 days'
review log (`answerTimes`; an answer with no time is left out). A review is timed per card per study day, its relearning
answers added in, since a forecast day counts a card once; skill cards are timed apart from words (`deckSeconds`), a drill
taking several times as long and being too few to move a shared average. A deck with under `MIN_TIMED_REVIEWS` timed reviews or
`MIN_TIMED_NEW_CARDS` timed new cards takes the whole collection's average for that kind, then a default, and Deck options
says which (`GoalSeconds.borrowed`, `guessed`), since a guess shown as a measurement is a number the learner can't trace.
Reviews are still never limited. A minutes goal is kept under its own config value (`frankiDailyGoalMinutes`), never as a
unit beside the card count, so an older app or MCP that reads only `frankiDailyGoals` can't take 20 minutes for 20 cards;
`setAnkiDailyGoal` writes one and clears the other. Changing the unit starts the goal at that unit's default (a number
typed for cards means nothing in minutes) and tunes again at once (`tunedToday` compares the unit).
**A goal says when the deck's review limit is what holds new cards back** (`GoalResult.reviewLimit`, `heldByReviewLimit`): new
cards count toward it, so Anki's 200 can stop a goal long before its minutes do. The month is played again at the limit the goal
has time for, and it's said only when new cards would start at least `WORTH_RAISING` sooner. Its button (`raiseReviewLimit`) raises
the limit for this deck only and tunes again as one change (`raiseReviewLimitRecorded`): both write the deck's row, so a tuning
recorded apart would make Undo refuse the raise.
**A goal holds every day to it, or their average** (`DeckSettings.goalFit`, `GoalFit`; Deck options' Every day / On average
control). The search is the same and only the figure compared with the goal changes (`goalLoad`: the busiest of the `GOAL_DAYS`
days, or their mean). The mean is taken only while new cards are coming in (`averagedDays`: up to the last day starting half as
many as the busiest, at least `MIN_AVERAGED_DAYS`): averaged over the whole window, a deck about to run out of new cards went
far over its goal until it did, the empty days after making up the difference. Every day is the default, so no day of the month runs over, but one lumpy day can hold a deck to a few new
cards while a typical day is far under the goal; On average gives that room back, and some days then run over, since reviews are
never held back. The average is marked in its own config value (`frankiDailyGoalAverage`, deck id to 1; `dailyGoalAverageDecks`),
so an older app or MCP that doesn't read it keeps the stricter goal, never a looser one, and `saveDeckSettings` writes it with the
goal. Changing it tunes again at once (`tunedToday` compares the fit), and the MCP reports it as `fit`. The time budget has the same
choice for its total (`TimeBudget.fit`, kept as `"fit": "average"` in `frankiTimeBudget`, left out for every day; it is in
`budgetKey`, so changing it retunes every deck), and a deck in the budget has no fit of its own.
**The daily time budget is one total of minutes across decks** (`src/core/timeBudget.ts`; Settings, Decks and cards, Daily time
budget; Deck options' Shared choice). A deck in it (`DeckSettings.budgetWeight`, 1, 2 or 4: Less, Normal, More) has no goal or gate
of its own. Every deck is played forward alone, as a minutes goal does, and one search finds the largest `lambda` for which the decks
together stay at or under the total on every day, each deck getting `lambda * weight / secondsPerNewCard` new cards a day: a weight is
a share of the new card *time*, so a deck whose cards take longer gets fewer of them. Reviews come first and are never held back; if
they alone go over the total on some day (`over`) no deck in the budget gets new cards. A tuning is stamped with a key for the whole
budget (`budgetKey`: the total and every weight), so a change to any of them retunes every deck (`budgetTunedToday`, `useTimeBudget`).
The total and the weights are one collection config value (`frankiTimeBudget`, `src/anki/timeBudget.ts`), written whole by
`changeAnkiTimeBudget`; only a deck in the Anki collection can join (`goalTarget` `anki`), and a deck and its subdeck can't both
(`budgetCandidates`), or the same cards would be counted twice. The MCP reads it too and counts a deck in the budget as a goal deck.

**A language being maintained takes no new cards** (`src/core/maintaining.ts`, Settings, Languages; the owner's choice from a
mock, 22 December 2026): no new cards or new skill cards in any deck of that language, its subdecks included, while reviews go on.
It enters through `queueInput`'s required `maintained` (0 in place of the daily limit, and past a gate), so the deck list, Review
and the forecast agree. **The deck's own limit, goal and gate are never written for it**, so Learning gives back what was there:
wherever a limit is set the screen says `NEW_WHILE_MAINTAINING`, a deck in the time budget gets none and its share goes to the
others (`budgetKey` holds which are maintained), and tuning skips the deck. A Custom Study limit for today and a running cram's words still come, being asked for. It is
kept by language in the collection (`frankiMaintaining`, `src/anki/maintaining.ts`), which Anki keeps and never applies, and the
MCP's hourly skill cards read it. Every language starts as Learning. Today's plan brings its easy text (`architecture.md`, Today's plan).

**Vacation mode changes what's offered, never a schedule** (`src/core/vacation.ts`, Settings, Vacation mode): Light scales
each deck's daily limits (new cards to a count, reviews to a share) and puts reviews likeliest-remembered first
(`retrievabilityDescending`, as catching up after one does; the owner's choice, 28 November 2026); Paused offers nothing. It enters through `queueInput`, so the deck list and
the review screen agree, and the setting is the phone's own (Keychain), never written to Anki. Nothing
shifts a due date or adds a review: FSRS must see the real time since each review. After it ends nothing
of its own applies. **While a review from an earlier study day waits, reviews come likeliest-remembered first**
(`isBehind`, `src/core/order.ts`; the owner's choice, 21 November 2026), after a vacation or any days away, so what a
session doesn't reach is what was already slipping; the preset's review order returns once nothing older than today waits.
**A new reverse or audio card waits for its word to be recognized** (`heldReverseCards`, `src/core/reverseHold.ts`): left out of
the queue, through `held`, until the note's forward card is a review scheduled `waitDays` or more out (a relearning card isn't).
Each deck sets the wait for reverse cards (`reverseWaitDays`, default 7, the progress gate's line) and for listening cards
(`audioWaitDays`, default 3, since hearing a word is recognition) on Deck options, inherited by subdecks (`waitSettings`);
0 turns a wait off. Nothing is written, so Anki still offers the card, and Deck counts says how many wait (`waitingForWord`).
**A word in a series waits for the one before it** (`heldSeriesCards`, `src/core/seriesHold.ts`): months, the days of the week (Monday first),
the numbers (one to ten, the teens, the tens, a hundred, the hundreds, a thousand) and the ordinals are learned in their own order,
since frequency tiers and new-card positions order them by how common each word is ("eighty" and "eight hundred" came before "seventy").
The series are the skills' own word tables (`WORD_SETS` labels in `src/tools/skillWords.ts`), so there is one list of what comes
after what. A number drill waits for four in five of its set to settle and all of it to be started (`mostOf`, there). A new card of a word with nothing started is held while an earlier word of its series is still unstarted in the same
top-level deck and language, which leaves the earliest one in, and the next once it's started, from the queue's next build (above).
A word not in the deck, suspended, retired or with no forward card never blocks, so suspending a word skips it. It enters through
`held` like the other holds, in `loadHeld` and Review alike, and Deck counts shows what waits (`waitingForSeries`). It has no setting.

**Once released, a word's new reverse and listening cards are gathered first** (`releasedReverseCards`, `RELEASED_FIRST_PERCENT`
in `src/core/priority.ts`; `TreeQueueInput.releasedFirst`): after Tagged cards first and ahead of every other new card, up to
half of the day's new room, whatever the gather order or the tier a word sits in. Otherwise a started word's second card waits
behind every new word in the earlier tiers when the daily limit is small. Those past the cap come after every other new card,
so a backlog of them can't use every slot. Reviews and the mix are untouched. **Before them, up to `DRILLS_FIRST_PERCENT` (30%) of the room goes to
grammar and sentence cards never answered** (`newDrillCards`, `TreeQueueInput.drillsFirst`), which otherwise waited weeks behind
the course's words. Tagged cards, the skills' words (25%) and the course's words are each a group with its own share
(`Boosts`): merged into one, the numbers took the course's room for weeks. Suggested words is offered by words left to start too
(`DeckRow.unstarted`), since a backlog of second cards hides that the words ran out.

**A cram moves due dates by itself, and only ever earlier** (`src/core/cram.ts`, Practice,
Cram): until a running cram's day, a review of one of its words (or a day-long learning step) isn't
put off past the day before it (`capTarget`; tomorrow for a cram tomorrow), so a word that lapses in
its last review is seen again before the day. Review
passes `capDays` to `review`, which shortens the interval after fuzz and balancing (so the buttons,
the stored interval and the revlog agree), and `capCramCards` moves reviews already scheduled later
with Set Due Date (memory state kept, a Manual revlog entry, as Anki writes; one at a time, and
never a review with no last answer, whose memory state Set Due Date would make up). FSRS still sees the
real time between reviews; it just gets one sooner. A cram's practice (any time, as often as wanted)
is never a rating: its Missed it / Got it stay in the cram (`cramRound.ts` imports nothing that
schedules, `tests/core/cramRound.test.ts`). **A cram's new words come first and are on top of the
limit** (`cramNewCards`, `TreeQueueInput.cramNew`, required on `queueInput`): the first card of each
unseen word is gathered ahead of every other new card and past the deck's daily limit, paced over the
days left to introduce them (the day before the cram, so a word has a review before the day; a cram a
day or two out takes them all now) and at most `CRAM_NEW_MAX_PER_DAY`. The cram's cards started today
come off the count of new cards studied (`introducedTodayCards`), so they use none of the limit; a
progress gate refuses them, as it does Custom Study's. The deck list and Review both pass it, a forecast passes
`undefined`. **A word stops counting as solid after `SOLID_FRESH_DAYS` study days** (`practiceProgress`
takes a clock), which a cram a couple of days out never sees: it is what gives a cram further out a
refresher round before the day. **A cram with talking points tags its lines' words that aren't known yet** (`lineWordsToTag`, `src/core/cramLines.ts`, when its page
opens), so those get the cap and the new-card pacing above; a known word of a line isn't tagged, or its review would come
sooner for nothing. Its practice is by line, and Missed it / Got it are no more a rating there than for a word. **A new note joins only running crams in its own
language** (`runningCramTags`, the note editor and Approve all), or a batch approved in one
language lands in every running cram.

**A mini cram is practice, never a rating** (`src/core/miniCram.ts`, `useMiniCram`, Review's "Cram this card"):
a card marked during a review comes back three more times in that session (after about 3, 7 and 12
other cards, held in memory only). Its own answer reaches FSRS once, as always; a return is Missed it /
Got it, which write no review row, change no counts and aren't in undo, and a real answer to a marked
card (a learning step coming due) counts as a return unless it was Again. Nothing in the module may
import what schedules (`tests/core/miniCram.test.ts`).
WaniKani's review has the same toggle (`WaniKaniReview.tsx`, keyed by assignment): a return asks the
question the item was last asked, nothing is sent to WaniKani, and it isn't in undo.

**Undo restores the card as it was and deletes the review row** (`AnswerRecord` in
`src/core/session.ts`), and today's counts go back down by the same rule they went up
(`bumpStudied`). The undone card is shown next. As in Anki, undo stops at the last sync: a synced
answer is already in the server's history (`undoAnkiAnswer` refuses it, under `lockAnki`).
**The menu's bury, suspend, flag, Set Due Date and Forget join the same Undo** (`CardAction`, `nextUndo`):
the latest thing done comes off first, whichever kind, as in Anki. Undo puts the card rows back
exactly (mod and usn too), deletes the Manual review log row and restores `nextPos`
(`src/anki/cardUndo.ts`), and is refused once a sync has given those rows the server's usn.

**Producing an answer is practice, never a rating.** Type it on a reverse card and the hook asked
on a new word's first answer (`src/core/activeRecall.ts`), Similar words (`src/tools/mixups.ts`)
Sentences, and what Claude checks (Sentences,
Situations: `server/reader/.../production.py`, `situations.py`) compare what was typed
(`src/core/typedCompare.ts`) or correct it, but leave the rating to the learner: nothing feeds FSRS
but the answer button pressed (or a rating chosen ahead: Grade now, and Auto Advance's Again, Hard or Good,
which the learner sets in the preset and turns on for the session, `useAutoAdvance.ts`, as Anki does). A spoken answer is compared as typing is, the recognizer's guess closest
to the answer taken (`bestHeard`), since telling homophones apart is the recognizer's job; the phone
hears what was said, not how. A word typed with letters wrong outlines Again (`typedMiss`), as a skill
drill outlines its rating: Hard on a word that wasn't produced counts as remembered. A spoken one does only when
even the closest guess shares under a third of the word's letters (`spokenMiss`; the owner's choice, 28 November 2026),
since the recognizer mishears a word said right. Typed or said right outlines Good (`producedRight`); a wrong accent or tone alone
outlines nothing. **A card that shows the English asks for the word first** (Settings, Answer before you see it; `ReviewAsk.tsx`):
Say it or Type it is the main button and Show answer a quieter one, and a spoken answer shows the back by itself, never a rating.

**A miss reason is a reminder, never an input to scheduling.** Again's menu (`src/core/misses.ts`)
saves what went wrong in the answer's own review row (`ReviewLogEntry.miss`), which is why undo
takes it back with the answer. The "Last time" line is read from those rows each time, never
stored. Nothing in `src/core/scheduler.ts` or the queue may read it, and it isn't written into the
Anki collection. **A missed sense is a miss reason kept with any rating** (`src/core/senseMarks.ts`):
on an answer that shows a numbered Meaning, the senses tapped as missed go in the same column
(`sense:2`), and the next front says one was missed, never which, read from the card's latest answer.
With a sense marked Again is outlined, and the rating is still the learner's tap.

**A confused-word link is practice, never an input to scheduling.** Words linked as mixed up
(`src/core/confusedPairs.ts`, the `confused_pairs` table) are shown on the answer side and asked in
Similar words. Nothing in `src/core/scheduler.ts`, the queue or the lookalike hold may read them, and
they aren't written into the Anki collection.

## WaniKani offline

Moved out of `CLAUDE.md`'s Data flow, verbatim. WaniKani keeps an offline copy of what's up (`offline.ts`: reviews, lessons,
subjects, synonyms, and recordings as files), made each time WaniKani is reached, so a session can be studied with no
connection: its answers go to the outbox and are sent later, and the copy leaves out items answered since it was made.
