# Architecture decisions

Decisions made after `brief.md` was written, with the reason for each. Where this file and the
brief disagree, this file is newer.

Read & Listen was its own app (fdsimms/ailing) until 11 November 2026, when the owner decided to
bring it into Franki and retire that app: its server is `server/reader/`, and its screens are
Franki's (Client, below).

## Kept from the brief

- **Python server.** Milestone 3's Spanish needs lemma matching, and the good tools for that are
  Python. PyThaiNLP alone would not justify it.
- **SQLite.** One user, light writes, one machine.
- **One gateway to Anki, with a 45-second timeout on every read** (`gateway.py`). The brief's
  reason was a tunnel that hung; a sync server that stops answering would hang the same way.

## Anki access

- **A sync client of Franki's own Anki sync server** (11 November 2026, replacing AnkiMCP). The
  reader keeps its own copy of the collection (`READER_ANKI_DIR`) and syncs it through Anki's own
  engine, the `anki` package, before each snapshot, like the MCP (server/mcp). It never changes the
  collection, so when the server asks for a full sync it always takes the server's copy, and a read
  leaves nothing to send (`tests/test_collection.py` checks). No media is synced.
- The snapshot is read straight from that copy (`collection.py`): the notes the language's query
  finds, Entry and Meaning from each Omnilanguage note (other note types are skipped), and each
  card's type, interval and whether it's due (`is:due`).
- **Why it changed.** The owner's devices moved from AnkiWeb to Franki's sync server, so the
  desktop Anki on the droplet that AnkiMCP read was no longer the record. Reading the sync server
  also drops the Caddy bearer-token proxy on the droplet, the AnkiMCP tunnel and the
  `docs/anki-spike.md` shapes (that doc and the proxy stay in the ailing repo).
- It signs in with the sync server's own user (`ANKI_USER`, `ANKI_PASSWORD`), over the compose
  network (`http://anki:8080/`), so nothing about Anki is exposed that wasn't already.

## Client

- **Part of Franki** (11 November 2026, by the owner's decision; before that its own Expo app,
  chosen on 19 October 2026 over the brief's home-screen web app). The logic is in `src/reader/`
  (tested with vitest, like the rest of Franki), the screens are in `src/ui/reader/`, built from Franki's kit and theme.
- **Off until it's turned on** in Settings, Reading and listening, with the passphrase: Franki's rule for
  anything that uses the network besides sync. The server's address isn't asked for: it's the sync
  server's plus `/reader` (`readerAddress`), so Read & Listen needs sync set up first. Once on, the
  deck list shows a Read & Listen row.
- **Background audio** (`UIBackgroundModes: audio`, from `expo-audio`'s plugin), so listening keeps
  going with the screen locked or in another app. The reader turns it on while it's open and off on
  the way out, so card audio in Review is unchanged. Turning it on needed a new build of the app.
- Screens (topics, reader, past texts, marked words, grammar, settings) are routes in `src/app/`
  (Expo Router), like the rest of Franki, and their sign-in state is `useReader`
  (`src/ui/useReader.ts`), which `src/ui/AppContext.tsx` calls in one line. The reader shows the
  server's word split as tappable words: a tap shows the gloss, and marking a word unknown is a
  second tap inside the gloss, so looking up a half-known word doesn't also flag it.
- Each line has a "Show translation" link under its words that shows that line's English alone (tap the English to hide it), so checking one line doesn't
  give away the rest. "Show English" still shows them all.
- **Explain** (12 November 2026, by the owner's decision). Each line has a third round button that
  opens Claude's note on that line's grammar and vocabulary under it: a few points, each a phrase
  from the line and what to know about it, in plain English. "Explain more simply" asks for a plainer
  version. Asked only on the tap (`POST /api/texts/{id}/lines/{n}/explain`, `explain.py`), with the
  line and the whole text (as for a phrase, below: the prompt says to use it only where it sharpens
  a point; it was the lines around it until 15 November 2026), and kept per line and per version in `explanations`, so opening a
  line again or rereading a past text costs nothing. It only shows text: nothing is graded or added
  to the deck. Each call's cost is kept with it and reported under `explanations` in `/api/costs`,
  apart from the texts' figures. A per-word explanation was left out for now (a free-form question
  is asked about a selected phrase, below).
  **Explain is in English** (16 November 2026: the prompts say so outright, since a Russian line got Russian notes). Settings,
  Reading and listening, Explain in the language (off by default) asks for the notes in the language being read, in simple words, for practice;
  a phrase's meaning and literal stay English. The app sends `in_language`; the answer is kept under its own version
  (`simple` 1, `in_language` 2, both 3), so neither overwrites the other.
  Under the explanation, the grammar points the finders find in the line show as chips that can be
  set to Practice, Know it or Don't know it there (docs/grammar.md, step 3).
- **Explain a phrase** (12 November 2026, by the owner's decision, for idioms and set phrases like
  "ya lo sé"). Hold a word and drag to the phrase's last word (13 November 2026, by the owner's
  request; `usePhraseDrag.ts`): the hold starts it, so a quick swipe still scrolls, and the text's
  scrolling is off until the finger lifts; held and let go on the same word, it's a tap. (A word's
  gloss used to have a "Select a phrase" button; 18 November 2026, by the owner's decision, it was taken
  out of the popover.) The phrase is drawn as one band and Claude's note on it opens in a popup beside
  the phrase (on whichever side has more room, its height capped, the notes scrolling): what it means there, then a few points on its parts (a set expression, how the words combine,
  tone), with "Explain more simply". A phrase stays within one line, so the server can check it's
  there. The request carries the whole text (title, every line numbered with its speaker and English,
  the selected one marked; about 0.1 cent more than five neighbouring lines), and the prompt says to
  use it only where it sharpens the meaning (what "one thing" points to), never to retell the text.
  A long text sends the `CONTEXT_REACH` (30) lines either side of the selection instead, numbered as
  in the text (`explain.whole_text`), so one tap in a podcast transcript doesn't pay for the episode.
  The same hold-and-drag works in Watch, on a video's or an episode's lines (8 December 2026, by the
  owner's request), with the same popup, questions and Add to deck; the line playing isn't scrolled
  into view while a phrase is held or explained.
  The app sends the phrase as it appears (the pieces joined, spaces
  and punctuation included, `src/reader/phrase.ts`), and the server refuses one that isn't in the
  line. Asked only on the tap (`POST /api/texts/{id}/lines/{n}/phrase`, `explain.py`) and kept per
  phrase and version in `phrase_explanations`; its cost counts under `explanations` in
  `/api/costs`. **Add to deck** on the note opens the note editor with the phrase and its meaning
  in the language's deck, the same approval step and daily limit as a marked word (`mining.ts`),
  and only for a text in the language being read.
- **Ask about a phrase** (18 November 2026, by the owner's request; the owner picked the field
  inside the popup from a mock over a separate chat sheet). The phrase popup has an "Ask a question"
  button that opens a field under the explanation; the keyboard's Send or the arrow sends the
  question and Claude's answer stacks under the explanation, so follow-ups stay in context. While
  the field is open the popup moves to the top and takes what the keyboard leaves
  (`popupSpace`, `src/reader/phrase.ts`). `POST /api/texts/{id}/lines/{n}/ask` (`ask_phrase.py`,
  modeled on Ask Claude about a card) takes the phrase, as for Explain a phrase, and the
  conversation so far, and answers with Haiku given the line, its English and the whole text,
  which the prompt says to use only where it sharpens the answer. The answer is English, or the
  language being read with Explain in the language on. Questions are asked only when sent and are not graded or added to the deck.
  The conversation is kept on the server per phrase for 2 hours after its last answer
  (`phrase_chats`, `store.PHRASE_CHAT_TTL`; 19 November 2026, by the owner's request after a
  swipe away lost one, who wanted the time kept short), so reopening the popup on that phrase
  shows it again (`GET /api/texts/{id}/lines/{n}/ask?phrase=`); expired rows are deleted on the
  next save. Each call
  is kept in `call_costs` (feature `ask_phrase`) and counts under `explanations` in `/api/costs`.
  There are no starter questions. The popup needs the server for its explanation, so with no
  connection the Ask button isn't shown.
  **Ask Claude on a word's gloss** (3 December 2026, by the owner's request; option A of a mock):
  every tapped word's gloss has an Ask Claude row that closes the gloss and opens this same popup
  on that one word (`PhraseExplanation`'s `askFirst`), question field ready. It is left out offline,
  in listen-only mode and for a word that isn't in the text's lines (Last time's).
- **Register and naturalness** (13 November 2026, by the owner's decision). Texts are written by a
  model, and a line that is grammatical but stiff passes every check in code, so two things show how
  a line is said, and neither grades or adds anything. (1) Each line carries a **register** chip
  (casual, neutral, formal or slang) at the end of its buttons. The generator asks for it with the
  line (`Line.register`, `REGISTERS`, `generator.py`), so it costs no extra call and is kept in the
  text's `lines`; a text written before it, or an answer outside the list, shows no chip
  (`src/ui/reader/RegisterChip.tsx`). (2) **Does this sound natural?** in a line's explanation was
  removed on 30 November 2026 (the owner's decision after an audit found it unused for 30 days;
  issue #1111 records what it did): it was Claude judging a line Claude wrote, a call each tap. Its
  route (`POST /api/texts/{id}/lines/{n}/natural`) and prompt are gone, and the server no longer
  creates or reads the `naturalness` table, so an older database keeps its rows unread. Tried and
  left out before that: coloring the chip when it disagrees with the situation.
- **Register on words and phrases** (17 November 2026, by the owner's decision after a mock). A
  phrase explanation carries `register` (one of the four, or "" when the model isn't sure) and a
  one-sentence `register_note`, shown as a **Register** line (`explain.py`; answers kept before it
  have none). A word's popup shows the same chip beside its title: the deck note's own Register field
  first (`lexicon.normalize_register` maps neutral, formal, informal or colloquial or casual, slang;
  "vulgar", "literary" and the like show no chip rather than a wrong one; kept in `lexicon.register`,
  read with the snapshot), else the one the meanings pass gave the word in its line
  (`texts.registers`, asked in the same call as the meaning, so no extra call). Words glossed by the
  text's writer (off the list) have no chip, and a text whose meanings were asked before this keeps
  none for them. Card example sentences and recaps show none. It only shows text, like the line chip.
- **Check what you understood** (13 November 2026, the owner chose from a mock). After Done, the end
  view offers a few multiple-choice questions, one at a time, each marked at once
  with the line that answers it (its words, English and audio). Three kinds, built when Done is
  tapped (`src/reader/check.ts`, pure and tested; `src/ui/reader/ReaderCheck.tsx`): up to two about what
  happens, then one line to recognize by ear (two when there are none about what happens), then up to
  two words (marked unknown first, then looked up, then the practice words). A line heard is offered
  with the same speaker's other lines as the wrong choices, and the other speaker's only when there
  aren't enough (13 November 2026), so in a dialogue the voice alone doesn't rule choices out. The questions about
  what happens are Claude's, in the text's language with an English toggle (kept in the reader's
  prefs), written once the text passes its checks in one call (`comprehension.py`) and kept on the
  text (`texts.questions`); the code keeps a question only if its line exists, its four choices
  differ in both languages, and it uses at most one word that is neither known nor in the text, and a
  failed call leaves the text without them. **Since 18 December 2026 a question must also stand up to
  being answered** (the owner's choice, after a story's questions marked "to pay for the ticket" as
  why James stays, the line's next sentence, and offered a father to a story that had only a mother):
  the right answer uses a word of its line and each wrong one a word of the text, beyond the
  question's own words; a "why" is asked only where a line gives the reason in so many words; and
  Haiku answers the questions that passed twice (`claude_check`), with the text and without it,
  their choices shuffled, after the editor has corrected them ("An editor reads every text"). Only those it answers as marked with the text and can't answer without it
  are kept (`confirmed`); five are asked for so a dropped one leaves enough. A failed check keeps the
  questions the code passed. Three are kept, and this check asks two of them. Their cost is `questions` in `/api/costs`. The listening
  and word questions are built from the text's own lines, audio and glosses, so they cost nothing.
  The score (right of those answered, "I don't know" counting as wrong) is logged with the reading
  (`check_right`, `check_asked`) and shown in Progress. **Only the questions about what happens and
  by ear are logged** (13 November 2026, `loggedScore`): the word questions ask about words marked
  unknown or looked up, which were off the list, so missing them is expected and two misses in a
  small check made texts easier. They are still asked and marked, and the end view's "right on this
  text" counts them; the app leaves them out of what it sends, so the server and its API are
  unchanged (readings before this counted them). A text with fewer than three questions that count (no
  questions about what happens, or one) adds too little, and the check's offer then doesn't say a
  low score makes new texts a level easier. **Poor scores on two texts in a row make new texts a
  level easier** (the owner's choice, changed 15 November 2026 from one text: three answers are mostly
  noise, so the server steers on this text's answers and those of the last text that had a check,
  within 7 days, taken together, `engine.record_reading` and `store.previous_check`): under 60% right
  of at least six between them steps the language's text difficulty one level easier (Harder to
  Standard, Standard to Easier; `difficulty.after_reading`, below). A text counts toward the next
  one's check too, unless a step came between: the last text counts only when it was written at
  the level the language is at now (22 November 2026, the owner), so the answers that made one step
  can't make the next. **High scores step a level harder the same way** (21 November 2026, the owner: 90% or more right of the same answers, `CHECK_HIGH`; Easier to Standard, Standard to Harder), so a step easier doesn't stay for good. Before that a good score changed nothing, and nothing stepped back: only the Text difficulty
  setting does. Nothing is graded or added to the deck. Not done:
  the check on a past text read again (its reading isn't logged), and questions for texts written
  before it.
- **Use the lines yourself** was removed on 2 December 2026 (the owner's decision: they never expected to use it). It was a card in the end view, under the check, with two rounds over the text's own lines: **Say it back** (a line's English to say or type in the language) and **Write what you hear** (a line played to type). The round it ran, with a missed line coming back at the end, is still `src/reader/lineDrill.ts`, which Sentences uses.
- **Listen only** (brief, design principle 6). The end view offers to play a finished text again with
  the Thai hidden (until 15 November 2026 only once it was rated "About right", and the rating is
  gone: below); the lines show who's speaking instead, and "Show the text" brings the words back. The
  reading is then logged with `listen_only` true. A text already read can be played this way too:
  Listen again, below.
  Removed from the end view on 19 November 2026, by the owner: its Listen without the text button
  (the header's remains), Write episode N and Next: title. The end view ends with one button, Back to
  Read & Listen, which still logs the text as read; the story's next episode is written from that, as
  from any other way of leaving. Play all still moves on by itself.
- While audio plays, the text scrolls to keep the line being spoken in view.
- **Repeat line** in the player plays the current line again, for shadowing. One chip steps through
  Off, 2×, 3×, 5× and ∞ (a count is the line's total plays; ∞ goes until turned off). The count isn't
  kept: it starts at Off each time a text opens, and a line started fresh (Play, a skip, a line's own
  replay button) begins its count again.
- **Loop text and Start over** (19 November 2026, the owner: the repeat button was assumed to loop
  the whole story). Loop text, beside Repeat line, plays the text again from its first line each time
  the last one ends (`nextLine`'s `loop`, `wrapsToStart`), and combines with Repeat line (each line
  its count, then round again). Start over, beside Play, plays from the first line with audio, at
  any time. Neither is kept: both start Off, like the repeat count. **Only the first pass counts**:
  the first time round ends it is the text played through (a listen-only past text counts as heard
  again), but with Loop text on Play all stays on this text instead of moving to the next shelf text,
  and later passes count nothing, so looping can't pad the Listen again schedule. The mini-player
  carries the loop on when the reader closes (`Handoff.loop`), but passes over a line with no sound
  rather than around to the first. The three icons are drawn (`PlayerIcons.tsx`), since SF Symbols
  have no pair that tells one line from the whole text.
- **Record yourself** in the player, beside Repeat line, records the line playing or last played
  ("Record line 2"), pausing playback; Stop (or 30 seconds) ends the take and plays it back. Yours
  replays it, Compare plays the line as it was played and then the take, either stops while it plays, and
  the line's own buttons replay the native line. One take at a time, for that line
  only: moving to another line or closing the text deletes it, and it's never sent to the server.
- **A take plays as loud as the recording it's compared with** (23 December 2026, the owner: at full volume theirs could
  barely be heard). Two causes. iOS turns off the microphone's own boost in its measurement mode, which the speech
  recognizer's package asks for unless told otherwise, so every take from Answer by speaking and Situations was made
  without it (`useSpokenAnswer` now asks for the default mode). And a voice at arm's length is far under a
  recording mastered to -16 LUFS, so a copy raised to that is what plays, an audio lesson's turns included (`src/core/takeLevel.ts`, `src/ui/levelTake.ts`), by
  at most 36 dB so a silent room isn't turned up. Not yet measured on a phone.
- **Past texts**: texts read to the end, newest first (the last 50), opened in the same reader to
  read or listen to again. Reading one again isn't logged: the log is one row per text, and a reread
  shouldn't count toward the exit check or move difficulty. So there's no Done or rating, and words
  can be looked up but not marked unknown. Any past text with audio can be played listen-only, whatever
  it was rated (15 November 2026, below); each row also has a headphones button that plays it that way
  without opening it to read.
- **Listen again** (15 November 2026, the owner chose from a mock). Hearing a text again a few days
  later, with the words hidden, is the spaced, repeated listening the research supports, and by then
  it's easy to follow, so the listen-only gate (rated "About right") is lifted for a text already read.
  The Hear again card on Listen (Lessons) and its Hear texts again setting were removed (8 December 2026, the owner's); the
  server's `relisten.py`, `GET /api/relisten` and the `listenAgain` pref went with it. A finished text is picked from Past texts to hear
  again, and `POST /api/texts/{id}/listen` still counts it. What follows describes how the card worked.
  **How often is a setting, Hear texts again** (15 November 2026, the owner's: reading a new episode
  every day, three more listens each is a daily pile, and the research gives 3 to 4 passes for
  drilling one passage, not for every text, while words are learned across many different texts):
  **Once** (the default; 3 study days after it was read), **Three times** (1, 4 and 10 days) or
  **Never**. The app sends it as `listens`, and a single listen comes a few days on, not the next
  day, since the gap should grow with how long it's to be remembered. A text heard as many times as
  the setting wants is done, so changing it later doesn't bring old texts back. Play runs them one after
  another in listen-only (the reader's `past` source with `listen`: the texts still to come, so the
  Back button returns to the shelf). A text played through to its last line with its words hidden, from
  the card, a Past texts button or the text's own Listen without the text, is counted
  (`POST /api/texts/{id}/listen`, the `listens` table); that's all it does. **It is not a reading:**
  nothing is logged to `readings`, no rating, no check, no difficulty change, no coverage figures, and
  nothing grades a card (`tests/reader/noGrading.test.ts`). Not now hides the card until the shelf is
  opened again; a listen cut short isn't counted, so the text is offered again.
- **Listen before reading** (15 November 2026, the owner's idea, a setting in Settings, Reading and listening,
  Listening; off by default). A new text opens with its words hidden, as in Listen only, and the words
  appear once every line with audio has played to its end (`src/reader/listenFirst.ts`: the lines
  heard are tracked per text, so playing them one at a time works too, and a line with no sound isn't
  waited for). The reasoning: hearing a text before reading it is listening practice with no
  spelling to lean on, and the words then show whether it was understood, which is feedback. It is
  hard at the lowest coverage target, 95%, which is what the listening research asks for, so it's
  opt-in and **Show the text now** skips the wait (it is also the way out when a text's audio won't
  play). It applies only to a new text: a past text has its own Listen without the text, and Play all
  is unchanged. **It isn't listen-only in the log:** the reading is logged as an ordinary reading
  (`listen_only` false), since the words are read once they appear. **The time before they appear is listening
  time** (`listened_seconds`, 23 December 2026), in the week's time and in Your level's reading speed, which leaves it out: it had
  all counted as reading, so an hour heard this way showed as no listening and a slow reader. One whose Done is tapped while the words are still hidden was
  only listened to, and is logged so. Lookups can only happen after
  the words show, so effective coverage (`recognition.py`) reflects words met after hearing them.
  **Listen twice first** (15 November 2026, a second switch shown with the first, off by default):
  the words wait for every line to play twice (`listensNeeded`, `allHeard` counts each line's plays), the
  usual "double play" for listening practice. The gate's text says "twice", and a line replayed on
  its own or by Repeat line counts each play, so the second listen need not be a second pass from
  the top. Show the text now still skips it. These listens are part of the first reading: they
  don't count toward the 1, 4 and 10 day Listen again schedule, which starts the day after.
- **Guess first** (15 November 2026, the owner chose from a mock). A tap on a word shows its meaning
  only when asked for (Settings, Reading and listening, Meanings, on by default), so the learner tries before
  being told: a word counted as known is recalled. **A word outside the deck (or only inside a longer
  phrase) shows its meaning at once** (16 November 2026): it first asked for a guess from the line,
  with a box for a typed one, and the owner found being made to guess before looking up annoying.
  The hint is "Try to remember it first."; a name and a word with no meaning to show open as before (`src/reader/guess.ts`,
  `ReadWordGuess.tsx`). A second setting, **Quiz me on words I know** (off by default, shown with the
  first), replaces the Show meaning row on a known word with four choices (its meaning and three other
  glosses from the text, as the check after reading builds them) and I don't know: any answer keeps
  the popover open with the choices as a record, the right one marked with a check alone (with a
  haptic, no bounce; the other choices fold away at once) or "Meaning" and a wrong pick marked with an X alone (19 November 2026: "Your pick" crowded the row; 16 November 2026, the owner:
  a right answer used to close it, so the meaning was never seen). A text with fewer than three other glosses has no quiz. **A lookup is logged when the meaning
  is shown**, not at the tap (`Session.glossed`), so a word recalled isn't counted as looked up, which
  keeps effective coverage (`recognition.py`) honest; marking a word unknown shows its meaning too.
  A right quiz answer is no lookup, but every answer is kept on the reading, by word, as
  `quiz_right` and `quiz_wrong` (`Session.quizRight`, `readings.quiz_right`; the latest answer to a
  word wins), a record only: nothing reads it yet, and a wrong one or I don't know is also a lookup.
  **Tapping a word again on the same reading doesn't ask again** (20 November 2026): the quiz's choices and the pick are kept per word (`Session.quizAnswers`) and the popover opens on that record, with only the right and the picked choice drawn (`QuizChoices` `settled`).
  Nothing is graded or added to the deck, and a card's example
  sentence and the shelf's practice-word popovers are unchanged.
- The reader's playback speed and the highlight switch are kept between launches, in the Keychain
  next to the passphrase (`src/reader/storage.ts`).
- **Progress** on the language's settings page (on the topics screen before the shelf): finished texts over the last 14 days with their median coverage and
  the check after reading's score (no goal is set; the Milestone 1 exit check's 10 texts was dropped), and
  the coverage target and practice word count new texts are written at. The language's settings page
  also has the Text difficulty choice. Only finished readings count.
- **Marked words**: every word marked unknown in a reading, newest first, with its gloss and whether
  it's in the deck. "Clear" hides a word until it's marked again (`cleared_words` table, each word in its language).
- **Mining** (12 November 2026, by the owner's decision, ahead of the Milestone 1 exit check where
  the brief put it in Milestone 3). A marked word that isn't in the deck has **Add to deck**, which
  opens Franki's note editor on a new Omnilanguage note in the current language's deck, with the
  word and its gloss filled in. **Saving it is the approval** (brief, design principle 13): nothing
  reaches the deck otherwise, and the note goes into the collection as every note added in Franki
  does, reaching Anki at the next sync. There is no daily cap (the owner dropped
  the brief's principle 12 on 13 November 2026: the deck's own new-cards-per-day limit controls how many come up). An added word is cleared from the list. The brief's "given audio" isn't done here: the note
  plays with the phone's voice until audio is recorded for it (the MCP's `add_tts_audio`).
- **Practice words after studying** (12 November 2026, by the owner's decision). When a Review
  session in a Read & Listen language's deck ends, **Read a text with these words** writes a
  text practicing the words just studied (each note's Entry, `src/reader/practice.ts`), on the
  best-fitting idea, and opens the reader on it (`useReadWithWords`; on 22 November 2026 this stopped
  stopping on the shelf with an offer card, and a cram's Read a text does the same; on a liked theme before 14 November 2026; before the shelf,
  the topic opened next was written for them). The app syncs before writing, so the answers
  just given are on the sync server. The server reads the deck again first, so a card first learned
  today counts as studied, offers the studied words as the stretch words to choose from (up to the
  usual count), and keeps the text apart from the topic's queue (`texts.focus`): it isn't served
  to a plain request or counted as ready. Words the deck hasn't studied are left out, and if none
  are left the request says so.
- Finishing a text (tapping Done) logs the reading once, which takes it off the ready
  queue. A text left before Done (Back, or closing the app) isn't logged, so it's served again next
  time instead of a new one being written. A listen-only pass comes after Done, so leaving it by
  any route still logs the reading as finished.
- When the server rejects the saved passphrase (it was changed), the app forgets it and asks again:
  the next Read & Listen screen opened goes to its settings, which say why. The rejection can come
  from the settings read at launch, so it never takes you out of the deck list or a study session,
  and the deck list keeps its Read & Listen row until the new passphrase is in. Turning Read &
  Listen off in Settings forgets it too.
- **Nothing in the app grades or writes cards.** Its code imports nothing that schedules or writes
  them (`tests/reader/noGrading.test.ts`).
- **Word meanings on a card's example sentence** (13 November 2026, by the owner's decision, from
  a mock with three ways to show the words). On the back of an Omnilanguage card in a language's
  deck, each word of the example sentence (Context) can be tapped for the reader's popover: its
  meaning, play, its pronunciation, and Add to deck for a word not in the deck. Each word has a
  dotted underline, and where two words touch (Thai, Japanese) a short tick rises from the line
  between them, so the sentence shows where it splits; the card's own word keeps its highlight.
  The server splits and glosses the sentences as it does a text's lines (`POST /api/glosses`,
  `reader.render_sentence`), asked once when a study session starts, for every sentence in it,
  one call per language (`src/reader/cardGlosses.ts`, `src/ui/useCardGlosses.ts`), and the phone
  keeps the answers while the app runs. Afterwards, in the background, the server reads that
  language's deck if it's a day old and has Claude gloss the words that had no meaning (as
  `meanings.py` does for texts, with the sentence's ContextTranslation as the line's English), so
  they have one next time. Until then, offline, or with Read & Listen off, the sentence shows as
  before. Tapping a word grades nothing.
- **A Thai compound's parts on a card's headword** (19 November 2026, by the owner's decision: the
  server splits it, no new note field). On the back of a Thai card, a headword that is a compound
  (ความคิด) is drawn as the example sentence's words are: a dotted underline under each part, a tick
  where two touch, and a tap on a part opens the same popover (its meaning, play, pronunciation, Add to
  deck for a part not in the deck). The phone asks for the headword in the same `/api/glosses` call, as a
  sentence with `parts: true`, its Meaning as the English, and keeps the answer apart from a sentence of
  the same text (`partsKey`). The server splits it with `Lexicon.parts`: the general Thai dictionary and
  the deck's entries, never into the word itself (`word_tokenize` returns a compound whole, because
  it is a word), fewest parts first, then the most that are deck entries. A word that doesn't split
  (one part, under four letters, not Thai) comes back whole and the card draws it as before. A part with
  no meaning is glossed in the background as a sentence's words are. Only Thai: the other languages
  write a compound with no gap the dictionary can cut. Tapping a part grades nothing.

## Using the language

Decided 14 November 2026, the owner choosing from a mock (active learning, phase 2). Reading and
listening consolidate words; these make the owner produce them, which retrieval research says
teaches more (brief, Evidence base). **Nothing here grades FSRS or writes a note**, and Claude's
answers aren't kept.

- **One check for the owner's own writing** (`production.py`, `POST /api/production/check`): their
  own way of saying a Sentences prompt or a cram's line (`kind: "translate"`, the stored sentence sent
  as a reference that theirs needn't match), or a sentence pattern of their own (`kind: "frame"`).
  The `sentence` kind (a sentence with a word, which also said whether the word was used, and
  `used_word` with it) went with Use today's words on 30 November 2026. Claude gives a verdict (right, almost, wrong), their writing with only the
  mistakes fixed (theirs as written when right), its English and up to three notes. One call per tap,
  `effort: medium` (raised from low on 15 November 2026, since a wrong verdict teaches the wrong
  thing); the cost is `production` in `/api/costs`, failed calls included. The app draws the
  correction against what was typed with Review's own comparison (`src/core/typedCompare.ts`).
- **A try before the correction** (21 November 2026, the owner, from a mock with and without hints; `asksAnotherTry` in `src/reader/production.ts`). The first check of a sentence with mistakes shows the verdict, the writing with its mistakes picked out, and `hints`: where each mistake is and what kind, never the fix. The buttons are Show the correction and Try again; the second check, or Show the correction, gives the whole result as before, and a right answer goes straight to it. Fixing a mistake oneself is what a correction read off the screen doesn't ask for. The server drops a hint holding a word that is in `corrected` and not in the writing (`_hints`, `production.py`), so a hint can't hand over the fix; in a language written without spaces only the prompt keeps that. Sentences' Check mine is left as it was: its own sentence is already on screen when the check is asked for.
- **Use today's words** was removed on 30 November 2026 (the owner's decision after an audit found it
  unused for 30 days; issue #1111 records what it did). It was offered at the end of a review session
  of a language's deck, to write a sentence with each word answered while new, checked by Claude.
- **Retell it** was removed on 30 November 2026, for the same reason (issue #1111). It was the third
  row of the end view's "Use the lines yourself": the text retold in a few sentences, checked by
  Claude with words from the text it could have used and what it left out.
- **A picture of the word, first on the meaning-to-word card** (21 November 2026, the owner, after a trial of drawn icons and two mocks; what the picture is has changed since, see "Cards get drawings in color" below; the Icon field, `src/core/noteIcon.ts`, `renderOmnilanguage` in `src/core/cards.ts`). A note whose meaning can be seen may hold a picture in `Icon`. It began as one emoji, else a Tabler icon whose own name was exactly the thing, and both are gone since 1 January 2027 (see the same section). A drawing by Claude may be a picture as long as Opus or Sonnet 5.6 or newer made it and the owner has seen it (the owner's choice, 31 December 2026, after seeing those models draw the things in "Describing a picture" below). That took the place of a rule from 24 November 2026 that a drawing Claude made up was never a picture: earlier models drew near things, such as a stadium for a running track, which teach the wrong word. It shows in two places. With the meaning on the forward and listening cards' answer sides, where the learner meets the picture with what it stands for. And as the headline of the reverse card's front, with the English behind a Show meaning tap, so the word is recalled from the thing itself and not by translating. Never on a front that asks for the meaning. Beside the English on a prompt it would only be decoration (the owner's own question, and what studies of pictures added to a translation find). Of twelve icons drawn in the trial, four could be read as something else; the owner judged them clear enough once the meaning has been seen with them, which is why the answer side shows the picture too, and a reverse card waits for the forward card to settle anyway (`heldReverseCards`). Only paint and path data are kept, never markup, so nothing needs sanitizing: the app (`parsePicture`) and the MCP's lint (`is_drawing`) each take a drawing and nothing else.
- **A card's answer side shows a line from the learner's reading** (21 November 2026, the owner, from a mock: under the note's sentence, not in place of it; `reading_lines.py`, `POST /api/reading-lines`, `src/reader/readingLines.ts`, `useReadingLines`). A card showed the one example sentence saved on its note, the same at every review, and a word is learned from meeting it in several contexts. Review asks once a session, one call a language, for lines from texts read to the end that use each card's word (up to 5 a word, one a text, the latest read first; a line uses a word when a token is its deck entry, `Checker.entry_of`). The answer side shows one in a box labeled "From your reading: <text's title>", right after the note's own example, and they take turns by the card's answer count, so each review shows the next. No translation is shown with it: the line is from a text written at the learner's level, and the word's meaning is on the card. It's read-only on the server and never a rating, kept only for the session, and absent when Read & Listen is signed out or out of reach.
- **The home shows the week's time in each language** (21 November 2026, the owner, from a mock of two versions; `ReadInputTime.tsx`, `src/reader/inputTime.ts`, `GET /api/input-time`). With several languages on rotation, one can go a week or more with almost no input and nothing said so. The This week card has one bar a language for the last 7 days, split into reading and listening, most time first, and "Last read N days ago" under a language with none. Reading is the time logged on texts read; listening is the time on texts played with their words hidden plus the length of each lesson played to the end, plus each text heard again for as long as it played (`listens.seconds`, sent by the app with the listen; 28 November 2026, from #837), plus **the time videos and podcast episodes play** (`POST /api/heard-media`, the `heard_media` table; `useHeardTime.ts`; 22 December 2026, the owner, from an audit): measured on the phone while it plays, sent as it stops and every five minutes, and held while offline. Before it, a video or an episode counted only once marked finished, as reading, by how long its screen had been open, and one played from Listen counted not at all. Now a finished one's reading is only the time its transcript was on screen with it paused (`useReadingTime.ts`), so no minute counts twice. Listening is drawn in blue: the app's gold and green are hard to tell apart. An easy text heard before its words show (Today's plan) counts as listening whole. Reading and listening are the time the text was in front of the learner or playing, not the time since it opened (`activeTime.ts`: the clock stops with the app in the background and nothing sounding, or with the audio paused), and one text counts for at most an hour, which the server also applies to readings an older app logged as the whole time a text sat open (`MAX_SESSION_SECONDS`; 19 December 2026, after a week showed 8 h 37 min of Thai). It reports only and sets no goal, as the progress card does, and nothing reads it to steer a text. Hidden with fewer than two languages read, and when the server can't be reached.
- **Sentences work in the grammar being practiced** (21 November 2026, the owner; `sentences.py`). A grammar point was only ever recognized: its drills are multiple choice, and Forms practice is typed forms. The request for a batch of sentences now names the points set to Practice and asks for about a third of the sentences to be built on one, where the word allows it. Prompt only: no sentence is dropped for using none. Which point a sentence uses is found in code when it's served (`grammar_of`, the texts' finders), so the tool can say "Grammar you're practicing: ..." on the answer side, and a sentence written before the point was chosen counts too. Since 28 November 2026 case and aspect have finders too (docs/grammar.md, "Case and aspect"), so every catalog point practiced can be named; a single sentence the finders leave out (книги, which may be a plural) just isn't.
- **Sentences** (`sentences.py`, `POST /api/sentences`, the Practice tab's Sentences tool): an
  English sentence built around a word, to say or type, then compared with the sentence written for
  it; Check mine asks the check above when one's own wording differs. The words are a text's stretch
  words' (`pick_stretch`): the most fragile young words first, then those reviewed today, **never one waiting for its review**,
  neither as the word asked nor anywhere in a sentence (checked with the writing lexicon, and with the
  full snapshot for forms of a held word). Written in the background, ten words a call, two
  sentences a word, at most three calls a language a day; generate, then verify (the word used, at
  most one other word outside the known ones), never repaired. The round, with a missed sentence
  coming back at the end, is `src/reader/lineDrill.ts`'s. Its cost is `sentences`.
  A round is only ever served from what's stored, so the first open of a day can come back empty.
  The reply's `wait` says why (`sentences.wait_reason`, decided with the same checks as `top_up`):
  `writing` (the app asks again every few seconds for about a minute, then leaves the button),
  `capped` (the day's three calls are used), `no_words` or `no_key`. It used to say "writing"
  whenever a key was set, which stayed on screen when nothing was being written.

## Journal

Decided 27 November 2026, the owner choosing from a mock (`journal.py`, `journal_store.py`,
`routes/journal.py`; the app's `src/reader/journal.ts`, the Practice tab's Journal tool,
`src/ui/journal/`). The checks above are each a sentence; this is open-ended writing,
a paragraph or more on anything, kept over time.

- **One call per check, on a tap** (`POST /api/journal/check`), `effort: medium` as the other checks,
  the cost kept as "journal" (in `other_calls`). Claude splits the entry into sentences and gives each
  a verdict, the sentence with only its mistakes fixed, its English and up to four mistakes: the words
  that are wrong, what replaces them, a kind, a reason and a hint. Generate, then verify: the
  sentences must be the entry as written, in order (`_split`, spacing aside), or the check is refused
  and nothing is kept; a hint that names a word of the fix gives way to the kind's name
  (production.py's `_hints`).
- **A try before the corrections**, as the other checks: the first check of an entry with something
  to fix marks each mistake in place, numbered, with its hint; Try again or Show the corrections. One
  try for the whole entry, not one a sentence.
- **Kinds of mistake are a fixed list**: the language's grammar points by id, else `journal.GENERAL`
  (case ending, gender, word order, spelling or accents...), anything else "other", so the counts stay
  comparable. A case ending also names the case it should be in and the word that decides it.
- **The counts are the first check's mistakes** (`journal_mistakes`), the ones made before any hint,
  so trying again never changes them. The tool shows the three most frequent of the last 60 days;
  Mistakes shows them all, 60 days or all time, each with its latest example. Both count what Situations
  and Sentences corrected too ("Mistakes that come back").
- **What they steer** (the owner, 27 November 2026, after the mock's "counts as a miss in the drill
  that practices it" turned out not to hold for grammar, whose drills keep no miss tallies): a case
  ending counts as a miss in Which case, under its case and the governor that took it
  (`mistakesFound`, `mistakePatterns` in src/tools/cases.ts, only on a first check), and Which case joins Today's plan's drills
  (`EXTRA_TOOLS`), so a language whose writing keeps getting cases wrong is offered it there. A
  practiced point with a recent mistake isn't rotated out (Grammar, Rotation). Any other point offers
  Use it in texts, a tap that sets it to Practice, unless it has a grammar card, which decides that. One whose card hasn't started is the next lesson
  (docs/grammar.md, step 8). Nothing touches a card's schedule.
- **Kept on the server**, as Read & Listen's other data, so entries survive a lost phone: each entry's
  latest text and check (`journal_entries`). An entry checked while the server can't be reached is
  held on the phone (`held-journal.json`) and sent by HeldWork; its `key` makes one sent twice checked
  once. One the server refuses waits in the tool until tapped, since checking it again costs a call.
  What's being typed is kept as a draft, one a language. The tool's last copy shows offline.
- **The MCP reads it** (`list_journal_entries`, `get_journal_entry` in server/mcp's `reader.py`, through
  the API like the other Read & Listen tools), so Claude in chat can say what keeps going wrong or
  suggest cards from it. Read-only: a card still goes through `add_notes` with the owner's agreement.
- **[brackets]**: an English word the owner didn't know comes back filled in (`filled`, kept only for
  a bracket the entry has), with Add to deck, which goes through the note queue as Situations' words do.
- **The day's idea** is one of `journal.IDEAS`, the same all study day, with up to three of the words
  being learned (`pick_stretch`, never one waiting for its review). Writing about it is optional.

## Listening and Replying cards

25 December 2026, the owner, from a mock ("Is there no way to make those into cards somehow too", of a course unit's audio lesson and scene). What's
only on the course's page doesn't get done, and Review does, so a unit's listening and speaking are two cards in Review. Which cards, when they start and
what they count toward is in docs/grammar.md, "A course for each language". This is what they ask.

- **A Listening card** plays two people talking for four lines on the unit's topic, with the words hidden behind bars as long as the lines, and asks one
  question in English with three answers and I don't know. The answer shows every line with its English and a play button, the one with the answer
  highlighted. **A Replying card** has someone say a line to the learner, who answers by Say it or Type your reply, or asks for an example answer. Its
  line is drawn as their message, under "Reply to (name) in (language)", with an empty "Your reply" bubble to tap (the owner's choice, 28 December 2026,
  from a mock). The
  reply comes back corrected, with the change in green, what it means and a short note, and the person says something back.
- **The server writes a unit's set once** (`POST /api/unit-cards`, `unit_cards.py`): six conversations or six lines, with the
  learner's known words, the unit's and its grammar. Code then drops one with more than two words outside those, or any in the line that holds the answer, or
  with the wrong gender's words, and a second model has to answer each question as marked from the conversation, and fail to without it. Fewer than
  three left is asked for once more, and a set still short is tried again after an hour, then daily. A set is kept for good. `unit_cards` in `/api/costs` is both the
  sets and the corrected replies.
- **The phone keeps the set** (`unit-talks.json`, `unitTalkStorage.ts`) and asks the next one each time the card comes up (`nextTalk`), so a card is never
  learned by its one conversation. Sets are asked for ahead (`talksWanted`: a card in Review first, then the ones that start soon), and **a card with none on the phone
  isn't released** (`haveTalks`), so a new one is never empty. The audio is recorded ahead with the deck's other clips.
- **A Listening card answered wrong comes back that day with another conversation**, since the first one's answer has been read. A Replying card keeps its line, to say it better.
- **A reply is checked by Claude** (`POST /api/unit-cards/reply`), and its correction joins "Mistakes that come back". Offline, or if the check fails, the
  reply shows beside the example to compare, with nothing outlined.
- **A misheard word is put right by its sound, never by the answer expected** (`mishearing.py`; 1 January 2027, the owner said ใส่, "put it in", the phone wrote ทราย, "sand",
  and Claude took it as ไม่ใส่, "don't", shown as what they said). The prompt says so, Situations' too. Code checks the worst case: a "no" the phone wrote no word for
  (`adds_a_no`) is asked about once more, and a second one is left as an answer nobody could make out.
- **A word taken as another one is never shown as what they said** (`replyLines`; the owner's choice from a mock, 1 January 2027, over the two lines with no button, and over
  leaving the card as it was). The card shows "Your phone wrote" over "Taken as", and one line, "You said", when they're the same words. **Change what I said** is under either, since a wrong
  word that makes sense reads the same as a right one: the correction goes, and the answer is said again or its words are put right and checked. The new answer replaces that one once it's been
  corrected, the rating it fits is outlined, and the earlier correction comes out of the mistakes (`mistakesAfter`), as Not a mistake does. Cancel puts the first answer back. Words put right by
  typing are sent as typed, so nobody guesses at them again.
- **Nothing here is a rating.** Good or Again is outlined and the learner taps (`talkRating`): Again for a wrong answer or I don't know, and for a reply only when what the unit teaches
  was wrong or the line wasn't answered. Another mistake is shown and Good stays outlined. An example asked for outlines nothing.
- Quiet mode holds Listening cards back, and a Replying card is read and typed.
- Your server off: Skill cards doesn't offer them, and ones already in the deck are asked from what the phone keeps.

## Mistakes that come back

22 December 2026, the owner, from a mock (the audit's idea 4, option A). Claude corrected each line in Situations and
Sentences, and then the correction was gone: nothing said whether it was made again, and the weekly focus counted the
journal's mistakes only.

- **Kept by themselves, on the server** (`corrections.py`, the `corrections` table), as each check comes back: every line
  of a conversation's feedback that needed a fix (Just talk's too), a One-minute talk's fixes, a Replying card's reply, and a Sentences attempt's first check (`keep` on
  `POST /api/production/check`; a second try would count the same mistake twice, as in the journal). The same check asks
  Claude for the mistake's kind from the journal's own list (`kind_ask`), so they all count together. A line with no
  mistake to name (an English word asked for in [brackets]) isn't kept, and neither is one wrong only by what the phone wrote. A line written in Latin letters is kept as it was
  heard, in the language's script. Asking for the same feedback again within ten minutes doesn't keep it twice.
- **Only one that could be made again comes back** (2 January 2027, the owner, shown a line that had said the wrong town: "this one also isn't a good mistake to practice"). Claude is asked
  about each new one in a call of its own (`worth.py`), after the feedback so nobody waits for it, and what it turns down (somebody meant another person or place that once, or the line only got
  shorter) is never brought back or counted (`worth`). One nobody has asked about yet waits for the next time. The ones from before that day are asked about the first time the list is wanted.
- **A word said twice while thinking is no mistake** (the same day, the owner: "sometimes people repeat words as they're trying to think of what to say"). The prompts say so, and code checks it
  (`only_stumbled`, `mishearing.py`): a line whose correction only took out a repeat or an "um" is right as it was said. In a line with something else wrong, the repeat is drawn plain (`lineCompare.ts`).
- **One is fixed once it's been said right on three different days** (`TIMES_RIGHT`; 1 January 2027, the owner, who worried about being corrected once
  and then getting it wrong again, or never getting to say it): the next conversation, about three days after (`RESTS`), then about ten. Before, once was
  enough, with the right line on screen a moment earlier. Saying it again on the same day counts once. A miss starts it over, as the newer correction
  (`replaced_by`), and so does the same mistake made again in a line of its own, where every mistake of its kind is one thing (a case ending, a grammar point; `is_one_thing`).
- **Only the first time is shown before the conversation** (`GET /api/corrections`, `broughtBack`, `SituationEarlier.tsx`). One not said right yet is shown,
  two at most. One said right before comes back with only its English ("Try to say", below), so it's said from memory. Three come back in all, or two beside a word that was missing, and
  the two kinds take turns. Meanwhile no other line with the same mistake is shown, since that would give it away.
- **What there is to say stays over the microphone, in English** ("Try to say", next).
- **Which come first** (`to_bring_back`): one that was missed again or never came up, for up to three conversations in a row (`MAX_FIRST`), then the kinds
  made most often in the last 60 days, then the newest, then the longest waiting. One never said right is brought back for 180 days (`BACK_DAYS`).
- **Their ids go with each turn** (`earlier`), and the prompt asks the other person to say something whose natural answer needs the same structure, never to quote, list or
  correct them, and to leave one out when nothing leads to it. One that didn't come up last time is asked for in one of their first few lines (`trying.py`).
- **The bar brings them back too**, on a page of their own after Listen and speak or Show text from the start, and only when there's one not said right yet
  (`MistakesFirst.tsx`; the owner's choice from a mock, 1 January 2027, over on the start screen). Just talk has the same page before a call, and so does Play it again after a
  scene or a rehearsal, which skips the start screen (the owner, the same day). Otherwise a scene or a rehearsal has them on its start screen. The
  other games don't bring them back: they're about what's in the picture.
- **How it went says what happened to each** ("Try to say"), with a dot for each day it's been said right and when it comes back. One said from memory that never came up is there in
  English only, since the line itself would show it before the next try. Claude judges them with the feedback, and one it says nothing usable of counts as not having come up.
- **Not a mistake** (`NotAMistake.tsx`, `src/reader/notMistake.ts`; the owner asked for it, 1 January 2027: the phone mishears, and three days of practicing something
  that was said right is a waste). It's on each corrected line in How it went, before a conversation, in Mistakes, and after a One-minute talk, a Replying card and a
  Sentences check. The correction stops coming back and counts nowhere (`POST /api/corrections/{id}/dismissed`, `dismissed_at`), its miss in Which case is taken back, and its line counts as
  right, in Past conversations too. A mistake from before that only that line had started over goes back to where it was. It can be undone wherever it was tapped, waits on the phone while
  the server can't be reached (`held-reader.json`), and the same answer asked for again stays marked. A journal entry's mistakes have none: they're typed.
- **Mistakes and the week count them all, the journal's too** (`journal_store.tallies`, `week_store.correction_misses`): each kind says where
  and when it was last made. A case ending counts as a miss in Which case from any of them.
- **A mistake on a grammar point whose card hasn't started makes it the next lesson** (23 December 2026; docs/grammar.md, step 8).

### Try to say

2 January 2027, the owner, who asked what "you'll get a chance to say it" meant, and for "a sort of toolbox" with the English of what to practice during the conversation. Picked from a mock: one
line over the microphone that's always there, over a button saying how many there are that opens the list. On screen it's "Try to say", never a toolbox.

- **One at a time, in English** (`TryToSay.tsx`, `src/reader/trying.ts`), in every conversation that brings mistakes back, the bar and Just talk included. A tap opens them all. It's away while something
  on the picture is picked, while the feedback is on its way, and with the keyboard up where there's no room for it. "Hide until next time" puts it away for that conversation.
- **It's checked off with the other person's next line.** The turn's answer says which ones the learner's line had right (`used`), whatever else was in that line: it only has to use the same words or structure,
  so their own sentence counts. Then the next takes its place.
- **Show gives how it's said, and that isn't saying it from memory.** It still gets its check, but not a day: it goes first next time (`looked_up`, `settle`).
- **A word that was missing is the last of them** (`missingWord.ts`): the newest one asked for in the last 30 days, in [brackets] or by asking how to say it, or added to the deck after saying in Ask about this line
  what they'd been trying to say (`wanted`). It comes from the past conversations on the phone and isn't a correction, so it has no days to count: once it's been said without looking, it's done. After three
  conversations without it, the next word has its turn.
- **The English is written by the call that says whether a mistake is worth practicing** (`worth.py`), the older ones' too, the first time the list is wanted. A correction with none yet isn't brought back.
  `GET /api/corrections/points` (`to_teach`) lists the newest mistake on each point and case ending in every language, the
  journal's too, leaving out one said right since. The app reads it at launch and after each correction (`mistakesFound`), and keeps a copy for offline.
- **Rows are never deleted**, so All time and an earlier week's review keep their counts.
- **Not a card, not a rating.** A round of its own (fix your old sentences, option B) was turned down as too close to Say it
  back, which the owner had taken out.

## From zero

Decided 27 November 2026, the owner choosing from a mock (the from-scratch part of #299, for the languages
Franki has; `src/core/fromZero.ts`, `src/ui/fromZeroActions.ts`, `FromZeroCards.tsx`, `ReadFromZero.tsx`,
`SoundGuideScreen.tsx`). A deck in a language Read & Listen has, started empty, can be started from zero.
No server change: it connects what was there.

- **Start from zero** is the empty deck's first choice (`EmptyDeckCard`). It makes the deck Read & Listen's
  deck for the language (asking first when another deck was), sets the language's common-words setting
  to 0 and keeps the old value, and gives the deck 15 new cards a day where Franki sets its limit
  (`setFromZeroNewPerDay`: not under a goal or a gate). The path is the phone's own (Keychain).
- **The first words** are Suggested words opened with the first 50 ticked. With the setting at 0 they
  start at word 1 (`from_common` starts past it), so the most common words come first. They go through
  Words to add and Approve all as any suggested word does. Approve all saves in queue order, and a
  note's id is when it was added, so the deck's words, and its new cards, come in frequency order with
  no change to the queue. Running low later brings Today's suggested words as for any deck.
  A language with a course (docs/grammar.md, "A course for each language") offers its units' words
  first instead, ahead of the frequency list, and the path's lessons take its units' scenes.
- **How it sounds** is hand-written per language (`src/tools/soundGuides.ts`, checked by
  `tests/tools/soundGuides.test.ts`): the letters and sounds that aren't read the way English reads
  them, each with a word said in the language's Azure voice (Audio, "What a screen says aloud"). A language with Reading the script, Hearing sounds or
  Writing by hand links to them. Written once rather than asked of Claude, so it's the same each time
  and costs nothing. It's also the Practice tab's How it sounds, for any language with a guide (the
  owner's choice, 27 November 2026).
- **Lessons before texts.** A text needs most of its words known, and one written from too few comes
  out as unrelated nouns, so until `TEXTS_AT` (150) words are studied the shelf says when texts start
  (`ReadFromZero`) and the path offers lessons (`makeLesson` with given phrases): the deck's next 15
  words not taught yet, in order, each lesson in the next everyday scene (`LESSON_SCENES`).
- **The path ends when texts can start**, hidden or not: the common-words setting goes back as it was,
  and Today's card and the shelf's note go.
- Nothing grades a card: words reach the deck only through Words to add's approval, and the path only
  reads the cards to count what's studied.

## Native recordings

Decided 28 November 2026, the owner choosing from a mock and a coverage check (`franki_speech/commons.py`,
the reader's `routes/native.py` and `native_store.py`, the MCP's `native.py`; the app's
`src/core/nativeRecording.ts`, `src/anki/nativeRecordings.ts`, `NativeRecordingsSetting.tsx`,
`NativeAudioActions.tsx`, `DeckNative.tsx`). A word's Audio is a native speaker's recording from
Wikimedia Commons where there is one, in place of an Azure one; a sentence keeps its Azure voice.

- **Where they come from.** Lingua Libre's recordings first (newer, one word each, the speaker named),
  found through its query service by the language's item and the word, in as written, lowercased
  and capitalized spellings; then Wiktionary's older files ("De-Hund.ogg"). Measured against the
  frequency lists in November 2026: over 90% of the 5,000 most common words in German, Russian and
  French, about 80% in Spanish, half in Norwegian, two thirds of the top 1,000 in Japanese, at least
  40% in Polish (its older files weren't counted), and few in Thai and Greek.
- **Each file's own license, read from Commons** (`extmetadata`), never assumed: Lingua Libre's are
  CC BY-SA 4.0 or CC0, the older ones CC BY, older CC BY-SA versions or public domain. A file under
  anything that doesn't allow keeping a copy with a credit (GFDL alone, none given) is left out, and so
  is Lingua Libre's test account.
- **The credit goes in the note's AudioCredit field**, the owner's choice over a line in Notes: who,
  the license and its link, the file's page, and "trimmed and loudness-evened" (CC BY-SA 4.0, section
  3, asks for all four when a deck is shared; for one's own use nothing is owed). The card itself is
  unchanged (the owner's choice: a badge and a credit line under the play button were too busy). A
  note type without the field gets no native recording. Franki never adds fields, so the owner adds it
  with the MCP's `add_field`, after syncing every device.
- **One setting, off until turned on** (Settings, Voices; the collection value
  `frankiNativeRecordings`, which the MCP reads too), then on for every language but Thai and Greek,
  each of which can be changed.
- **The server asks Commons**, one request a second at most, a 429 waited out, and keeps every lookup
  (`native_lookups`: 180 days, 30 when none was found) and every prepared file (trimmed at both ends
  and leveled, `audio_dir/native`). `GET /api/native/audio` serves only a file some lookup found, so
  it can't fetch anything else. Words beyond the first three of a request are looked up in the
  background and come back `pending`.
- **New notes** get one as they're recorded (`recordNote` asks `RecordDeps.native` before Azure;
  Commons out of reach falls back to Azure); the MCP's `add_notes` does the same, looking a call's
  words up together (`Commons.find_many`: one Lingua Libre query and one Commons request for up to
  50 words, then a download for each recording kept). **A note being
  edited** has Another speaker, Use Azure voice, or Find a native recording. **Words already in a
  deck**: Deck options' Native recordings looks them up, shows each to play and untick, and replaces
  the Azure recordings only on Use these (`replaceWithNative`, which leaves a note changed meanwhile
  alone), as the MCP's `add_native_recordings` does with a preview.

## Your level

Decided 28 November 2026, the owner choosing from a mock with each recommendation picked. A card at
the top of a language's Read & Listen settings, and its page (`ReadLevel.tsx`, the `read-level`
route): how many of the 2,000 most common words are studied, the bands they fall in, the share of
everyday speech they make up, and the trend.

- **It opens with what the learner can do** (22 December 2026, the owner, from a mock; `LevelAbility.tsx`, `src/reader/ability.ts`).
  An audit found the page measured only how many words had been studied, which goes up whether or not the language can be used.
  So, ahead of the words: the course's goals (`CourseUnit.goal`, a comment until then), each checked off when its unit is done and
  the unit under way in bold (`canDo`); **reading speed** in words a minute, the middle of the latest texts beside the ones before; **what was
  understood by ear**, the questions answered before a text's words were seen (Today's plan, the easy text), week by week; and the **words settled**
  (`isSettled`, a week or more between reviews) out of those studied. The course card says the unit's goal too ("By the end you can").
  - **Speed comes from the reading log** (`GET /api/ability`, `ability.py`), so it goes back to before the page had it: a text's words over the time it was
    open, looking words up included and hearing it with its words hidden left out, for the last 16 texts read to the end. Texts only listened to, videos and episodes, texts under 20 words, and ones left open (under 3
    words a minute) or skipped through (over 300) are left out. It's split into two halves with the median of each, since one text with half
    its words looked up would swing a mean, and shown only from 3 texts.
  - **How fast they speak** is beside it (23 December 2026, the owner, from a mock; `LevelSpeaking.tsx`, `speakingSpeed`): the middle of the last three topics
    finished in One-minute talk, on their third day, beside the three before. It's worked out on the phone, where the talks are, and isn't shown until a topic is finished.
  - The settled words are counted on the phone (`wordsKnown`'s `settled`), so they show with no connection and before the deck has been read by the server.
  - None of it steers a text or touches a card.

- **Known is what a text counts as known, less the common-words setting** (`level.py`): a deck entry
  with a studied card, young or mature, and for Japanese the WaniKani words. The setting counts words
  nobody studied, so the figure would say only what the setting says. Each entry is placed by
  `frequency.entry_place`, as tiering places it, so an article or a reflexive marker doesn't hide it.
- **The share of speech is measured, not estimated from ranks.** `scripts/build_common.py` writes
  `data/<code>_shares.txt` beside each list, each family's summed wordfreq frequency per million words
  (Thai's from its subtitles alone), so the sum over the known families is the share of running
  speech they cover. The 90% and 98% marks are the usual figures for following the gist and for
  reading without a dictionary.
- **One figure a study day is kept** (`level_days`, `level_store.py`), for a year: by the page, and by
  the top-up pass for the current language (`Engine.note_level`), so the trend fills in on days the
  page isn't opened. There's no history from before it shipped. The change line compares with the
  latest figure from four weeks back or more, and says nothing under a week.
- Toki Pona has no level (its list is particles that all count): `GET /api/level` is 404 and the card
  isn't shown. Before a language's deck has been read it's 409, and the page says so.

## Today's plan

Decided 28 November 2026, the owner choosing from a mock with each recommendation picked. A card at the
top of Today (`TodayTable.tsx`, `useTodayPlan.ts`; the planning in `src/tools/plan.ts`) with a few
things for the day, in one language, sized to the time set (Settings, Today's plan: 15, 30, 45 or 60
minutes, 30 by default). **Since 30 November 2026 it is Today's one list** (the owner's choice from a
mock, after an audit found four places on Today each saying what to do): Daily extras, the cram's own
card and the grammar strip were folded into it, below. (Grammar left the plan on 1 December 2026: a
point is a card in Review now, docs/grammar.md, step 8.) **Since 23 December 2026 it is a card table** (the
owner, from a mock with three choices): the next item lies on a pile of cards with its Start button
(`TodayTopCard.tsx`, picked by `todayCard`, `src/tools/todayCard.ts`), and the day's items are small cards
under it (`TodayPlanStrip.tsx`), a tap on one putting it on the pile rather than opening it, and another
tap taking it off again. **Once the plan is finished, the pile moves on to the next deck** (25 December 2026, the owner, from
a mock with three choices): the first on Today's list with cards waiting, with its counts and Study, and that the plan is done
is said over its items (`planLine`). The card used to say it over the counts of every deck, which read as if they were the plan's.

- **Reviews first, then a cram's step, new words, one thing to take in, and one to produce.**
  When reviews would fill the time, new words and the rest wait, but a cram's step is kept, since it's
  due like reviews. **Reviews and new words are timed at the learner's own pace** (22 December 2026, the owner, from a mock):
  the mean time of a review in the deck over the last 30 days, its repeats after Again and its skill cards
  included, and all of a new word's learning answers added up, as a minutes goal prices one (`studyPace`,
  `src/core/dailyGoal.ts`; the collection's mean, then 8 and 25 seconds, for a deck with few timed
  answers). A grammar point's card stays two minutes, since it opens with a lesson. A fixed 8 seconds overstated the owner's reviews by about a third, which left nothing to read or say on it.
  **Room for the thing to take in is saved before new words are counted**, up to 5 minutes and never more than half of
  what's left, so a backlog of new words can't fill every day. Keeping a slot for speaking or writing every day too was
  offered and not picked: it cost over a third of the week's new words. Taking in is a shelf text nearest 95% known, a video or
  podcast on Listen, or a Your words lesson; producing is the drill missed most in the
  language (the first of `drillsFor`, `src/tools/extras.ts`: first when something in it was missed lately; never one
  a deck has as skill cards, Counting things only once a counter is known, nothing that needs sound in
  Quiet mode), a Situations scene or game, Just talk or a One-minute talk (taking turns), or a journal entry. Each takes its turn day by day (`dayNumberOf`),
  among those on offer and turned on. **In a language with a course, Read is a text on the scene of the unit under
  way** with its words being studied (docs/grammar.md, "A course for each language"), written when the item is tapped (`useReadWithWords`). A scene's turn is the scene of the last unit met
  (`sceneUnit`). A unit's audio lesson is never in the plan: from 5 December it was the day's Listen until it was heard, and the plan stayed on an old unit
  waiting for one nobody meant to play. The day's plan keeps the unit it was made with (`unitRef`), so its items still open it
  once the next unit is under way.
- **A One-minute talk under way goes ahead of the drill and the week's focus** (`talkIsWaiting`, 23 December 2026, the owner, from a mock): its second and third
  day only help while the last one is fresh, so they don't wait for speaking's turn. A topic left for over a week goes back to taking turns, so one given up on doesn't fill every day. It's offered only when the phone
  can hear the language (`useTalkToday`) and never in Quiet mode, and it's ticked by its own record, so a scene done that day doesn't tick it.
- **The Situations games take a turn of Speak** (`planGames.ts`; 1 January 2027, the owner): the ones with a picture, the bar, the stalls and, in Thai, Which
  one did you say?. Nothing else brought them up, and they aren't in reviews, where a conversation would break up a run of short cards. A scene comes first,
  then a game, Just talk and a One-minute talk. Which game goes round the list, past any played in the last two weeks (`PlanState.done`, `game:<id>|<language>`), so one
  skipped makes way for the next. Start opens its start screen, and Back from there is Today. Every one is in a swap. Any Situations conversation ticks a
  game's item, as it does a scene's, except the tone pairs', which are single words: only a round of them does, and it ticks nothing else. They're left out in Quiet mode.
- **An easy text to listen to is one of the things to take in** (22 December 2026, the owner, from a mock with
  three choices; the kind `ear`, "An easy text to listen to" in the plan's settings, on by default). An audit found
  0 minutes of listening in a week: Listen before reading was the only way to hear a text before its words, it's off by
  default, and texts are written at the reading level, where only 3 of the last 33 Thai story texts were at 97% known or
  more. So the plan brings a text written for it (`by_ear.py`): a dialogue on an everyday idea not used lately, at 97% known
  or more with no ceiling, with no practice words, nothing met lately brought back, and dropped under 95% rather than served as the closest
  try. **One waits at a time in each language the plan plans in**: the first time the plan asks (`POST /api/ear-text`, once a study
  day, only when a plan is being made and the switch is on, never in Quiet mode) it's written for another day, and the next one is written as one is heard. So each costs one text and its recording per text heard. A miss is left a day before the next try. It's kept off the shelf, its topic is hidden, and it never moves
  Text difficulty, since it's easier than that level on purpose. The reader opens it with its words hidden whatever the setting (`listensFirst`), its lines drawn as bars
  that fill in as they play (`ReaderByEar.tsx`); once every line has played, **the text's own questions are asked before the words show**, in English, since read in
  the language they'd test reading and give away words, each marked as it's answered. Then the words show with how it went and the line that has each one missed. The
  score is logged with the reading apart from the check after it (`ear_right` of `ear_asked`), for Your level. Show the text now skips
  the questions, and the ordinary check is then offered after reading. Up Next doesn't count one played to its end as read (`holdsPlayAll`), or its questions would be lost.
  Not picked: making Listen before reading come on by itself for easy texts, since so few are that easy, and only the setting.
- **Only a language being learned is planned in** (22 December 2026, the owner, from a mock; `src/core/maintaining.ts`,
  Settings, Languages). A language set to Maintaining takes no new cards, isn't picked, and is left out of the language
  choices, one chosen earlier falling back to the one with the most to do. So it's still met outside its cards, **its easy
  text to listen to comes every two weeks as an item of its own beside the plan** (`useMaintainedText`, `PlanState.easy`),
  the same kind of text as above. Each language has its own day in the two weeks (`easyTextTurn`), one a day at most, and
  one that isn't heard waits. It's asked for the day before its turn too, so it's written by then. It follows the plan's own
  switches (the plan on, An easy text to listen to on, not Quiet mode), comes with no language being learned at all, and
  needs Read & Listen's deck for the language with 100 studied words. When each was last heard is this phone's own record.
- **A cram's step is an item** while a cram in the day's language runs or waits to be finished (the
  soonest): "Cram: name", whose line is the cram's own Next step (`cramNextStep`, `cramStepText`, as its
  page and card say it) and its day, opening the cram. It's done when the cram's step for today is.
  That cram has no card of its own on Today (`CramCards`' `exceptId`); a cram in another language, or
  any cram with the plan off, keeps its card. A cram started during the day makes the plan again
  (`SavedPlan.cram`).
- **One language a day:** the one with the most due, then new, among the decks Read & Listen knows the
  language of, or always one chosen. Without Read & Listen's deck settings there's no plan.
- **Kept for the day once made** (`SavedPlan`), so done items stay listed, and made again for a new
  study day, language, length or cram.
- **The thing to take in and the thing to produce can be swapped or skipped** (25 December 2026, the owner, from a mock with
  three choices; `src/tools/planSwap.ts`, `PlanSwapSheet.tsx`). Swap beside Start opens a sheet of what else could fill that place,
  the card's own kind first, and a tap puts it on the card without opening it. To take in: every video and episode on Listen
  (one stopped partway says so, with the minutes left), the next video not watched of each playlist followed (YouTube is asked,
  at most every half hour; `followedPlaylists.ts`), the pinned series' next episode, the shelf's texts and the learner's own, the easy
  text to listen to, Your words, and the course unit's text. To produce: every drill, ranked as the plan ranks them, the week's
  focus, Situations, Just talk, a One-minute talk not yet done that day, and a journal entry. The list
  leaves out nothing for the plan's What it can pick switches, since this is the learner's own pick, except the easy text to listen to, because asking for one can
  have it written. Skip for today is under the list: the item stays among the small cards as an outline, its minutes come off the
  day's, and Put back on its card brings it back. A day with everything else done is done; one with everything skipped isn't.
  Reviews, new words and a cram's step have neither, since they're due; a maintained language's easy text can only be skipped.
  - **One swapped in counts only what's done after it was picked** (`PlanItem.chosen`), or a text read that morning would tick it off at once.
  - **A swap or a skip outlasts the plan being made again that day** (`carryOver`), except what's produced when a week's focus is new.
  - Today holds the plan for the sheet in memory (`planSwapSource.ts`), since working it out again reads the whole collection.
  - Not picked: swiping the card away for the next choice, and the choices inline under the card.
- **Read opens the text it names**, not the Read tab (25 December 2026): the item says which one, so opening the shelf left it to be found.
- **A video's or an episode's minutes are how long it plays** (`textMinutes`, `src/reader/shelf.ts`; the shelf's `seconds`, from its last subtitle), not its lines at
  a text's 20 seconds each, which made a 14-minute video 117. A server from before `seconds` has its subtitles counted at 4 seconds.
- **Ticked off from what Franki records, wherever it's done:** reviews when the deck has
  none left; new words once the number the plan asked for are started (`newWordsDone`), whatever else is left today; a text or a video or episode by the reads `extras.ts` records (Watch's Finished counts too, and so does a video with no lines made that's watched to its end); a
  drill by its five answers; a lesson or an easy text heard, a scene finished and an entry checked or held by the plan's
  own record (`recordPlanItem`, called from the lesson player, Situations and the journal). The week's
  dots are each study day's outcome, kept for a fortnight on the phone (Keychain).
- **Daily extras is gone** (30 November 2026): its strip, its settings page (languages taking turns,
  focus languages) and its own day's list. What's left of it is `extras.ts`: the drill picking and the
  record of what's done. The end of a review shows the plan's next item not done (`PlanNextSteps`, the first row of Keep going) in
  place of Daily extras' card. Nothing moves a schedule.
- **The week's focus takes the drill's place** (below, "Weekly review"): every day of the week it was
  chosen in, the producing slot is the focus's drill ("Focus: Endings"; a One-minute talk under way goes first), and the card says the focus.
  It's ticked off once opened that day, since forms practice and the grammar tool keep no count the
  plan can read; choosing a focus makes the day's plan again (`SavedPlan.focus`).

## Weekly review

Decided 28 November 2026, the owner choosing from a mock with each recommendation picked
(`src/core/week.ts`, `src/ui/WeekReview.tsx`, `WeekCard.tsx`; the server's side `week_store.py`,
`routes/week.py`). A study week runs from Monday's study day (the collection's "next day starts at") to
the next. It only reads what's kept, and nothing in it changes a card. A weekly test (a longer quiz on the week's
grammar and words) was removed on 29 December 2026, the owner's choice: daily reviews already test the same things.

- **Where:** a card on Today from Monday's study day until that week's review is opened (and only when
  cards were studied in it), and Stats' "Your week" row for any week, the earlier ones a tap back each.
- **One language at a time**, the most answered first, the others in the header's flag menu.
- **Words:** learned is the cards whose interval reached a week (`GURU_INTERVAL_DAYS`, the line a progress
  gate draws) for the first time, read from the review history a year back (Anki's `revlog.ivl`, or a
  Franki answer's due); kept is the share of review answers passed, beside the deck's desired retention.
  Then the new words started, the reviews, and the study days with an answer. Skill cards are left out.
- **Time:** on cards from the review log (Anki's answer times; Franki-only cards have none), and with Read
  & Listen on, reading and listening as `/api/input-time` counts them, and speaking. **Speaking is kept for
  this alone** (`POST /api/speaking`, the `speaking` table): a Situations conversation's time on screen
  with the app in front until its feedback shows (`useSpeakingTime`), and an audio lesson's time held at
  its turns while the learner answers (`useLessonTurns`, away over a minute not counted), each sent when it
  ends, under ten seconds not, held while offline like a listen and kept once per key.
- **Missed most:** the reasons given on Again (the answer's own row; a missed sense counts as Meanings),
  forms practice misses (Gender for a gender asked, else Endings), grammar drill misses by point, and the
  journal's corrections (a grammar point's under that point, a case ending under Endings), each under one
  name (`missThemes`). Tone and accent checks keep nothing, so they aren't in it.
- **The phone's misses go to Read & Listen** (29 November 2026, the owner's choice; `src/reader/missSync.ts`,
  `src/ui/missSync.ts`, `POST /api/misses`): the reasons given on Again and Forms practice misses, sent as
  grammar answers are (everything from the last one the server has, each kept once by its key) when Today
  shows and when the review opens, so the review counts every device's (`serverMisses`, this phone's own
  when the server can't be reached) and the MCP sees them.
- **The focus**, for the week just finished only: the three themes missed most that have a drill
  (`focusDrill`: a grammar point's questions, else its forms; Endings and Gender in forms practice; what
  Hearing sounds practices for a miss, `HEARING_FOR_MISS`: Thai and Norwegian tones, Thai vowel length),
  or none. **It's kept in the collection's config** (`frankiWeekFocus`, `src/anki/weekFocus.ts`; the
  owner's choice, 29 November 2026), so a sync carries it to every device and the MCP can read and set it;
  on this phone's Keychain only without a collection. It's for the week it's chosen in and lapses when that
  week ends; Today's plan offers its drill first (above).
- **Claude reads it through the MCP** (`server/mcp/franki_mcp/week.py`: `weekly_review`, `set_week_focus`).
  The cards' side is counted from the collection's review log, which has every device's answers, and held
  to the app's count by shared vectors (`tests/fixtures/week-vectors.json`); the rest comes from `GET
  /api/week`. How a miss is named and which can be a focus come from `week_catalog.json`, which the app
  writes from week.ts (`npm run catalog:week`; `tests/core/weekCatalog.test.ts` fails when it's stale).
  `set_week_focus` takes only a theme the week just finished offers as a focus.

## Situations

Decided 14 November 2026, the owner choosing from a mock (active learning, phase 2): the brief's
Situations mode, made live. A scene (one of the topic ideas, `suggestions.py`, best fit first, or one
typed in English) talked through with Claude, who plays the other person from the deck's words; the
Practice tab's Situations tool (`src/ui/tools/SituationsTool.tsx`). How a scene is picked and done again is below.

- **Only the corrections are kept on the server** (`situations.py`; "Mistakes that come back"). The app holds the conversation
  (`src/reader/situations.ts`) and sends all of it with each turn (`POST /api/situations/turn`); the
  first turn also chooses the two parts, a first name and a gender for the other person, which the app
  sends back from then on. At most 40 lines.
- **One call a turn, only when the owner sends a line.** The word list is the texts' (studied words,
  with meanings), without the texts' writing rules, and is cached with the scene. **Generate, then
  verify:** each of their lines is re-segmented with the writing lexicon, so a word due today and not
  yet reviewed counts as unknown, and sent back once naming its words if it has more than
  `MAX_UNKNOWN` (2) outside the known ones; the second try is kept either way (a conversation can't wait
  for a third), with its unknown words picked out in the app and glossed from Claude's glosses.
- **Their lines are spoken by the phone's voice by default, and by Azure when the owner turns it on**
  (15 November 2026; before this it was always Azure, the owner's first choice over the phone's voice).
  The phone's voice is the one chosen for the language (Settings, Voices; `lineSpeech`), so a reply
  arrives as soon as Claude has written it and costs nothing, and Slow is the chosen speed times 0.8,
  made by the voice itself. The setting is `situationsAzure` in `src/reader/prefs.ts` (Settings,
  Reading and listening, Situations), off by default, for a language whose phone voice sounds too poor. The
  app sends it as `speak` on each turn, so the server records and bills nothing while it's off. With it
  on, the line is spoken in the voice of whoever says it, as each arrives, and kept as a clip
  for two days (`ClipCache`, `GET /api/situations/audio/{key}`) so a replay costs nothing. A line with
  no clip (Azure's voices off, or a failed recording) is read by the phone, so its button always plays.
  Slow with Azure on is `POST /api/situations/slow` (`{language, gender, line}`, `gender` being the turn's `voice`), a clip of its own
  (`tts.SLOW_RATE`) recorded the first time and billed like any recording; if it can't be made, the
  normal clip plays stretched to 0.65. "Heard only" hides the text of each of their lines until the learner has
  answered it (`answered`; the owner's choice, 31 December 2026, over only on a tap), or taps Show the text.
- **Everyone has a voice of their own, with Azure's voices on** (`character_voices.py`; 2 January 2027, the owner said yes to
  "each character in Situations to have their own voice", as everyone of a gender had shared one). The language's friend keeps the first voice of their
  gender, the one chosen in the app, and nobody else has it. Anyone else's is picked by their name from `PEOPLE`, the voices Azure
  lists for the language (the app's second voice of their gender is one too), so somebody met again sounds the same with nothing stored, and a voice added
  to the list moves only the people it goes to. At the bar the person met, the waiter and the friend never share one while there's another. Only the phone's
  own voice speaks with the setting off, and it's the same for everyone.
  - MAI voices are taken as their Flash kind: they answer sooner, which matters here since each line is waited for, and cost what a standard voice does.
  - A turn's `voice` is the Azure voice's name. The app sends it back to hear the line slowly, so an app from before, which sent a slot, still works.
  - **Open risk: none of these has been tried with a live key.** When Azure fails with one, the line is said in the voice of their gender
    instead, and if that works the person's own is left alone for an hour (`ClipCache.works`), so a wrong name in the list costs a moment, never a line.
- **The other person asks you to say it again when they can't tell what you meant** (4 December 2026, the
  owner: "the interlocutor should maybe ask you to repeat yourself if your response doesn't make very much
  sense"). The turn schema has `repeat`; the prompts (`_PLAY`, `_CHAT`) allow it only for a line too unclear
  to understand (garbled, unrelated, or not the language), and a wrong or clumsy line they follow is answered
  as usual. That also covers the recognizer mishearing the learner. `may_ask_to_repeat` caps it, once the
  server can't see anything but the lines: never twice in a row, and at most `MAX_REPEATS` (3) a conversation;
  an unallowed request comes back as an ordinary line, and the turn's message tells them not to ask. The app
  marks such a line (`repeat` on a `them` line, `conversationOf`) so the server can count; it ends a scene
  never. The feedback sees it as `[asked to repeat]` after that line and never calls the line before it right.
- **Stray capitals in your line are lowered** (`your_line`, `situations.py`). The phone capitalizes the first word after
  each pause ("en medio Del cuarto"), and can't be told apart from a name by code, so the reply to a line gives it back
  with those lowered. Only a capital past the first letter can change, checked by the server and again by the app; none
  is ever added. A lesson's or drill's set line asks Claude nothing, so the line before it stays as heard.
- **The owner's lines** may hold an English word in [brackets] for a word they don't know; Claude
  answers as a helpful native speaker would. No correction during the conversation.
- **Finish** (`POST /api/situations/feedback`): each of the owner's lines with a verdict, the line
  with only its mistakes fixed (brackets put in the language) and a note, and up to six words worth
  adding, each kept only if the deck doesn't know it and, for a word heard, if it was in their lines.
  **Add** puts a word in the note queue (Quick add's), where it's filled in and saved, or not, in
  the note editor: nothing reaches the deck without that.
- **Cost:** `situations` in `/api/costs`, Claude's calls (failed ones included) and Azure's estimate
  for the lines spoken. No daily cap (the owner's choice); the costs page shows it.
- **A corrected line can be heard, beside your own voice** (23 December 2026, the owner, from a mock, option A of each).
  In How it went a line that wasn't right has a play button by the correction and, under its note, Review's Yours,
  Compare and microphone (`CorrectedLine.tsx`, `RecordYourself`). It's buttons on the lines, not a round of saying them
  back: that round was built once and removed (2 December 2026). The correction is said in the Azure voice chosen for the
  language in Settings, Voices, recorded when a line is first played and never ahead (`drillClip`), or in the phone's voice
  when there is none or it takes over 2.5 seconds (`useCorrectedVoice`). Yours starts as what was said in the conversation:
  the microphone's file is kept with its line when it says exactly the words sent (`situationTakes.ts`), so a line typed,
  fixed by hand or put together from several goes starts with Record. The files stay on the phone; a right line's goes
  when the feedback comes, the rest when the screen is left. Nothing here says whether a tone was right: the phone's tone
  check has never been tested on wrong tones (#1112). One thing about how it sounded is said, in Thai (below).
- **A Thai line said almost level gets a note under it** (31 December 2026, the owner, from a mock, over a part of its own at the
  end of How it went; it changes the decision of 23 December that nothing says how a line sounded). `useLevelLines.ts`,
  `LevelLineNote.tsx`; what counts as level, and how that was tested, is under Speaking, "Almost level". Only a line whose words
  were right gets one, so a line has one thing to fix, and at most two in a conversation, the most level first. It has the line to
  hear, its pitch over the voice's with the words under it, and Yours, Compare and the microphone to say it again. Its takes are
  measured on the phone. Only a line that seems level is then recorded in the Azure voice, with where each word is in it
  (`words` on `POST /api/speech`), so How it went waits up to 3 seconds for that, and a note that takes longer comes in after. With
  no voice chosen, no connection, or a line that was typed, there's no note.

### Picking a scene, and a scene again

Decided 23 December 2026, the owner choosing from a mock (one scene at a time, with Another, before it).

- **The scenes are a list** (`SituationScenes.tsx`, `sceneSections`): Do again (the ones done, newest first, typed ones
  too, with the day and how many lines were right), For a trip, Everyday, and Type your own. `GET /api/situations/scene-list`
  names all of them and says which come up on a trip (`Idea.trip`, `suggestions.py`); `/api/situations/scenes`, names alone,
  stays for older builds. A tap opens the scene's start screen, and Back returns to the list.
- **A scene done again keeps its person and place and changes one thing** (`again` on `POST /api/situations/turn`). Saying the
  same scene to someone new each time never lets it get easier, and the very same one is only recited. The first turn is
  sent how it went last time and what was different the times before; its answer names the change (`changed`: something is
  sold out, the price is wrong), which goes back with each turn after. The screen says that one thing is different,
  not what: finding out is the practice. Start over with someone new starts the scene fresh. Play it again does the same
  with the conversation just finished, a rehearsal's scene included, but not a rehearsal with your tutor or Just talk.
- **What was done is kept on the phone, not the server** (`sceneHistory.ts`, `sceneHistoryStorage.ts`), like Just talk's
  memory: each scene's last conversation, for up to `SCENES_KEPT` (60) scenes a language. A rehearsal isn't listed, since its cram
  has a page of its own.

### Starting it yourself, the whole conversation, and trying again

Decided 23 December 2026, the owner choosing from a mock (option A of each).

- **Who says the first line is picked on every start screen** (`StarterChoice`: a scene, one of your own, one done again,
  a rehearsal, Just talk), and stays as it was picked last (`Prefs.conversationStart`). With them always first, the
  learner never practiced opening a conversation. Taking turns by itself was turned down: it can't be asked for.
- **A scene the learner starts is set first** (`POST /api/situations/setup`, `set_up`): who is who, and one or two
  sentences of English on where they are and why. It says what to get done and never how to say it, since the opening line
  is the practice. It goes back with every turn (`opening`), so the other person fits it, and is kept with the scene for
  doing it again. Just talk needs none: the friend has picked up. "Have Nok start" hands the first line over.
  On a scene done again the change is chosen with their first line, whoever spoke before it (`chooses_change`).
- **How it went shows the learner's lines or the whole conversation** (`SituationWhole.tsx`), on a switch. Their lines
  alone is what opens, as the short list of what to fix. The words to add and the lesson button are only there.
- **Any of the learner's lines can be tried again** (`tryAgain`): the conversation goes back to just before it and goes on
  with new answers. From How it went it's a second conversation, and the first stays in Past conversations. The lines
  before the point were judged then, so the server is told where the new ones begin (`check_from`) and reads the rest
  without judging them (`to_check`), or a correction would be counted twice. From the middle of a conversation (a tap on
  the line, then an alert, since what came after is taken out) nothing has been judged, so it all still is. What was said
  last time waits for a tap: coming up with the better line is what makes it stick. A try again isn't the scene done
  again (`isScene`), so its list entry keeps the first time's score. Finish with nothing new said goes back to How it went.
  During the conversation a round arrow beside each of their lines does it (2 January 2027, the owner: "I never would have thought to tap the chat bubble";
  their choice from a mock, over a "Say it again" button under the newest line), and tapping the line still works.
- **Past conversations are kept on the phone** (`pastConversations.ts`, `pastConversationsStorage.ts`,
  `/past-conversations`): the last `CONVERSATIONS_KEPT` (30) in each language with their feedback, as text. No recordings:
  the learner's go when the screen is left, and theirs are said by the phone's voice. One carried on after feedback is one entry: it takes the place
  of how it was then (`withConversation`'s `instead`). One can be deleted, from its row or its How it went; the corrections in it stay in Mistakes.
- **Copies on the server** (`conversationCopies.ts`, `ConversationCopies.tsx`; `conversation_copies.py`; 2 January 2027, the owner's choice after asking "does the
  app save the conversations so I can have you audit the AI responses?", over a button that shares one as a file, which they'd have to remember). Before, a turn left nothing there but what it
  corrected, so a wrong correction or the same opening every time could only be seen in a screenshot.
  - **The phone sends them, and the feedback route keeps nothing**: one way in covers the conversations from before, ones finished offline, and a correction
    marked as no mistake since, which sends its conversation again. What was sent is kept by id (`conversation-copies.json`), so each goes once.
  - A copy has what Claude was told (`told`, `finishedOf`'s own), each line with its English and what it did in the picture, and the feedback. What the friend remembers about the learner is left out.
  - **They stay for 30 days** (`KEPT`, and `COPY_DAYS` in the app, which a test holds to it; the owner's choice, the same day, as only the most recent ones need
    checking, over a year). The server deletes older ones every hour, and the phone never sends one, though it may keep it longer itself.
  - **On by default, with a switch** (Settings, Reading and listening, Texts, videos and podcasts). Turning it off asks whether the copies there go too.
    Deleting a conversation in the app deletes its copy, and one carried on takes the place of how it was; a delete that can't be sent waits, and goes before anything else.
  - **Only the audit reads them** (`/api/audit/conversations`, the MCP's `conversations` audit, `list_practice_conversations` and `get_practice_conversation`). Nothing said in one reaches a prompt, a count or a card.
- **Every word they say can be tapped while the conversation goes on** (`TheirWords.tsx`, as in How it went; 2 January 2027, the owner: "you should be able
  to get full glosses of words if possible and if not it should let you add new words to the generation queue"). It opens the texts' own word panel: what the
  word means, how it's said, and Add to deck, which sends it to the note queue. Before, a tap showed a gray line with the meaning alone.
  **A name is never a word to learn**: Claude lists the names in its line (`names`), and the ones the server is sure of (who they're talking with) are added to those, so เฟิร์น
  isn't marked as not in the deck and doesn't count toward the words a line may have from outside it.
- **A phrase in How it went can be asked about** (`AskSentence.tsx`, `SituationAsk.tsx`), by holding a word and dragging as in
  the reader, in the learner's lines, the corrected ones and theirs. It's the reader's own popup, which now takes a
  `PhraseSource` (`src/reader/phraseSource.ts`) rather than a text. `POST /api/situations/phrase` and `/ask` are sent the whole
  conversation with its corrections, so "is this what I was trying to say?" can be answered, and the server keeps
  nothing: what was explained and asked stays while the screen is open. An Ask Claude button on every line was turned down.
- **Ask about this line is under each corrected one** (`AskLine.tsx`; 2 January 2027, the owner, who had been trying to say "grilled fish": "Can we add a way to
  further discuss?"). Holding a word and dragging was there and nobody would find it. It opens a chat about the line, over the same routes, and the prompt says what to do when
  they tell it what they meant: the missing word, then their whole line with it in. Add a word picks that word from the chat and sends it to the note queue, as a review card's chat does (`ChatWord.tsx`).

### Pausing for feedback

Decided 2 January 2027, the owner ("you should be able to pause a situation for feedback and come back to the same spot later"), from a mock. Before, feedback
ended a conversation, and leaving one lost it.

- **See how you're doing is on the bar while it's paused**, beside Resume, in the place of Hold: say it in English. The screen is called How it's going: what's in
  How it went, without what the conversation could still bring out. At the bar it has how many things are found out and not which are left, at a stall not an order that
  was taken down wrong and not noticed, and no comparison of two pictures (`PictureSoFar.tsx`). Its two buttons are Done for now and Keep talking. Something to try to
  say that hasn't come up isn't counted against it (`partway` on `POST /api/situations/feedback`, `settle`), and is still there to say afterwards.
- **It's the same in every conversation, typed ones included**, where Finish in the header does it. Finish on How it's going is then the real ending, with nothing asked
  for again: a typed conversation has no other way to it, and only there do a picture's answers, Play it again and calling Mali show. While talking hands-free, Finish ends it.
  A conversation that the other person ended, or with no room left for a line and its reply, goes straight to How it went (`canCarryOn`).
- **Carried on, only the lines said since are checked** (`src/reader/carryOn.ts`): the conversation keeps its feedback so far (`Chat.soFar`) and sends where the new lines
  begin (`check_from`), as a second try does. What comes back is put together with what there was, so How it went, Mistakes' count and Past conversations have one
  conversation. Your lines shows the new ones first, and the whole conversation has all of them. Going back to a line from before takes its old verdict out.
- **Not finished is a section above the pictures** (`UnfinishedRows.tsx`), with the picture as it was left and who you'd keep talking with. It has conversations paused, left by going
  back, or cut off when iOS closed the app: one is kept each time a line is added (`useUnfinished.ts`), from the learner's first line. A × takes one away, after asking.
  The row never names someone at the bar whose name hasn't come up, or who hasn't been recognized yet (`unfinishedRow`).
- **They're on the phone** (`unfinished-conversations.json`, `unfinishedStorage.ts`): the last `UNFINISHED_KEPT` (3) in each language, for `UNFINISHED_DAYS` (7). What a friend
  remembers isn't in the file, and is read again on opening. The server deletes the recordings of the other person's lines after two days, so once a conversation is a day
  old the phone's voice says them (`goneBackTo`).

### Just talk

Decided 3 December 2026, the owner choosing from a mock: an open conversation with no scene, after
Duolingo's video call, whose partner remembers what you tell them. A card above Situations' scenes
(`JustTalkCard`, `src/reader/justTalk.ts`).

- **One friend per language, fixed in the app** (`FRIENDS`: Kasia for Polish, Mali for Thai...), so
  the card names them before the call and their voice stays the same. The app sends their roles from
  the first turn with `partner: "friend"`; the server refuses a friend's turn without them and plays
  `_CHAT` in place of the scene prompt: follow the learner, bring up something easy when it stalls,
  and end only when the learner says goodbye.
- **Call** starts hands-free when Answer by speaking is on for the language; Type instead doesn't. The mistakes to get right come first, on a page of their own
  ("Mistakes that come back").
  Feedback, words to add and the time counted are Situations' own.
- **Memory is kept on the phone, not the server** (`justTalkStorage.ts`, a file in the documents
  folder), so the server still keeps nothing of a conversation but its corrections. Up to `MEMORY_MAX` (20) sentences a
  language, written to the learner ("You spent last weekend in Kraków."), are sent with each turn
  (`memory`) and put in the cached system prompt. With it on (`remember`), the feedback call also
  returns up to five new ones (`clean_remember`: none already remembered, no em dash), kept as they
  arrive and shown under How it went with a way to forget each. No call of its own: it rides the
  feedback request.
- **What they remember** (`/just-talk-memory`, also from Settings, Reading and listening, Texts,
  videos and podcasts): the switch (on by default; off sends and adds nothing), each friend's list with
  forget, and Forget everything.
- **Today's plan** takes turns with its Speak item between a scene, a game ("Today's plan", above), Just talk and a One-minute talk (below) each time it comes round;
  a scene and Just talk open Situations, where Just talk's card is on top, and a finished call ticks it off.

### Describing a picture

Decided 31 December 2026, the owner: a picture the learner can see and the language's friend can't. They say what's in it, the
friend draws it from what they say, and at the end the two are side by side. It's a Situations conversation with a `picture`
(`startPictureChat`), so its turns, vocabulary check, feedback, corrections and Past conversations are the ones above.

- **The pictures are made of parts Claude drew** (`src/reader/picture/`): plain SVG, one function a thing, so any of them can go
  together and none is made while someone waits. A drawing by Claude is allowed as long as Opus or Sonnet 5.6 or newer made it (the
  owner's choice, 31 December 2026; "A picture of the word" above has the rule and what it replaced). A new one is shown to the
  owner before it's used.
- **Each picture has `TO_SAY` (6) things to say**, besides the color of the wall and the floor. Where a thing is, what it's
  doing and its color are only ever what the picture shows plainly.
- **Most of a picture is words in the deck, with one or two that aren't** (`MOST_NEW`; 2 January 2027, the owner: "the majority of the image
  should be recognizable, but there's no reason to block new words totally", over leaving out what a language has no card for, and over every word
  being as likely). A new one is there to ask the name of and add to the deck. What's known is `knownThings` (`src/tools/pictureWords.ts`: a note's
  meaning is one of the thing's names, and its card is known well enough to use in a sentence), which counts things, clothes and colors. A deck
  with none of them gets pictures made from everything. The same goes for the others: Moving day has one to carry or on the wall, the menu at the bar one
  dish, and the lesson one thing. A stall has the same few things each time. Picture cards in Review ask the deck's own words, so they have no new ones.
- **The start screen says when a language is down to its last few new words** (`lowOnNew`, `FEW_LEFT`; the owner's choice, the same day), which is
  when to have more things drawn.
- **The wall and the floor have a color of their own** (2 January 2027, the owner, after the friend said she couldn't draw either). They're things like any
  other (`isGround`), so they can be picked to ask about, always there, and white with nothing to say when the color isn't asked for. The friend's are paper until
  they're told, then painted in (`paintedOn`). She asks for them in a question of their own, after what else there is to ask.
- **About two in five pictures are outside** (`OUTSIDE`; 2 January 2027, the owner, from a mock): a street, a park, a beach or a farm (`SCENES`), each
  with its own things in it (`PLACES`, `picture.ts`), and no wall or floor. The sky has a color to say as a wall does (`isGround`), and there can be a sun, clouds,
  rain or a moon under a black sky, said as "It's raining" (`IT_IS`). The friend starts from plain paper there too, asks where it is first and what the weather is
  like next (`unplaced`, `weather`), and a picture is only ever in one place (`placeInstead`). What's in a room is drawn smaller outside (`SMALLER`), where
  there are houses. A new place or the weather doesn't take every new word a picture can have (`NEW_WEATHER`), or a car or a tree could never be one.
- **The friend dresses people from what she's told** (the owner's idea, 2 January 2027: "mali asks what they're wearing and you can tell her"; from a mock). A
  man, a woman, a grandmother or a grandfather (`WEARERS`) has clothes in the learner's picture (`Placed.wear`, `GARMENTS`), each another color. The friend draws them right away with their clothes penciled in,
  asks, and colors in each as it's said (`dressed`, `people.ts`). Somebody's clothes count as one more thing to tell (`undressed`), and each is scored. Each can
  be picked by itself (`WornId`, "man.shirt"); a tap anywhere else on them picks the person (the owner, the same day). Clothes lying about and dressed people aren't in one picture, since
  "the red shirt" would be either. When too many of the words would be new, people look as they always did and nothing is asked of their clothes.
  A jacket, a tie, a scarf, socks, a hat, glasses or a bag they're carrying is now and then added to an outfit (`EXTRAS`), two at the most.
- **The app says which drawings it has** (`DRAWS`, sent as `draws`), and the server leaves out of a reply whatever is newer (`Thing.since`), so the friend
  never draws something in an app that can't show it. A new set of things counts it up.
- **Everything asked for is there to be seen.** A drawing can't show that something is missing, so nothing in a picture has to
  be described as not there.
- **The friend is never told what the picture shows** (`pictureSent`, `Picture.shows` in `describing.py`): a turn has how many things
  there are to say and what has been drawn, or Claude would draw what's there whatever was said. Each reply comes with what it
  changed in the drawing (`draw`), held to what the app can draw: `picture_catalog.json`, made from the app's own list by
  `npm run catalog:picture`. The friend says so when
  something can't be drawn, a thing or what's said of one (a dog that is eating), and asks to hear a line again that makes no sense.
- **Noodles are never in a second bowl** (`one_bowl`, `describing.py`). Their drawing has its own, so noodles the friend puts in
  a bowl or on a plate stand where it was, and it's rubbed out unless it holds something else.
- **A thing waits beside the friend's drawing until they're told where it goes** (2 January 2027, the owner, asked where a dog was
  that was already drawn in the right place; picked from a mock, over at the edge of the friend's paper and in their question).
  Saying "there's a dog" puts a dog under "Where does it go?" (`Placed.waiting`, `PictureWaiting.tsx`), and any place they give
  puts it in: on the floor and next to somebody too, which aren't told apart. Furniture, people and what's on the wall have one place to
  be, so they go straight in (`needsPlace`). The friend asks where something is only while it waits. A conversation from
  before this has no `waits` and is drawn as it was.
- **Anything but a person can be any of 11 colors**, and so can what a person has on (2 January 2027, the owner, who said a red door and got the blue one every door
  was: "anything could be any color"). About half a picture's things, `TO_COLOR` (3, or 2 beside somebody dressed), have a color they don't usually have (the
  owner's choice, the same day), so there's always a color to say that can't be guessed. What a thing usually is (`usual`,
  `things.ts`) needn't be said, and is right by any name for it. `PAINTED` (`parts.ts`) says which of a drawing's own colors change. A few
  colors are never given because the thing would look like another: a purple mango is a plum (`MISTAKEN`). The app sends how much has been
  told (`told`) and which things have a color still to say (`uncolored`), never which color; an app from before that sends
  neither.
- **No two are alike, and the words still come back** (2 January 2027, the owner: "extremely dynamic so no two exercises feel like
  you're doing the exact same thing, even though you're getting rote practice in too"). Which room it is, what there's more of in it
  and what has a color are drawn by lot (`makePicture`). Each thing that stands by itself gets a place across the room (`arranged`,
  `Placed.at`), which the friend's drawing uses too, so a door isn't always on the left. Of many made, the one least like the last
  6 pictures is used (`sameness`), after as much as fits of what was missed.
- **How close it is is worked out in the app** (`compare`), not by Claude, and is about the drawing. The feedback is told what's
  different (`finishedOf`) only to say how each would be said in the language (`said`).
- **"Listen and speak" or "Show text from the start"** is asked before each one (`PictureStart.tsx`). The first is hands-free, and each of
  their lines is heard before it's read: its text shows once the learner has answered it, or taps Show the text (the owner's choice, 2 January
  2027, over nothing to tap before then: a question that wasn't caught couldn't be answered). "Heard only" in the menu isn't read for a picture, and
  isn't offered on its start screen.
- **Both pictures stay above the lines while they scroll** (`PictureTalk.tsx`). The learner's own is the full width with the
  friend's drawing under it, and the two go side by side where that would leave no room to read a line: a small phone, large
  text, the keyboard up (`fitInTalk`).
- **How it went starts with two scores**, the drawing's and the learner's lines': "cat, table, sleep" can get a drawing right, so
  the drawing's alone would teach that it's enough. Then the two pictures, what's different ringed, and how to say each of those,
  with a button to hear it.
- **The same picture again comes first while there's something to put right** (`pictureAgain`, `worthAnother`; the owner's choice,
  31 December 2026, over only a new picture). The learner has just heard how it's said, and saying it themselves is what helps: a
  review of 15 classroom studies found more from getting learners to put their own sentence right than from saying it right for
  them (Lyster and Saito 2010, its abstract). It starts from an empty drawing, with nothing on screen of what was said before. Then
  how it went has the last try's scores beside this one's, and what's right this time.
- **What was missed comes back in the next pictures** (`src/tools/pictureMarks.ts`): the thing, where it was, its color or what it was
  doing, and any word asked for (in [brackets], or by asking what a thing is called), tallied like a tool's patterns (`marks.ts`), so it fades and never touches a card. A
  second try takes nothing off the tally, since saying it right a minute after hearing it says little.
- **The friend says it back whole** when a line was only loose words or had a slip ("Ah, the cat is sleeping under the table"), and
  never says that it was wrong. The feedback doesn't call such a line right, except a short answer a speaker would give.
- **Corrections from other conversations aren't brought back before one**, as they are before a scene or an evening at the bar: there's
  no plan to follow, only what's in the picture.
- **A server from before pictures answers as if there were none**, so a turn with no `draw` is refused with the update message
  (`readTurn`).

### Asking for a word

31 December 2026, the owner's idea: asking what something is called is a skill of its own, so it's something the learner says, in the
language, and is answered by the person they're talking with. From a mock.

- **In a picture, a tap on a thing picks it** (`placesToTap`, `usePointing`), the wall, the floor and each piece of clothing too, with an outline around it, and a row over the microphone
  says "Ask what this is called". The learner's next line goes with it (the line's `about`), however it's said: held, hands-free or typed.
- **The friend is shown that one thing and nothing around it** (`shown_as`, `INTRO` in `describing.py`), so there's still a picture to
  describe. They say the word in a sentence and ask something that makes the learner use it, and draw nothing for it until they're told.
- **The question waits behind "How do I ask?"**, to be read and heard (`askWord.ts`), so asking stays something to come up with. A
  person isn't asked about as a thing ("What's this called?" is rude of someone in Thai): the question for them has the English word.
- **Any other conversation has "How do I ask for a word?"** under its microphone or box, with an English word to change. The person they
  talk to answers it as a helpful speaker would (`_PLAY`, `_CHAT`), then goes on so the word is needed.
- **Asking counts as a right line**, judged as a question like any other. How it went has each word asked for (the feedback's
  `called`), whether it was used after (`askedWords`), and Add to deck, which sends it to the note queue.

### Moving day

31 December 2026, the owner, from a mock: the friend carries the learner's things into a new room, one at a time, and each goes where
the learner says. The learner decides, which the owner picked over the friend describing a room for the learner to set out. It's a
Situations conversation with a `picture` whose `game` is `move` (`src/reader/picture/moving.ts`, `moving.py`), and so has everything above.

- **The learner has to say what each thing is** (the owner, 31 December 2026, over the mock's friend holding one up and asking "Where
  does this go?", which "on the bed" answers with no noun). All four wait in view and the friend asks what to bring in next, so the
  noun is what says which. Told only a place, or "this", they ask what goes there. They never say a waiting thing's name first.
- **The friend sees the whole room and what's waiting**, so a tap is pointing, not showing, and is for asking what something is called.
  Once they've said, they ask what's next, never where that one goes: that could be answered without the word just learned.
- **Three place words to use** (on, under, in), checked off as things are put there. The room always has somewhere for each. One the
  learner asked for that turned out to be taken counts as used: they said it.
- **The app decides what's possible and Claude only says it.** Which things are carried, where there's room (a basket and a chair hold
  one, a bed and a table three) and whether a cat is in the way are worked out on the phone and sent with each turn (`movingSent`). A
  reply that puts something where it can't go is sent back once, then the thing stays where it's waiting.
- **Once, the place the learner names has a cat asleep in it** (`MovingDay.cat`, from the second or third thing on), so they have to
  think of another.
- **How it went** has the place words used, the learner's lines, the room, and a sentence for each place word not used.

### Spot the difference

31 December 2026, the owner, from the same mock: the learner and the friend each have a picture of the same place, three things in them
aren't the same, and the learner asks about the friend's to find which (`game` is `differ`; `src/reader/picture/differing.ts`,
`differing.py`). The other games have the learner tell; this one has them ask, and listen to the answer.

- **Claude has only its own picture**, and is never told the learner's or which things differ. It answers what it's asked and offers
  nothing more. What it says of its picture comes back with the line (`draw`), and a line that isn't true of the picture is sent back once.
- **A thing counts as found when the learner says so and the friend has said how it is in theirs**, so it can't be guessed. Before
  that, the note says to ask about it first, or to ask more. A thing that's the same in both says that.
- **Three differences** (`TO_FIND`), of different kinds while there are enough: a color, what something is doing, where it is, one thing
  not there, a piece of somebody's clothes in another color. Nothing is only in the friend's picture, because the learner says which by tapping their own.
- **Finding the third ends it, on the phone.** A tap isn't a turn, so there's no closing line from the friend.
- **How it went** has what was found, the learner's lines, both pictures with all three ringed, and how the friend would say each that wasn't.

**For both of these**, what was missed comes back (`pictureMarks.ts`): a word asked for, a place word not used, a thing not found. The server
answers with the `game` it took the turn for, so one that doesn't know it is refused with the update message (`answersGame`). A picture
to describe has no `game`, as in conversations kept from before there were others.

### At a stall

31 December 2026, the owner, from a mock: a stall the learner is standing at, and a seller who sees all of it too. There are three
(noodles and a drink, clothes, fruit), listed as tiles since more can be added. Also a Situations conversation with a `picture`, whose
`game` is `shop` and whose `stall` says which (`src/reader/picture/stalls.ts`, `selling.ts`; `stall.py`, `selling.py`).

- **Pointing and saying "I'll have this" is enough** (the owner, 31 December 2026, over a seller who won't take an order without the
  thing's name: it's useful to practice). The seller says the name back, and How it went has each line said pointing beside the same one
  with the name in it (the feedback's `named`). Moving day is the one where a thing has to be named.
- **The seller sees the whole stall**, so what's tapped is what "this" means, in any line: to order, to ask the price or what it's called.
- **"What can I say?" waits behind a button**, as "How do I ask?" does, with a few lines about the thing pointed at, each heard
  (`stallLines.ts`, written out for every language, with each one's own word for "this").
- **One line in English under the picture says what the picture can't** (`stageNote`; the owner, 31 December 2026, from the mock). Noodles
  with no chili look like noodles, so it says "You asked for no chili." A drawing leaves out whatever could be taken for the missing
  thing, such as green onion that looks like chili.
- **The first bowl of noodles comes wrong**, with chili when none was asked for or the other way round. The phone does that (`after`), and
  Claude hears of it on the next turn as something the seller hasn't noticed. The picture shows it, the line under it says what was asked
  for, and the learner has to say so. Paid for as it is, How it went says how to say it.
- **Each thing the seller asks follows from what's been said.** In the mock they asked about ice before any drink was ordered, and the
  owner took it for an odd way to offer water (31 December 2026). A drink is asked about first (น้ำอะไรดีคะ), then the ice.
- **The app decides what's on the counter, what it costs and whether it's paid for; Claude only says it.** Its reply has what the line did
  (`did`: ordered, lowered, put right, paid), and one that doesn't fit is sent back once (`problem`), then left out (`clean`). Prices are in
  the money of where the language is spoken, and each one at the clothes stall can be lowered once.
- **A thing that isn't sold there** is answered as a real seller would, and offered nothing for. Something that makes no sense is asked about.
- **A new stall needs nothing on the server**: the phone sends what's on it, how it's sold and what to know about it. It takes its things in
  `stalls.ts`, their drawings in `stallParts.ts`, and a line for its start screen in `StallStart.tsx`. The types and tests ask for the rest.

### Meeting someone

1 January 2027, the owner, who wanted a general conversation with somebody rather than another shopkeeper, from a mock: a stranger at a
bar, whom the learner gets to know. Also a Situations conversation with a `picture`, whose `game` is `meet`
(`src/reader/picture/meeting.ts`, `strangers.ts`, `bar.ts`, `faces.ts`; `meeting.py`, `strangers.py`).

- **The conversation is open.** There are five things to find out (name, hometown, job, something they love, something they can't stand),
  asked in any words and any order, and everything else is made up by Claude as it comes up. They never volunteer one of the five, but
  they do say things that make one easy to ask about.
- **Nobody walks in, and the learner calls their friend afterwards to tell them** (the owner's choice, 2 January 2027, from a mock, over the friend coming
  over when asked, and over them walking in partway, which is how it was). Walking in cut a conversation short, and telling the five facts one by one
  with the stranger sitting there felt like a quiz about things never asked. So the evening goes on until the learner says goodbye or taps Finish, nothing
  counts lines, and not one of the five has to be found out. Saying it again from memory is still the practice, and it's the call below.
- **An answer is followed up before anything new is asked** (`FOLLOW_UP`, `describing.py`, Just talk too; 2 January 2027, the owner: asked about
  their day, they answered, and got "Interesting!" and "what's your name?", which felt like steering). A short answer to a question isn't a stall, and
  the things to ask the learner about aren't a list to get through.
- **Somebody new starts in one of a dozen ways** (`OPENINGS`, `meeting.py`; 2 January 2027, the owner: "every bar convo seems to start this way, with them remarking on
  how crowded it is"). Asked only for an easy remark about the place, Claude always made the same one. Which it is follows from who they are, so asking again gives the same one.
- **Who it is is random, and fixed before the first line** (the owner asked, 1 January 2027): a face with its clothes, a name, a hometown,
  a job, a love, a hate and a way of being (`MANNERS`), sent with every turn so they stay the same person. Jobs and likes are ones with a
  drawing already made for cards, mostly (`MOSTLY`) words the learner knows. Somebody new never looks like anyone who comes back (below) or was met in
  the last four conversations, or has their name. What they love or what they can't stand is true of the friend too (`shared`), for the call to find out.
- **What they've told is there to read and hear again.** A town is in its bubble as it's spelled there (หาดใหญ่, with Hat Yai under it where
  there's room), and so is each name on its plate, since "Hat Yai" says nothing of the tones (the owner asked, 2 January 2027). A tap on a
  full bubble or a name opens the line that filled it (`lineTelling`), in their voice, as a job or a like in a bubble is only a picture.
- **Claude is told what the picture shows**, so the learner can talk about it: how they look, what they drink and what's on
  the table.
- **What they understood of the learner is shown**, going by the words that were said and not by what was probably meant: a dog said with
  the wrong tone is a horse in the strip. Nothing points it out. It's for the learner to notice and put right, and How it went has both
  words side by side to hear (the feedback's `mixed`). The strip has a label before each ("Pet: a dog"), and afterwards it's a sentence, "You have a dog."
  (the owner's choice, 2 January 2027, over labels in both places; `aboutYou.ts`, the server's `said`).
- **The phone works out where things stand from what each line did** (`eveningOf`), and Claude only says it. A name counts as told when it's
  in their line, marked or not.
- **They never sound like the friend**, who is the next one to talk to: a line has the voice of its own speaker (`turn.voice`). Greek, Norwegian and
  Russian have no second voice of the friend's gender, so the stranger is the other one there (`gendersIn`).
- **An empty bubble gives two ways to ask for what goes in it** (`barLines.ts`, written out for every language). Somebody older is asked formally where the language does that.
- **Mistakes from other conversations come back here** ("Mistakes that come back"), since anything can be asked about. The ones to get right are shown on a page before going in.
- **Up to 80 lines**, more than the other conversations (`MEETING_LINES` and the server's `MAX_LINES`).
- **The drawings are a copy of the cards' own** (`barDrawings.json`, `npm run catalog:bar`), so a card's drawing that changes needs that run
  again. A new face goes in `faces.ts` and `PEOPLE`, a new thing to order in `foods.ts`, and the owner sees it first.
- **An app from before 2 January 2027 still has the friend walk in**, and sends who they are (`friend`) for it. The server keeps that for it (`FRIEND` in `meeting.py` and
  `regulars.py`), and it can go once no phone has such a build. A conversation kept from then opens with the friend's lines under their own name.

**Telling the friend** (2 January 2027; `tellFriend.ts`, `last_night.py`). How it went says what was found out, and only that, then has a button: "Tell Mali
about Fern". It starts an ordinary Just talk call, on the normal call screen, that is also sent the evening (`last_night`): what the learner found out, what they
didn't, and what the friend has in common with that person if the learner knows it.

- **The friend asks openly** how last night was, and goes on from what the learner says. They're told what happened only to make out a word that came out
  wrong or a name the phone wrote down wrong. They never say any of it first, never hint at it, and don't ask about what the learner never found out.
- **The feedback has it too**, so a name the phone wrote down wrong isn't taken for a mistake.
- **It's kept with the call** in Past conversations, so that a line of it can be tried again.

**Someone you met comes back** (1 January 2027, the owner, from a mock; `regulars.ts`, `remembered.ts`, `regularLines.ts`; `regulars.py`).
A few days after all five things were found out about somebody, they're at the bar again, and the learner talks from what they remember of them.

- **The start screen says they've met, and when** (the owner's choice, over saying nothing and leaving them to be recognized). It shows who
  it is and gives nothing else away. Meet someone new is always there instead.
- **Remembering is the practice**, so the bubbles start empty and fill with what the learner says from memory and has right, or is told
  again. An empty one gives a start to guess with ("Are you still a …?") and a way to ask again, never the answer.
- **One or two things have changed** (job, love, hate), settled before the first line, never their name or hometown. That's what "still",
  "now" and "not anymore" are for. Claude is told both, and the server sends back a line that lets a guess about the old one pass.
- **The friend can be told about them too**, and then what's different is what's told ("She's a teacher now. She was a nurse.").
- **They remember the learner too**, with what was misheard last time still misheard until it's put right.
- **How much was remembered decides when they're there next**: after 3 days at first, then 7, 14 and 21 (`WAITS`), by study days. Four or
  five of the five moves it on, one or none moves it back. It's kept beside them and moves no card's date.
- **What the learner never found out had changed stays as it was** for the next time, since that's what there is to remember.
- **They're kept on the phone** (`people-met.json`, `regularsStorage.ts`), up to four in each language, always leaving a face for somebody
  new. Until the first is kept there, they're read from Past conversations. Their part of it is sent with each line of a talk with them.
- **An older server takes them for somebody new**, so a returning person's line has to say what was remembered (`recalled`), or the
  conversation says the server needs updating.

**The menu** (1 January 2027, the owner, from a mock; `foods.ts`, `menu.ts`, `orders.ts`, `orderLines.ts`; `bar_menu.py`, `ordering.py`).
One lies on the table, and the learner can order from it. Ordering is optional: an evening can be had without it.

- **The food is words from the learner's own decks** (the owner's choice, over the bar snacks there were first): eight things, mostly ones
  known, one still to learn where the deck has any (or else one it hasn't got), then other food, with the bar's own snacks filling in. They're drawn as the
  cards have them, on plates. Where a card shows a live fish, raw meat or a raw potato, the menu has a grilled fish, skewers or fries.
- **It has pictures and prices, and no words.** What something is called is the learner's to know or to ask. A tap points at it, and the
  line sent says "this one", as at the stalls. A word asked for is in How it went, and changes no card.
- **A waiter takes the order, heard and not drawn** ("Waiter" over the line, with a voice nobody else there has where the language has
  one). The phone works out what's on the table, who has which glass and what it all comes to (`Tab`), and every turn tells Claude. The
  server sends a line back that gets one of them wrong, like an amount that isn't the total.
- **Two dishes fit on the table**, and then the menu is gone. A drink takes the
  place of the glass in front of whoever it's for, so "two beers" is one each.
- **Every glass can be tapped too** (2 January 2027, the owner). It's picked as a dish is, and a picked glass says whose it is: the line
  is sent with the drink in it (`about`) and who it's in front of (`glass`), so Claude reads "pointing at Ploy's beer", and a server
  from before this still knows the drink. What was in a glass when the learner sat down can be ordered again at its usual price though
  it isn't on the menu (`onOffer`), and What can I say? has "The same again, please." for one's own and "I'll have the same" for theirs.
- **The first dish is the wrong one about half the time** (`wrongDish`, decided before the first line). A line under the picture says what was
  ordered, since a picture can't, and the learner has to say so or keep it. It's never the thing that person can't stand.
- **Food for the stranger goes by what's known of them.** Ordered what they can't stand, the stranger says so and it isn't brought, and How it went says so
  only if the learner had been told. Ordered what they love, How it went says the learner knew.
- **The check is a number to catch.** The waiter's line has no text until the learner picks what it came to out of three amounts that
  sound alike (`amountsNear`, `CheckAmounts.tsx`). Paying doesn't end the evening. Saying goodbye with something not paid for, the stranger mentions the
  check once, and the learner can leave all the same.
- **Either side can be older.** An app from before the menu sends none, and the server has no waiter then. A server from before it answers
  with no `order`, and the app takes the menu off the table.

### A lesson

2 January 2027, the owner, who asked for "the pedagogical ideal of what a tutoring session should be" in Situations, from a mock: a lesson with a
tutor at a table, with a notepad between you. Also a Situations conversation with a `picture`, whose `game` is `lesson`
(`src/reader/picture/lesson.ts`, `counted.ts`, `pad.ts`; `tutoring.py`, `tutor_lesson.py`, `counting.py`). The first one is in Thai, on counting
at the market with ลูก, ใบ and แก้ว. `gamesIn` says which languages have one.

- **The tutor speaks only the language** (the owner's choice, over explanations in English as she goes). Short English is on the pad, and **Why?**, once
  a word has been told, opens a real explanation in English, where the learner can ask something of their own (`LessonWhy.tsx`).
- **The tutor is somebody new in each language** (the owner's choice, over the friend, Mali, teaching it), in a voice of their own. The friend is who you tell about it afterwards: How it
  went calls them (`lessonTold`), and they talk about things that have the learner use the words, without testing them.
- **A notepad, over a whiteboard** (the owner's choice, from the mock).
- **A word never learned is taught first, never hinted at** (the owner: "I just really don't know a lot of the classifiers by heart yet"). A picture finds
  out whether it's known, with "I don't know this one" to press. Then she says it with things it counts, and the learner says it right back, chooses it among
  the three with the words on the pad, and says it from memory. At most three words a lesson.
- **Help comes a step at a time, for a word already met**: something to fix, where the gap is, two to pick from, and then it's told and asked for again a few
  minutes later. "Give me a hint" goes one step on.
- **The first step says plainly that there's a mistake** ("Almost. What would you change?"). She never pretends not to understand as a hint, because that
  doesn't say that a correction is wanted (the owner asked, of the mock). When a word really can't be made out, the pad asks "Did you say this?",
  and nothing is put right until it's settled.
- **อัน is never a mistake.** She understands it, then gives the usual word.
- **Whether something was counted right is worked out in code** (`counting.py`), not by Claude, so a right line is never called wrong. Claude is told what
  the line was and what to say next, and only says it. The phone sends what each answer would lead to (`after`), so both agree on where the lesson is.
- **How it went** has each word, "On your own" or "With help", by the last time it was asked for. The next lesson starts with the ones that needed help
  (`lessonMarksStorage.ts`, on the phone only). No card is graded.
- **It's offered in its course unit** (At the market, `LESSON_UNIT`) with the other practice, and the course never waits for it.

### A role-play

2 January 2027, the owner, who asked whether the lesson could "morph" into another situation and the tutor then go over how it went, from a mock. Also a
Situations conversation with a `picture`, whose `game` is `play` (`src/reader/picture/play.ts`, `stage.ts`, `dream.ts`; `role_play.py`, `played.py`,
`acting.py`). Only where there's a tutor, so only in Thai for now.

- **It can be anywhere** (the owner: "so dynamic as to cover all of these situations without having to manually create them in code", outfits and settings
  included). The learner says where, and Claude writes it in one request: who the tutor plays, three things to get done, what she knows of the place, and how it looks.
  It looks like what it's put together from: the sky, the ground, what she stands behind, what she wears, and up to six things from Franki's own drawings. An outfit there are no parts for gets the
  closest. The app and the server share the list of parts through the API's types, so one the app can't draw fails the typecheck.
- **You go to the place, and she's there in costume** (the owner's choice, over the place coming to her table).
- **The way there is a dream** (the owner's idea): her table sways and fades, clouds close over it, and she's at the place when they part. It takes about 1.9 seconds, 1.4 on the way
  back. A tap skips it, and with Reduce Motion it's a plain fade.
- **A thing there's no drawing of is drawn by Claude and shows right away**, and How it went has "Looks wrong" for each new one, which has it drawn anew
  the next time (the owner's choice, over waiting for their OK). They're made while the learner reads what there is to do, and the server keeps them for other places.
- **She doesn't interrupt in the place.** Back at her table, up to three of the learner's own lines are put right, one at a time, each a step at a time as in a
  lesson: "What would you change?", a hint, and then the line is told. Which ones comes from the usual feedback on the lines, asked for on the way back, the wrong ones before the nearly right.
- **Claude judges whether each goal got done**, since no code can for a place it has never heard of. So a goal can be put right with a tap in How it went.
- **The phone keeps the role-play**, as with the other games. Each turn sends the whole of it with where it has got to, and only the lines since coming back
  once they're back at the table.
- **Each place has a record** (`playRecord.ts`, `playRecordStorage.ts`, on the phone only): what got done, how many lines were right and how many needed help. It says when the
  place is worth doing again: the next day with help, in 4 days if nearly, and in 9, 21 and then 45 days when it goes well each time. It's a timing of its own (the owner left that
  to us): FSRS counts one fact remembered or not, and a role-play is dozens. No card is graded.

### A drill

2 January 2027, the owner ("I want to practice using leeow a lot so the tutor has me drill it with a bunch of different sentences"), from a mock. Also a
Situations conversation with a `picture`, whose `game` is `drill` (`src/reader/picture/drill.ts`, `src/tools/drillSubjects.ts`; `tutor_drill.py`, `drilled.py`,
`drilling.py`). Only where there's a tutor, so only in Thai for now.

- **One thing, said in sentence after sentence, each one different**, with less talk from her than in a lesson. First each use by itself, then all of them mixed, where nothing says
  which one it takes and the answers are the learner's own.
- **What there is to drill**: what was hard lately (the uses that needed help in an earlier drill, and the grammar points corrected in conversations), what a lesson taught, the small words the
  grammar book has the uses of, and anything typed, whose uses Claude finds. The app's own uses come first because they were checked.
- **The learner picks which uses and for how long.** A word with seven uses starts with the three furthest apart, or with the ones that needed help the last time.
- **Claude writes every round before it starts**, several requests at once, and code checks that each answer has what's drilled in it and no more than a word the learner doesn't know.
  Where the grammar book can tell which use a sentence has, the phone drops a round that has another one. So most of what she says costs nothing and is there at once: Claude hears only an answer
  that isn't one of those written down.
- **"Until I stop" has more written as it goes**, once four are left (`useDrill.ts`). When they don't come, the earlier ones are asked again.
- **Help comes a step at a time**: how this use is said, beside the thing to answer with, and then the sentence, to say back. One that needed help comes back once, three rounds later.
- **The phone keeps the drill** and decides what's asked next, as with the other games. Each turn sends only the round being answered, the next one and the last four lines.
- **How it went** says how many sentences there were and which uses came without help. From there it's one tap to drill only the ones that needed help, or to talk with the friend, who is told to lead to it
  (`focus`, as in a scene that practices a grammar topic).
- **How each use went is kept on the phone** (`drillMarksStorage.ts`), for what the next one offers. No card is graded.

### Which one did you say?

31 December 2026, the owner, from a mock: the learner says the word for a picture and the friend draws the word they heard, which with
the wrong tone is another word. Thai only, with six words in three pairs, one rising and one falling: tiger and shirt, white and rice,
look for and five (`src/reader/picture/tonePairs.ts`, `src/ui/tools/TonePairs.tsx`). It's on the list with the pictures, though it isn't a
conversation: nothing is sent to Claude, and no take leaves the phone.

- **The app says which way the voice went and nothing else** (`whichWay`, Speaking, "Almost level"). Only pairs of a rising and a falling
  tone are used, because those two are far enough apart to tell; low, mid and high aren't. It doesn't check that the word itself was
  said, so the screen never says that it was.
- **When it's neither, the friend can't tell which**, rather than drawing the nearer one. A word said flat drifts down by itself, so a
  fall has to be a big one.
- **The word waits behind "Show the word"**, with its recording. After each one there's the pitch over the voice's, and both words of
  the pair to hear.
- **A round is four words**, the ones missed before first (`markPair`, the fading tally the other drills keep). The score is how many were
  drawn right the first time; Say it again is practice.
- **It needs the module that reads a recording's samples** (`canDecode`), so a build from before it doesn't list the game.

## One-minute talk

23 December 2026, the owner, from a mock, option A (in Today's plan). A comparison with other courses found that Franki practiced saying new
things but never saying the same thing faster, which is what fluency practice is: repeating one topic, with a little to fix between tries.
A tool in Practice (`TalkTool.tsx`; the rules in `src/reader/talk.ts`) and a turn of the plan's Speak.

- **One topic, a minute a day, on three different days, then once more six weeks later** (`TALK_DAYS`, `AGAIN_AFTER_DAYS`). One talk a day in each
  language, however many times the tool is opened. The topics are a fixed list anyone can talk about (`TALK_TOPICS`), with three questions each in English:
  ideas for what to say, never words in the language. Another topic sets one aside, asking first once a day of it is done.
- **What's heard isn't shown while they talk**, or they'd read themselves and correct as they go. The screen has the time left, the sound's level and the questions.
- **A pause never ends it.** Only the minute, Stop, or leaving the app does. iOS closes a microphone that hears nothing for a while, so it's opened again
  and the pieces are joined (`useTalkMic.ts`, `talkHearing.ts`). Under 20 seconds, or with no words heard, isn't a day.
- **At most two things to fix** (`MAX_FIXES`, `POST /api/talk`, `talk.py`), after days 1 and 2 only, and shown again before the next day. Claude picks what most got in the
  way of being understood; more than two aren't used the next day. They're kept with the other corrections ("Mistakes that come back").
- **The third day compares instead:** words a minute, pauses over 2 seconds, and the first and last recordings to play. The words are split by the server's own
  tokenizer, as Thai has no spaces, with no Claude call that day. Words a minute comes from what the phone heard, so it's close, not exact.
- **The recordings stay on the phone** (`talkStorage.ts`), 16 kHz so a minute is about 2 MB, and only while they can still be played: all of a topic's
  while it's under way, then its third day's until it comes back. What was heard goes to the server to be checked and is dropped after. A talk given with no connection is kept, and checked when the tool next opens.
- **It needs Answer by speaking** for the language. The time talked counts as speaking (`kind: talk`), and nothing here rates a card.

## Audio lessons

Decided 15 November 2026, the owner's idea: a guided audio course in the manner of a prompt-and-answer
language course, for the car or a walk. French first, as an experiment, then Thai and every other language but English, whose
speaker is the narrator (`LESSON_LANGUAGES` in `lesson_service.py`, and the app's in `src/reader/lessons.ts`; another
language written with spaces needs only its voices). Thai and Japanese have no spaces, so `lesson.tokens` cuts Thai into
words with newmm and Japanese as the reader splits a line (`japanese.words`), for pauses and for checking mixes; their
parts are joined with no space; Japanese's request asks for kanji and kana, never romaji, and the polite です/ます form
(Japanese added 17 November 2026, the owner's decision); and every phrase carries the learner's chosen polite particle (ครับ or ค่ะ, below). Not a replay of the
texts: a lesson teaches 3 to 5 new phrases on a scene the owner types ("ordering a coffee"), from
outside the deck. Nothing here grades a card or writes a note (the deck is read only for the dialogue's
vocabulary check, below); what the learner says
aloud is never heard by the phone.

- **Claude chooses the content; code builds the lesson** (`lesson.py`). Claude writes a title, a
  short dialogue and the phrases to teach, each split into parts (`lesson_writer.py`). Generate, then
  verify: a phrase is kept only if its parts, put back together, are the phrase, and a plan with fewer
  than 3 kept phrases is asked for again once, then fails. Everything about how the lesson runs
  (`build_script`) is code, so the spacing is exact and the narrator's English is fixed text:
  the dialogue is played once; each phrase is said, its meaning given, built up from its last part
  to the whole (backward build-up) with a silence after each step to repeat, then asked for in
  English with a silence to answer; earlier phrases are asked again after 1, then 3 more phrases
  are taught (a recall the phrases run out before reaching is dropped, 18 November 2026, the owner: the closing pass felt like the same question over and over). Five phrases make about four to five minutes.
- **The lesson builds on itself** (16 November 2026, the owner: it felt like five separate phrases).
  The phrases are written as a ladder in the order they come up in the dialogue, each reusing words
  from an earlier one. After the last is taught, up to 3 `mixes` are asked: new sentences made only
  of words from the taught phrases (`clean_mix` drops one with any other word, since the model
  doesn't always keep to it). The lesson then closes with a role-play instead of replaying the
  dialogue: the learner is the first speaker, the narrator gives each of their lines in English,
  a silence follows and the native voice answers; the other speaker's lines are played.
- **The role-play never asks for what wasn't taught** (18 November 2026, the owner, after a lesson on "can you say that again", "soon" and "don't forget"): the narrator said "first speaker" while speaker B opened the conversation, a "put them together" sentence was just "soon, don't forget", and the role-play asked for A's lines the lesson never taught. Now the request has A speak first, and the narrator says "first" or "second" as the dialogue really runs (`_role_play`). A line of A's made only of words the phrases taught is asked cold; any other is said by the native voice first and then repeated in a silence, with one narrator line saying so. A lesson on the learner's own words drops a mix that is only whole phrases in a row (`_is_phrases_end_to_end`; not applied to written lessons, whose phrases can make a sentence), and both requests say a mix is one complete sentence a person would say. The request also keeps A's lines short and built from the phrases.
- **A lesson opens by asking for phrases of earlier lessons** (21 November 2026, the owner; `earlier_phrases` in `lesson.py`). Inside one lesson a phrase is recalled minutes apart; this asks across days. Before the dialogue the narrator says "First, some phrases from earlier lessons." and asks for one phrase from each of the lessons 1, 3 and 6 back (`RECALL_GAPS`, counted in lessons heard), a different phrase each time a lesson comes back, never one this lesson teaches. Only a lesson played to the end counts: the app says so when one finishes (`POST /api/lessons/{id}/heard`, `lessons.heard_at`, the last time; each time through is also kept as listening in `heard_media`, so a week keeps its time when a lesson is heard again or deleted; held on the phone while the server can't be reached, `heldReader`), since the server otherwise knows only when a lesson was made, and a learner is never asked for what they weren't given. A lesson played before this was kept has no `heard_at` and isn't asked for until it's played again. Not the closing pass that was removed: that asked the lesson's own phrases once more in the same sitting.
- **Each phrase does a different job** (18 November 2026, the owner: "How Are You?" came out as "how are you" said over and over). A narrow scene gave four phrases that were one question with a word added, and every phrase is heard many times (taught, built up, asked, recalled), so the repeats filled the lesson. The request now asks for different jobs (ask, answer, ask back, react, thank), reaching to what comes before and after a narrow scene, and the ladder rule asks for at least two words the earlier phrases lack. Prompt only: a code check on word overlap was tried and flagged real ladders ("Please" then "The check, please"), so it was dropped.
- **A written lesson is checked for craft and read by a second model** (26 November 2026, a QA run of six generated lessons in French, Thai, Japanese, Russian and German). Code could prove only that parts re-join and mixes use taught words, and that let through new sentences that were nonsense (a Japanese "Is the platform Tokyo Station?"), lessons of the minimum 3 phrases, 4-word phrases taught in one piece, phrases the dialogue never says, and prices or times from B that the learner was never taught to follow. Now `lesson_writer.craft_problems` asks again for fewer than `lesson.TARGET_PHRASES` (4) phrases, a phrase of `LONG_PHRASE_WORDS` or more in one part, a phrase not in the dialogue word for word, and a line for A over `A_LINE_WORDS_SPACED` / `_UNSPACED` words. These are soft: after `MAX_ATTEMPTS` the plan with the fewest problems is kept, never refused (a hard `problems` failure still drops it). `claude_plan` and `claude_given_plan` then have Sonnet (`MODEL`) read the plan as a native speaker (`_review_claude`, one more call, no more than a few hundred tokens out): a flagged mix is dropped (a lesson is fine with fewer), and a flagged phrase or dialogue line goes back in the retry request under `REVIEW_KEY`, so no new parameter reaches `make_lesson`. A lesson on the learner's own words ignores phrase findings, since the phrases are theirs. A review that fails or can't be read leaves the plan as written. The request also asks for one phrase that is B's key line (not for Thai, whose every phrase carries the learner's polite particle), a title saying what the learner can do, and mixes only if they pass a native speaker's check. The closing role-play no longer replays the dialogue when Claude wrote a second conversation (`Plan.roleplay`, `lesson.clean_roleplay`): A's lines must be made only of taught words and put together in a new way, never a taught phrase, a mix or a line of the dialogue (compared without case, spacing or punctuation), at least `MIN_ROLEPLAY_A` of them, or the whole conversation is dropped and the dialogue is acted out as before, since B answers what A says. A lesson with none is asked for again (`craft_problems`) and the reviewer reads the role-play too; Thai's particle and "I" check covers its lines. A code check for "two phrases side by side" would not have caught the QA run's examples: they are pieces of phrases, not whole ones.
- **A lesson can teach the learner's own words instead** (18 November 2026, the owner's cram: words
  from a tutor lesson, to use at the next one). `POST /api/lessons` takes `phrases` (each a card's
  word and meaning, up to `lesson.MAX_GIVEN`, 15), and the scene is then the situation they're for (a
  cram's one talking point, else what it's for, `talkScene`; a cram's phrases begin with its talking
  points' lines, "The talking points reach the lesson and Listen" below). Claude still writes the title, the dialogue (up to `MAX_GIVEN_DIALOGUE` lines, to fit
  more of them), the parts and the mixes (`lesson_writer.write_given_plan`), but the code decides what's
  taught (`lesson.clean_given_plan`): every given phrase, as the learner has it and with their
  meaning, with Claude's parts only where it wrote the phrase back exactly, and any it left out or
  changed taught whole at the end; phrases Claude added are dropped. A Thai phrase isn't sent back for
  lacking ครับ or ค่ะ, since it's the learner's own word; the speakers' lines still are. Around
  the learner's phrases the dialogue uses very basic words plus up to three the situation itself
  names (an instrument, a place, an event), in B's lines (28 November 2026, the owner: a lesson asked
  for "my violin recital last night" came out as "I played music yesterday"). The app
  keeps the lesson's id in the cram (`Cram.lesson`) and offers to make it again once the words change.
  The Listen tab asks the same way (18 November 2026, the owner's request): the Lesson on a topic card's
  "Words to teach (optional)" row takes up to 15 words, chosen from the decks (`LessonWordPicker.tsx`: the
  language's notes, newest first, or only those due today or lapsed, searched by word or meaning; what's
  offered is what `lessonPhraseOf` would send) or typed in (`LessonWordAdd.tsx`, for a tutor's or a book's
  words; never saved as a note). The draft is per language and held in memory (`useLessonWords`), emptied once
  the lesson is asked for, and `core/lessonWords.ts` refuses a blank, too-long, repeated or sixteenth word with
  the reason. The scene stays required: with words it's what they're for. With none chosen, Claude picks the phrases as before.
- **Claude can suggest the scene** (18 November 2026, the owner's request). A "Suggest topics" link under the Lesson on a topic card's
  scene field (`LessonTopics.tsx`) shows four short scenes as chips; tapping one fills the field and nothing is made until
  Make a lesson, and "More ideas" asks again without repeating. `POST /api/lessons/topics` (`lesson_topics.py`, one small
  Claude call, the cheap model) is given the language, the words chosen (so the scenes are where they'd come up) and the
  scenes of lessons already made plus the ideas already shown; `clean_topics` keeps the usable ones in code (trimmed, at
  most 60 characters, none repeated or taken). Claude only: without it, or when it doesn't answer, the link shows the
  reason and Try again, and the fixed ideas of `suggestions.py` (Situations' scenes) are not used instead. The ideas are dropped when the
  language or the words change. Its cost is kept in `call_costs` as "lesson_topics" and is the `lesson_topics` block of `/api/costs`, apart from `lessons` so a suggestion isn't counted as a lesson made.
- **A typed word is confirmed before the lesson speaks it** (18 November 2026, the owner: romanization typed in Add a word was spoken completely wrong, and word plus Meaning boxes felt like inventing words; then "it shouldn't be only for Thai"). The voice reads what it is given as the language's own writing, so romanization came out as noise. In every lesson language Add a word (`LessonWordAdd.tsx`) is one box that takes romanization, the language or English; **Find word** asks `POST /api/lessons/words` (`lesson_words.py`, Sonnet, one call per tap; Haiku listed the words for "tired" and "boring" but not "tiring", น่าเหนื่อย, so it was moved up), which lists up to five real words it could be, each in the language's own writing with its reading (Thai's romanization with tone marks, Russian's and Greek's romanization, Japanese's kana; empty for the Latin-script languages) and its meaning. The learner picks one and that word and meaning join the lesson, so there is no meaning to type. `lesson_words.clean` drops a candidate with none of the language's script, or, for Thai, Russian, Greek and Japanese, one with a Latin letter, since that is the romanization handed back as the word; a repeat and one without a meaning go too. A word already written in the language goes through the same list, so it is shown once for confirmation (and a misspelling is corrected). The cost is kept in `call_costs` (feature "lesson_words"); nothing here is a card or a rating.
- **Thai lessons are made for the learner's polite ending** (16 November 2026, the owner: a man's voice said ฉัน, and no phrase carried ครับ or ค่ะ). The ending follows Speaking about yourself (Settings, Speaking; `src/core/speaker.ts`, kept in the collection as `frankiSpeaker` since 4 December 2026, which replaced a ครับ / ค่ะ choice kept on the phone): feminine forms send `particle` kha, and masculine or none chosen yet khrap. It sets `learner` (`lesson.Learner`): the voice every phrase is repeated after, who plays A in the dialogue and role-play, and the particle every taught phrase carries. The request says so, and `lesson_writer.thai_problems` checks it in code (a phrase without the particle, the other gender's particle, or a man saying ฉัน or a woman ผม sends the plan back once, and a second miss fails the lesson). Replaces the earlier rule that left ครับ and ค่ะ out of the phrases taught.
- **Crams live in the Anki collection** (29 November 2026, the owner: "i'm wondering why they aren't available on mcp"). A cram (its day, talking points, questions, phrases, practice) was a row on the phone, so neither the MCP nor another device could see it; only its words, tagged `cram::<id>`, were in Anki. Now every open cram and the newest `KEPT_FINISHED` finished ones are one collection config value, `frankiCrams`, a JSON object from a cram's id to the cram (`src/anki/crams.ts`), written as the app's other config values are (usn -1, the collection's modified stamp) and carried by sync. Older finished crams stay on the phone (`archived`), where the list still shows them, so the synced value stays small. Without a collection crams stay on the phone as before, and those saved there before are moved in once, in the background (`mergeCrams`). The MCP reads them and adds talking points, questions and phrases (`crams.py`). A sync replaces the whole config with the side changed last, so an MCP addition can be lost to a phone with unsynced changes; the tools say to let Franki sync first. Chosen over the Read & Listen server as a go-between (no lost edits, but phone-only and only with the share setting on): the owner picked live access on every device.
- **One path through a cram** (29 November 2026, the owner: "i never feel like i know what to do or where to start when i create a new cram. there are so many optional things to do and not a clear happy path"; mocked and picked, every recommendation taken). A new cram showed thirteen equal choices, five of them asking Claude, and the one guided path ("Not sure yet? Get ideas") was offered only to a cram with no name. Now the sheet asks what it's for, the day, the language and which words it starts with, and **Next** saves it, opens its page and starts planning over it, so Back or Skip lands on the page: **step 1**, what you want to talk about (`CramSay`, or the ideas when left blank), then **step 2**, words and phrases (`CramPlanWords`, `cramPlan.ts`): the talking points' deck words and the new ones they need, checked; words Claude suggests, asked as the step opens only when the talking points brought fewer than four (a suggested word the deck lacks starts unchecked, as it costs a card); and sentences from frames. Finishing tags the deck's words, queues the new ones (saving each note is the approval) and keeps the sentences as phrases; Skip adds nothing. Without Read & Listen planning starts at the words and a name is needed. Plan more on the page runs the steps again.
- **The Next card** (`cramNextStep`, worded by `cramStepText`, drawn by `CramNext`): the one thing to do today, on the cram's page and on its card on Today, which call the same functions so they never disagree. Nothing planned: Plan. After the day: Check off words. On the day: Start the lesson, with Practice beside it while words aren't solid. Otherwise Practice first while a word isn't solid (or nothing was practiced) and no round was done today, then Listen two days out and Rehearse the day before (each falling back to the other, then to nothing, without Read & Listen), each until it's opened that day (`listenedOn`, `rehearsedOn`, study-day keys); then Done for today, saying tomorrow's step. A cram made the day before skips Listen by the same rule. **New words come first** (30 November 2026, the owner: lessons are about two days apart, so nothing here is paced for a long horizon): while a cram has words never started, the step ahead of Practice is **Start N new words** (`start`, `cramStarting`), N being what Review offers over the daily limit today (`cramNewCards`; scheduling.md), with Open the deck going to the deck holding most of them and Practice beside it. It isn't shown on the lesson's own day. **The page's readiness card** (`CramReadinessCard`, `cramReadiness`) sits under the stage track: a bar of the share of words solid, and a legend with the words still to practice and the ones never started. The reader server's `StepKind` (`routes/health.py`) lists the kinds, so a new kind needs it too or the crams report is refused.
- **The page** (`CramPage`): a track of four stages (Plan, Prepare, Lesson, Wrap up, `stageOf`), the Next card, then **Your plan**, one row each for Talking points (`CramTalks`), Words and phrases (`CramWordList`: words and phrases in one list, a frame's sentence marked Frame, with Suggest, Sentences from frames, Add, the missed-lately pill, select mode and the cards being written), Questions to ask (`cram-questions`) and Plan more; then **More ways to practice**, Practice and lesson mode where the Next card isn't showing them, and one row that opens in place to Listen, Read a text and Rehearse (3 December 2026, from the line-practice mock; in place rather than a sheet, so a lesson being made keeps its state). How formal to be and the cram's Anki tag moved to Edit.
- **A cram with talking points is practiced by its lines** (3 December 2026, the owner: the cram was "never quite useful and straightforward"; mocked and picked, every recommendation taken). The unit is the line, not the word (`cramLines`, `practiceItems`, `cram.ts`): Practice shows a line to say in English and compares what is said or typed, plays a question they may ask and leaves the answer to the learner's own mark, and asks the questions to ask and the phrases; readiness counts lines ("6 of 10 ready"). The cram's words come from its lines (`cramLines.ts`, worked out on the phone with no request, longest match first over a word and its Forms answers): the words not known yet are tagged into the cram when its page opens, known ones aren't (their reviews would be pulled forward for nothing), and words of the cram no line uses are listed as Not in any line with a way to take them out. Lesson mode checks off lines as said (`Cram.saidLines`, a question's `asked`, a phrase's `usedPhrases`), and the lines not said are what the next cram starts with (`carryOver`, `leftoverOf`), no words. A cram with no talking points keeps words as before. Matching on Read & Listen's server, as the mock said, was dropped for the local match: it works offline and needs no setting. **The wrap-up can be written during the call on a laptop** through the MCP's `take_lesson_notes` (jotted words, lines said, questions asked, free notes as `Cram.lessonNotes`, shown on the cram's page and in lesson mode), since the app is iPhone only.
- **The cram after a second review** (3 December 2026, the owner: "do it all now"). One check decides whether a cram has anything to practice (`hasPractice`), so the Next card, its text and the page agree; the lesson day's card counts lines for a cram practiced by them. Planning's words step offers a cram with talking points only the new words its lines need and the frame sentences, unchecked, and asks Claude for nothing; Words and phrases drops Suggest for it. The Next card comes first, the readiness card under it with its lines behind Show the lines. Unasked questions about the language, and a word cram's unused phrases, carry into the next cram with the rest (`carryOver`, `carriedText`). Words are ready like lines (not solid), phrases are said, the lesson screen is Lesson everywhere, and the language questions are Questions about Thai. A practice round stopped partway is kept (`partialRecord`, `CramRound.partial`): it counts toward ready and its misses come first, but not as the day's practice.
- **What the last lesson taught comes into the next cram** (3 December 2026, the owner: "i do tons of thai flashcards every day and it makes it hard to remember what i actually discussed in my tutoring sessions"). Carry-over only brought what wasn't reached; what was picked up (the words jotted down, the lesson notes) stayed on the finished cram. A new cram's Start with now offers it on its own row (`carryOver`'s `learned`, `learnedAt`); kept as `Cram.lastLesson`. Its words the deck has (`notesForWords`, an exact match on a word or a listed form) are tagged into the new cram, so talking points, which put the cram's words first, reuse them, and practicing those lines is their spaced review. Planning's first step shows them with the notes, and the page lists them under From your last lesson with a card to make for any the deck lacks. No server change: the cram's own words already lead the talking points' prompt.
- **A cram is for any day the learner will speak the language, not only a tutor lesson** (30 November 2026, the owner: it was built around a tutor only because that was the one place the owner spoke Thai yet). What a person reads says "the person you're talking with" or "Questions to ask", never "your tutor", and Rehearse's default partner (A conversation, beside A scene) is someone the learner is talking with, in the app and in every cram prompt (`cram_say`, `cram_themes`, `cram_phrases`, `cram_words`, `situations.py`). Stored names stay as they were: `partner: "tutor"`, `Conversation.tutor`, and the API's literal mean that partner.
- **An unfinished cram finishes by itself** (30 November 2026, the owner: an unfinished cram stayed on Today, and in dundundun, for good). `AUTO_FINISH_DAYS` (3) study days after its day, at the start of the next (`autoFinishAt`), it finishes exactly as Finish in lesson mode does, with the words checked off there so far, usually none (`autoFinished`): the rest are kept as `unused` for the next cram (`carryOver`) and its tag comes off. `autoFinishCrams` runs it whenever the deck list is counted (`useCramCap`), one pass at a time, and it is stamped at `autoFinishAt` rather than the time it ran, so two devices that both do it before a sync write the same cram. Its page says when (`lastDayToFinish`).
- **Sentence frames in a cram** (29 November 2026, the owner: crams "are repeatable phrases that slot in certain categories of words"). A frame (`src/tools/frames.ts`) whose slot takes one of the cram's words, by its `cat::` tag, is offered as a sentence with that word in it (`framePhrases`, `cramFrames.ts`, no Claude call): one per frame, a word no earlier frame used where there is one, said with the learner's polite ending. The words needn't be settled as a frame card's must: a cram's are the ones being learned for the day. A sentence is kept as a phrase (`CramPhrase.frame`), so practice, Listen, Rehearse and lesson mode use it with nothing new; planning's words step offers them, and the words list's Sentences from frames offers more as words join. Talking points are told the language's frames too (`frames` on `/api/cram/themes`, `FRAMES` in the prompt), so their lines are built on a pattern the learner drills where one fits. Only a language with frames offers any: the app's own, or ones the learner wrote (Skill cards, Sentence frames, New frame, in any language deck but English).
- **A talking point's lines are written for the learner's gender too** (21 November 2026, the owner: a talking point said ฉัน for a man). The app sends the same `particle` setting with `/api/cram/themes` (Thai only, `CramThemes.tsx`), `cram_themes.SYSTEM` asks for ผม and ครับ or ดิฉัน/ฉัน and ค่ะ, and `clean_themes` drops a line to say that uses the other gender's words (`gender.thai_fits`) while keeping the theme. **The questions the learner asks and their answers follow the same rule** (22 November 2026): ครับ and คะ are the speaker's, so a question the learner says to the tutor is in the learner's gender, and one in the other's is dropped. The tutor's own questions (They may ask you) are asked with no polite ending, since the tutor's gender isn't known, and aren't checked.
  Situations does the same: `particle` goes with the turn and feedback requests (`conversationOf`), and the feedback prompt judges and corrects the learner's own lines as a man's or a woman's Thai (`situations._THAI_LEARNER`).
- **Everything written for the learner follows Speaking about yourself, in every language** (4 December 2026, the owner: Polish should say byłem for him). The app sends `speaker` (masculine or feminine; left out until chosen) with every request that writes or checks the learner's own words (`SPEAKER_PATHS`, `src/reader/api.ts`, read as each is sent), and still sends Thai's `particle` for an older server; the server takes `speaker` first, then `particle` (`speaker.learner_of`). For Polish, Russian, Spanish, French and Greek (`speaker.GENDERED`), lessons, Situations, crams' talking points and phrases, lesson words and the note queue's Context sentences are asked for that speaker's forms, or none that change with the speaker when not chosen (`speaker.rule`); Claude's checks (Sentences' Check mine, a cram's Check and save, the journal, Situations' feedback) judge the learner's forms by it once chosen, and accept either before (`speaker.judge_note`). The sentence goes in the user message or an uncached block, never a cached prompt. The Sentences stock and grammar drills are written ahead for anyone, so they ask for sentences right for either speaker (`speaker.either_speaker`). Thai keeps its own fuller rules, a man's until a choice is made, as before.
- **The voice slows down while a phrase is taught** (17 November 2026, the owner's request). The native voice's clips inside `_teach` (the first "Listen." hearing and each repeat-after step) are `Say(..., slow=True)` and spoken at `lesson.TEACH_RATE` (0.8). Asking for a phrase, its answer, the dialogue, the role-play and the narrator stay at normal speed, so the learner still hears natural speed. `slow` is part of a clip's identity, so a phrase heard slowly and then asked for normally is two recordings (a little more Azure billing); the last build-up step and the first hearing are the same slow clip and are spoken once. A lesson made before this keeps its old audio.
- **Silences are sized to the phrase** (`pause_ms`: 2 s plus 0.7 s a word, 3 to 15 s), so a longer
  phrase gets longer to say. They are baked into the audio, so they can't be adjusted after the
  lesson is made. Chosen over a phone that times each clip because one MP3 plays with the screen
  locked, in a car, with the lock screen's controls, and a stall between clips can't happen.
- **Wait for my answer** (18 November 2026, the owner's request): an item in the lesson's ⋯ menu and
  in Settings, Audio lessons (the same setting, kept on the phone, off by default so a lesson still plays
  straight through in the car). On, the lesson stops at each place the learner speaks (each
  repeat-after step, each "How do you say", each line of theirs in the role-play) and goes on when
  they tap Continue, which skips the rest of the silence so the answer plays at once. The MP3 is
  unchanged: the script marks those silences (`Silence.answer`, `lesson.answer`), `render` keeps
  where each falls (`pauses`, start and end in milliseconds, in the lessons table and in
  `GET /api/lessons`), and the app pauses the shared player on reaching one (`lessonWaits.ts`,
  `useLessonWaits`, the owner chose the layout from a mock: the play button becomes Continue, with
  "Your turn" above it). A lesson left while it waits carries on in the mini-player, which says
  "Your turn"; Play there or on the lock screen goes on as Continue does, and skipping back or forward
  lets the wait go. A lesson made before pauses were kept has them found by length the first time the
  list is read (`lesson_audio.find_pauses`, in the background: an answer silence is at least 3 s and
  every other gap at most 1.4 s, so a quiet run of 2.7 s is an answer's), and its pauses are null
  until then. Kept lessons are brought up to date from the list, so the found pauses reach one
  played offline. Nothing the learner says is heard: Continue is the only signal.
- **Turns, the transcript, reviews and cards** (18 November 2026, the owner chose all five from a mock):
  - **The transcript** (`lesson.script_of`, the `script` column, `script` in `GET /api/lessons`):
    each thing said and each turn, with its start and end in the MP3. A turn says what the learner
    is to say (the native line after a question, or the line just heard for a repeat), its meaning
    where it's a whole phrase, and `replay`, where its prompt starts. The player shows what's been
    said so far (`LessonTranscript.tsx`), so an answer stays hidden until it's said, and a tap on a
    line goes back to it. It's the first thing on the sheet under the player, open, with Hide beside
    its heading (24 December 2026; it was behind a row). A lesson made before transcripts has none,
    and the sheet says so.
  - **Again** at a turn plays its prompt once more and notes the phrase for a review.
  - **Carry on when I stop talking** (with Wait for my answer): at a turn the lesson waits at, the
    microphone's level is read (`voiceEnd.ts`: the room's quiet measured first, then speech, then
    0.9 s of quiet), and the lesson goes on as Continue would. Only the level, never the words, so it
    works in every language and nothing leaves the phone; chosen over the iPhone's recognizer, which
    sends some languages to Apple and needs its own permission.
  - **Play my answer back**: the answer is recorded at each turn (the lesson's own silence when not
    waiting) and played once the native voice has given it (`lessonScript.takeAfter`), then the
    lesson goes on. The take is in the caches folder until the next turn, never saved or sent.
    Either microphone setting keeps the lesson's audio session allowing recording for the whole
    lesson (`lessonAudioMode`), since iOS won't start a recording in the background otherwise; that
    puts Bluetooth headphones in call quality, which Settings, Audio lessons says.
  - **Reviews**: Again, and an answer that took longer than the lesson's own pause (under a minute,
    or the learner was away), note the turn's phrase (`POST /api/lessons/{id}/marks`, the
    `lesson_marks` table; a part being built up isn't noted). With 3 or more noted, the Listen tab
    offers a review (a New lesson card, opening `LessonReviewPage.tsx`), made when asked for like any lesson: up to 12 phrases,
    each asked, then all again in the other order (`lesson.build_review`), with no Claude call. Its
    phrases are then taken; one noted again after its review waits for the next. Never a rating.
  - **Add to deck**: after a lesson (and from its screen), the phrases are offered for the language's
    deck, those already in it marked (`lessonCards.ts`), and each chosen one opens in the note editor
    with its meaning and the lesson's recording of it, cut from the MP3 by the server
    (`GET /api/lessons/{id}/phrases/{n}/audio`, the answer to its question at normal speed). Saving
    is the approval; a recording for a phrase not saved is deleted again.
  - **Open risk**: none of this has run on a device. Recording and reading the level with the screen
    locked, and the level thresholds in a car, are untested.
- **One MP3 per lesson** (`lesson_audio.py`, `<audio dir>/lessons/<id>.mp3`). Each distinct clip is
  spoken once by Azure (the narrator in an English voice chosen for the lesson, else the settings'
  English male voice; the dialogue's A and the teaching in the language's male voice, B in its female
  voice, as chosen in settings), leveled with
  `franki_speech.loudness`, laid end to end with generated silences as raw 16-bit audio, and encoded
  by ffmpeg. The server image installs ffmpeg for it.
- **The narrator is chosen per lesson** (15 November 2026, the owner's request): `POST /api/lessons`
  takes an optional English voice (`narrator`, checked by name only, `is_narrator_voice`), kept on the
  phone (`lessonStorage.ts`) and picked on the lessons screen's Narrator row. English is hidden from the
  app's language list, so its voice slots can't be reached, and a per-language slot would have
  widened the voice code for one use.
- **Made in the background** (`lesson_service.py`): `POST /api/lessons` adds a row in the `lessons`
  table (`making`) and returns its id; the row becomes `ready` or `failed` with the reason, and the
  app polls `GET /api/lessons` while any is making. At most 2 are made at once. A row still `making`
  when the server starts was cut off by a restart and is marked failed.
- **Cost**: one Claude call (two if the first plan isn't usable or is weak, each followed by a short Sonnet review of the wording) and Azure's characters for each
  distinct clip, about 600 for five phrases. Its figures are the `lessons` block of `/api/costs`.
- **Open risk**: Azure's request shapes are unverified against a live key, as for the texts' audio,
  and the narrator's English voice and the Multilingual `<lang>` handling haven't been listened to.
  The first real lesson is the check.
- **In the app** (the owner chose the layout from a mock, 15 November 2026): the Listen tab (an
  Audio lessons row on the shelf until 17 November 2026, Shelf, Browse), for the language Read &
  Listen is reading, saying so when the server makes no lessons in it (`lessonsOffered`, mirroring
  `LESSON_LANGUAGES`), is a list with a scene field (`ReadLessons.tsx`; it asks again
  every 5 seconds while one is being made, and tapping a failed one offers to delete it). A lesson
  being made shows its steps (`LessonMakingRow.tsx`: writing, recording, joining), from the row's
  `stage`, which the server sets as `make_lesson` goes (`lesson_service.py`); a server from before
  stages sends none, and the row shows the first step. A ready
  lesson opens its player (`ReadLesson.tsx`): play or pause, skip back or forward 15 seconds to hear
  a phrase again, Start over, Loop (19 November 2026, the owner's request: played to its end, the
  lesson starts again from 0:00; `useLessonLoop.ts`, kept on the shared player so it holds in the
  mini-player, off each time a lesson opens unless it's the one playing), the lock screen's controls, and the phrases and conversation behind a row, hidden
  until asked for so the lesson can be heard first. Background playback is on only once it plays; playing it stops Play all on the mini-player, and only opening it leaves Play all going. **A lesson plays on the reader's shared player** (`useReaderPlayer.tsx`, 18 November 2026, the owner's request): leaving the lesson while it plays hands it to the tabs' mini-player (title, play or pause, the next item in Up Next, its seek line; back and forward 15 seconds and Stop are on Now Playing since Up Next, below), a tap on the pill opens Now Playing, which opens the lesson where it is (`resumeLesson`), and the reader or another lesson playing takes the player back and stops it. A paused or finished lesson stops on leaving, as the reader does without Play all. The listening Live Activity (lock screen and Dynamic Island, `targets/listening-activity/`) has Start over and Loop on either side of its back, play and forward buttons, with Loop filled while on. **The activity is for Read & Listen texts only** (21 December 2026, the owner): a lesson and a podcast episode have iOS's Now Playing card, which already has their controls, so ours was a second card. They lose Start over and Loop on the lock screen. Its bar is the line's, with the time played and left beside it.
- **The dialogue is held to words the learner knows** (16 November 2026, the owner: the closing
  dialogue was made of words never taught). It is played first and acted out last, so
  `lesson.unfamiliar_words` checks each line against the deck's checker (`engine.snapshot`: studied
  notes plus the language's common words) and the phrases taught. A line may hold 2 words that are
  neither (a name, the scene's one noun); a dialogue with a line over that goes back to Claude once,
  naming the words (`lesson_writer._RETRY_WORDS`). If no attempt is clear, the usable plan with the
  fewest such words is kept rather than no lesson. Claude isn't given the learner's word list, only
  told to keep to the phrases and very basic words, since the retry names what to replace. The deck
  is only read: nothing is graded or written.
- **Not done**: other languages, a seekable scrubber, and adapting the phrases taught to what the
  learner already knows. Not run on a device yet: the lock screen controls and background playback
  are untested.

- **Lines from your reading** (27 November 2026, #302) was removed on 3 December 2026 at the owner's
  request: the owner never used it. The card, `POST /api/lessons/lines`, `line_drill.py`,
  `lesson.build_lines` and `Say.recording` are gone. Lessons already made with that title stay in the
  list and play as any lesson does.
- **Your words** (28 November 2026, the owner, from a mock; `src/core/listenWords.ts`,
  `lesson.build_words`, `YourWordsPage.tsx`, a New lesson card): the deck's words to hear with the screen locked. The
  phone picks them, since it has the freshest answers: notes with a card due today, soonest due first,
  then notes with a card first answered in the last 14 days, newest first, up to 10, 30 or 60, skill
  cards and suspended cards left out. It sends each word, its Meaning and its first example with the
  translation (`POST /api/lessons/your-words`), and the server makes a lesson of them, with no Claude
  call: each word, a pause of at least 3 seconds to recall it (a turn, so Wait for my answer stops
  there), its meaning, then the example and its English; or with Meaning first, the meaning, a pause to
  say the word, then the word. Played once through, since the deck brings the words back. The mock had
  it play on the phone from the cards' own recordings and the phone's voice; the owner chose the
  server-made lesson instead, so it plays, downloads and queues like any lesson rather than as a third
  kind of Up Next item. Azure speaks the words too, so a card's native recording isn't used here. It
  never grades a card: hearing a word isn't answering it.

## Cram themes

Talking points for a lesson with a tutor (19 November 2026, the owner: from a video on preparing for tutoring, "a way to help generate themes to talk about"; reworked 29 November 2026, below). A talking point is a title, **What you'll say** (lines in the first person, `says`), **They may ask you** (the tutor's likely questions, each with an answer ready, `expects`), and **You could ask them** (questions the learner asks to steer the lesson, sent as `questions`), every line read aloud when tapped (`TalkBody`). It is written one of two ways. **From what the learner said** (planning's first step, `CramSay`; `said` on the request): one talking point, its lines the things they said, in the order they said them. **As ideas** (`CramThemes`, only when nothing was said): three themes, each with a title, a reason, chips for the words it reuses (in this cram, from last time, missed, recently added) and new words, and what it holds ("3 to say · 2 they may ask · 1 to ask"), the first checked to start; a theme opens to its words (the ones already in the cram in gold) and words the deck lacks (a + sends one to the note queue). Kept talking points are on the cram (`Cram.themes`, `CramTalk`; an older cram's single `theme` is read as a list of one, a talking point kept before the two kinds of questions has only `questions`, and one kept with a `story` reads it as its one line to say, `parseCram`); keeping one again replaces one with the same title. Their words join the cram at planning's words step, not when they're kept. **Every idea is an angle on the cram's name** (`topic` in the request, `TOPIC` in the prompt): the owner already knows what the lesson is for, so ideas about something else were noise; a name with no subject ("Thai lesson") leaves Claude free. A cram started with no name has a stand-in (`untitled`), its ideas are asked with no topic (`themeTopic`), and the talking point kept names it (`withThemes`). A word to learn sent to the note queue shows on the cram as being written (`Cram.requested`).

- **Two kinds of questions** (22 November 2026, the owner's product pass). The prompt asked for "questions a tutor would ask" that "the learner asks the tutor", and the screen called them all questions to ask, so a question the learner would be asked ("Were you tired?") was listed as one to ask. A theme now has `asks` (sent as `questions`, which an older app reads) and `expects` (question and answer). Preparing answers to the questions you'll be asked is the larger part of getting ready for a conversation lesson. A theme needs at least one ask and two questions in all.
- **What really happened** (22 November 2026, the owner's product pass). The story and answers used to make up the owner's life ("I ran 10 km"). What the learner says in planning's first step is kept on the cram (`Cram.facts`, up to `THEME_SAID_CHARS`; the code and the ideas' prompt still say `facts`) and sent as `said` when a talking point is written from it, and as `facts` (its first `THEME_FACTS_CHARS`) with ideas, Suggest words and phrases and Read a text. Either way the prompt writes the lines and answers from it and never adds a fact it doesn't give. It belongs to the cram, not a theme. The ideas screen's own "What I did" field went with the rework: ideas show only when nothing was said.
- **The app picks the priority words, the server lists the whole deck, the code checks** (`src/core/cramThemes.ts`, `cram_themes.py`). The phone sends up to 60 words in the language, each labeled why it's on offer: the cram's own words first (`cram`, studied or not, since they're the ones being learned for the lesson), then the last finished cram's unused words, those missed in the latest cram's last round or tagged leech, those added in the last 14 days, else just studied. Picked by date alone, the 60 rarely fit the topic, so the server also lists every studied word of the language (`deck_of`, up to `MAX_DECK`, newest kept) in the first block of the system prompt, cached (`deck_block`), so asking again reads it from the cache. Claude names words from both by number (`words`, `deck_words`); the phone finds a deck word's note by its word in the language (`themeDeckWords`), and one with no note to match is left out, since it can't be tagged. New words are named by Claude for the topic (`new_words`, in the language's script, not already in the deck), preferring the common words the deck lacks (`word_suggestions.suggest`) when one fits: that list alone is general, so it rarely had the words a topic needs. Practice's live misses go as lines ("Telling the time: band:thum"), and the titles to avoid as a list. Lines are kept only when written in the language's own script (`lesson_words.is_written`). A theme with no words, no ask or fewer than two questions is dropped, not repaired.
- **Checked against the words the learner knows** (22 November 2026, the owner's product pass; `write_themes`). Comfortable and Stretch were prompt only. Every line is now segmented against the learner's lexicon (the snapshot's known words, common words as the setting says, WaniKani's for Japanese, and the words the app sent, a cram's unstudied ones included); a theme with more unknown words than its level allows (`MAX_UNKNOWN` 2, `MAX_UNKNOWN_STRETCH` 5; its new words don't count) sends the request back once with them named, and the answer with more themes, then fewer unknown words, is kept. The unknown words left come back with each theme (`unknown`, glossed from `engine.meanings` where it can be), and the app underlines them with dots; a tap says what one means, or that it isn't in the deck yet.
- **Spoken register, not written** (21 November 2026, the owner: a cram's Thai questions and story read as textbook Thai, with อย่างไร, และ, ฉัน and การ-). The prompt asks for the way an ordinary person talks (the spoken form of a word, the subject dropped when clear, no formal written words), not slang or close-friend casual, and keeps the language's ordinary politeness toward a tutor; the owner wants to sound like a normal person, not extra casual (`SYSTEM` in `cram_themes.py`). Only the prompt carries it; nothing in code checks register.
- **Register is a setting with per-cram and per-scene overrides** (21 November 2026, the owner, from a mock: "an option anywhere we generate substantial amounts of text"). Three levels, Casual, Everyday and Formal (`register.py`, `registerLevel.ts`), Everyday by default. Settings, Reading and listening's language screen, holds the default (`Settings.register`); a cram (`Cram.register`, its Edit sheet) and a Situations rehearsal (its start screen, beginning at the cram's) can choose their own, and Default follows Settings. The app sends a register only when one was chosen (`registerChoice`), so the server applies Settings itself; a request that names one (`register` on `ThemesIn`, `LessonIn` and `SituationIn`) wins. It reaches the cram themes, audio lessons (a Japanese casual lesson teaches the plain form, not です/ます; a Thai lesson keeps its polite particle whatever the level), Situations (the other person's lines and the feedback's "natural" check) and the texts the shelf and topics write (from Settings only, and only when it isn't Everyday). The sentence for a level goes in the user message or an uncached prompt, never a cached system prompt (`generator.system_prompt` must stay byte-identical). Not covered: grammar drills and Sentences are written ahead into a stock, so a register would need the stock keyed by it; their prompts ask for ordinary speech. The register chip on a text's line (`register.ts`, `generator.REGISTERS`) is a different thing: it labels what was written.
- **Cheap model, one call per tap** (`CHEAP_MODEL`, effort low; cost kept as "cram_themes" in `call_costs`, its own block in `/api/costs`, a second ask after the word check included). It's asked when planning's first step writes a talking point, when the ideas open, on Show different ideas, and when Comfortable/Stretch changes; never in the background. The deck's block is cached, so asking again pays for it at the cache's rate.
- **Suggest words** (22 November 2026, the owner: "a better, simpler way for Claude to straight up suggest new words for a cram", the talking points being the only way). A cram's page has Suggest words as the first row of Words (and a button while the cram has no words), and Add's empty field has a row to it, so asking for ideas isn't mixed into Add's search. The screen (`CramSuggest`) asks when it opens, on a typed focus (replaces the list) and on More words (adds, leaving out what's shown): `POST /api/cram/words` (`cram_words.py`, cheap model, one call per ask, cost kept as "cram_words") takes the cram's subject (`themeTopic`, nothing for an untitled cram), what really happened, the focus and up to 150 words to leave out, and returns about eight words in the language's script. The server knows nothing of the deck: the phone matches each word to a note in the language (`suggestedWords`, the way a theme's deck words are) and lists "In your deck" first, which Add tags into the cram, then "New cards", which go to the note queue and join the cram once approved, as Make a card does (`Cram.requested`). Nothing starts checked. A word whose note is in the cram or already being written is left out, and the server drops any word it was told to leave out that comes back anyway.
- **Phrases** (22 November 2026, the owner: "i dont want every single thing in a cram to have to be a card"). A cram keeps phrases (`Cram.phrases`, `cramPhrases.ts`): a line in the language, its English and reading, on the cram alone, never a note, a tag or a card. They are added three ways. Typing a word or sentence in Add offers one row, "Add ...", which looks the text up as Find word does (`POST /api/lessons/words`) and keeps the picked lines (`CramAsk` with `add`); whether it becomes a card is not asked there. The Suggest screen has a Words | Phrases switch, and Phrases mode asks `POST /api/cram/phrases` (`cram_phrases.py`, cheap model, one call per ask, cost kept as "cram_phrases") with the cram's subject, what really happened, the focus, the cram's words and the phrases to leave out, the cram's register and, for Thai, the learner's polite ending. About six short lines come back, and the code keeps those written in the language's script, in the learner's gender (`gender.thai_fits`) and using at most `MAX_UNKNOWN` words the learner doesn't know (the cram's own words don't count), fewest unknown first. A phrase's menu on the cram page has Listen, Edit, Make a card and Remove: Make a card opens Add in card mode (`/cram-words?card=1`, the old Make a card flow: the note queue, then Approve), and the phrase stays. They reach Listen's audio lesson (`phraseLessonLines`, after the talking points' lines), the tutor of a rehearsal (`preparedLines`, "Phrase to practice"), lesson mode (checked off as used, `Cram.usedPhrases`) and practice rounds (`phraseRoundId` in the round's queue: English asked, the phrase said, Got it or Missed it). A phrase has no solid state, so every round goes through all of them, and the Words count and the solid-words bar stay about notes. Finishing keeps the phrases with their cram, and the ones not said are offered to the next one (`leftoverOf`). Nothing here grades or writes a card.
- **Corrected lines go to the next lesson** (23 December 2026, the owner, from a mock). Under How it went's corrections one button puts them all on the soonest cram still running in the language (`SituationLesson.tsx`, `cramMissed.ts`), named with its day; with none coming up it opens New cram with the lines in Start with. Each is a phrase with `youSaid`, what the learner said, so it's practiced, listened to and rehearsed as phrases are; one with no meaning isn't offered, since a phrase needs its English. Adding a phrase already there marks it and unchecks it. Lesson mode shows them first, "Lines to get right", each said right with "You said: ..." under it (`LessonMissed.tsx`), and `get_cram` returns `youSaid` with the phrase.
- **Nothing here grades or writes.** A talking point's words are only tagged at planning's words step (the cram's own tag, as any cram), a word to learn is only queued, and the notes it becomes are saved in the note editor or Approve all, where saving is the approval. The ideas live in memory (`themeStore.ts`, keyed by the cram) until asked for again.
- **Rehearse in Situations** (19 November 2026, the owner: "cram should be intertwined with the situations practice feature"). A cram's page and a theme's page have a Rehearse row: Situations opens on the cram's title (or the theme's) as the scene, and `POST /api/situations/turn` takes `words`, up to 15 "word (meaning)" strings (`rehearsalParams` and `rehearsalOf`, `src/reader/situations.ts`). The turn's prompt asks the other person to work them in where the scene allows and never to require, list or explain them; the existing check on their lines is unchanged. The scene screen says "Leaning on N words" (a course unit opens it too, so it never says "cram"), with Start and Pick a different scene. Play it again keeps the words.
- **A rehearsal talks with your tutor by default** (made neutral on 30 November 2026, above; 22 November 2026, the owner: for cram themes "it's usually going to be me talking to my tutor"). Left to itself, Claude picked a part for the theme (a race volunteer for "Race day and my time"). The Rehearse start screen now has Your tutor / A scene; Your tutor is the default (`rehearsalOf` reads `partner`, anything but `scene` is the tutor) and `SituationIn.partner: "tutor"` makes the prompt cast Claude as the learner's tutor asking about the theme (`Conversation.tutor`). It is sent only when chosen, so Practice's scene picker is unchanged, and Play it again keeps it.
- **The tutor steers by the talking points** (22 November 2026, the owner's product pass). A rehearsal used to get only a title and words, so "rehearse this theme with your tutor" was a general chat. Rehearse now sends the talking points as labeled lines (`preparedLines`: "Topic", "You'll say", "You ask", "They may ask you ... (your answer: ...)"; `prepared` on `SituationIn`, up to `MAX_PREPARED`), only when the partner is the tutor, and the turn's prompt gives the tutor the list as background, not a script (23 November 2026, the owner: a reply to a made-up story about being chased jumped straight to the next prepared question, "felt pretty forced"): follow what the learner actually says, ask an expected question only once the conversation reaches that topic on its own, never steer back to the list or try to cover all of it, and never read it out. The scene is the one talking point's title, else what the cram is for (`talkScene`), and the words go shakiest first (`practiceOrder`).
- **The talking points reach the lesson and Listen** (22 November 2026, the owner's product pass; mocked and picked). Lesson mode shows them first, one open at a time, with what you'll say, then the tutor's questions with your answers, then You could ask them checked off as asked (`CramTalk.asked`), then Questions about the language (the typed ones, formerly Ask my tutor), then the word tiles, with the jot field in the footer. Listen's audio lesson teaches up to `LESSON_TALK_LINES` of the learner's own lines (each talking point's first line to say, then its first answer, then its first question, then the rest) and then the words, missed and not-yet-solid first (`cramLessonPhrases`), set in `talkScene`; the lesson counts as made for the words and lines it was given (`lessonIsCurrent`). On the cram's Talking points screen (`CramTalks`) a talking point is folded to what it holds, and its ⋯ menu edits one of its lines to say (Read & Listen's writing check writes the English and offers a correction, `LineEditor`, `withTalkLine`) or removes it.
- **What it corrected aims the next theme ideas** (`themeCorrections`, `src/reader/corrections.ts`): the newest four corrections kept from Situations and Sentences ("Mistakes that come back") join what Practice has been missing, as lines like `Mistake in a conversation: said "X", corrected to "Y"` (`combineWeakSpots`: Practice's up to four first). A Keep these button used to store them on the phone, for a rehearsal only; the phone's old file is still read until its corrections are 60 days old. Nothing is added to the deck or graded.
- **Talk it through in English** (22 November 2026, the owner: "use English to figure out what I want to say during a cram session") **became planning's first step** (29 November 2026, the owner, from the review below: talking points and Talk it through took the same input to similar ends, with nothing linking them). `CramSay.tsx` (the `cram-say` route) opens on one box, "What happened, or what you'd want to say" (with the dictation mic), and **Have Claude ask me instead**, one short English question at a time (`POST /api/cram/say/ask`, up to `SAY_QUESTIONS`, plain text, not checked beyond its length; cheap model, cost kept as "cram_say"). **Write my talking points** sends what was said as `said` to `POST /api/cram/themes`, which writes one talking point from it alone (`SAID` and `SAID_SAYS` in `cram_themes.py`; one kept, and one with nothing to say dropped), checked against the learner's lexicon and gender as ideas are. The result shows with Comfortable/Stretch and **Change what I said**; **Keep these** saves it and what was said, and hands its words and the new ones it needs to the words step (`planned`, `themeStore.ts`). With the box left blank, the button is **Get ideas**. The old `/api/cram/say/lines` (lines with their missing words, and a summary) went: what it found is now the talking point's lines and new words. The chat lives in memory only. Nothing here grades or writes.
- **Hands-free** (28 November 2026, the owner, from a mock with each recommendation picked). Talk hands-free, beside Start on the scene screen and the rehearsal screen, turns a scene into a spoken back-and-forth: their line plays, the microphone opens by itself in the scene's language, and the owner's line is sent once they've been quiet for a while (next bullet); a tap on the line puts it in the box to fix and send by hand, and Clear beside it (29 December 2026, the owner, from a mock; Start over in the header was turned down) throws it out and listens again from empty. Holding Say it in English listens in English and puts the word in [brackets], which the turn already handles as a typed one. Held, the status and the button say One moment and Getting ready until the microphone is capturing (`audiostart`), then turn violet and say to speak, and the word shows in the line as it's heard (2 January 2027, the owner, from a mock: holding it seemed to do nothing). The loop is `src/reader/handsFree.ts` (pure, tested) run by `useHandsFree` (`src/ui/tools/`): their line counts as over once the sound tracker (`sounding`) has gone quiet after it began, or after `SOUND_START_MS` if it never began. A microphone iOS closes by itself (after about a minute in a language Apple's servers hear) opens again with the line kept, and `MAX_FAILED` (3) that close at once in a row pause it. A line's play button closes the microphone before the line starts (`micHold.ts`, as any sound's wake does), with the line kept: the session leaving record mode under a playing sound cut off its first second. It needs Answer by speaking (without it the button opens Settings, Speaking), keeps the screen awake while it runs (`expo-keep-awake`), and pauses when the app goes to the background, where iOS opens no microphone. Heard only works as it does for typing. It costs what typing does: one turn a line, and Azure only when it's on for Situations.
- **Hands-free waits while the owner thinks** (23 December 2026, the owner: it "keeps cutting me off while I'm trying to think of what to say", filler words included; from a mock). iOS ends a sentence at a gap of about a second and leaves most "um"s and "อ่า"s out of its text, so ending the turn where iOS does cut off anyone thinking, out loud or not. The microphone now stays open (`continuous`, as hold to talk's does) and `src/reader/turnTaking.ts` decides: the line goes after `handsFreeSend` seconds of quiet (3, 5, the default, or 8; or only when Send is tapped; Settings, Reading and listening), quiet meaning no new words and no sound over the room's own noise (`onLevel` in `useSpokenAnswer`, from the recognizer's `volumechange`). The last three fifths of the wait show as a bar with the microphone still on, and a sound takes it away. Sound with no new words counts for `SOUND_ONLY_MS` (8 seconds) at most, so a loud street can't hold a turn open. A line that is only thinking sounds (`hesitation.ts`) isn't sent. With nothing said it pauses after 30 seconds, and Resume after any pause goes on from what was said, and waits for more before the quiet counts. Send sends at once, and Finish counts a line still waiting out its quiet as said. The turn's and the feedback's prompts say such sounds are the owner thinking, not mistakes. The thresholds were set from made-up microphones, not a real one.
- **A right line's note never reads as a correction** (2 January 2027, the owner, of "Natural reply: not yet, very hungry, and you?" under a line that said just that). It names one thing that was said well, beside a check mark, or there's only "Right." (`rightNote`, `src/reader/rightLine.ts`, which also leaves out the ones kept from before).
- **A word that's wrong by its tone is tried first** (2 January 2027, the owner: the phone wrote ยาก for อยาก, and the correction guessed ไกล). `BY_SOUND` in `mishearing.py` says to try a word that differs only in a tone or a vowel's length before any other, and the note says what each of the two has. A sentence the phone wrote twice over isn't a mistake either: iOS rewrites a sentence as it hears it, even in another alphabet ("มายบอย" then "My boy ครับ" for ไม่บ่อยครับ), which `joinSegments` (`src/core/speaking.ts`) used to take for a second one.
- **A word the phone probably wrote down wrong is violet** (2 January 2027, the owner: "a different highlight color than green for places where the model guesses that the phone just misunderstood"), in what they said and in the correction, and never struck out (`misheard` in the feedback, `src/core/misheard.ts`). A line with nothing else wrong counts as right and isn't kept as a mistake (`only_misheard`). The same day `BY_SOUND` was told to try a word that differs only in its first sound, by the words beside it: the phone wrote ปลาว่าง for ปลาย่าง, "grilled fish", and the correction dropped the word.
- **The phone's spelling is never a mistake** (2 January 2027, the owner was marked down for "si" when they said "sí"). Claude is told that the spelling, accents and punctuation of a spoken line are the phone's, and a line changed only in those, or in which of two same-sounding words was written, counts as right (`only_spelled`, a list per language; an accent that moves the stress, hablo and habló, is heard and stays). A line typed into the box is marked `typed` and judged as written.
- **A correction says what it means** (23 December 2026, the owner, whose garbled word had been replaced with "I went to bed late" and nothing on screen said so). Each corrected line has its English under it (`corrected_english`), which is also the meaning a missed line takes to a cram. The prompt says the line was written out by a phone that mishears: a word that makes no sense may be one that sounds like it, a guess is called one in the note, and what can't be worked out is left out rather than filled in.
- **The server not answering doesn't end a conversation** (23 December 2026, the owner: Finish failed while the server was restarting after a merge). A turn and the feedback are asked for again for up to a minute (`keepTrying.ts`) when nothing answers or Caddy says 502, never when the server answered with a reason, and the screen says it's trying again. Hands-free is paused from Finish on, so an error never has the microphone open under it.
- **No personal data as a seed**: a journal or the calendar is never sent; the seeds are the deck, the rounds and Practice only.

## Speaking

Decided 14 November 2026, the owner choosing from a mock (active learning, phase 3), with one setting
for all of it: **Answer by speaking** (Settings, Speaking), off until turned on.

- **Speech to text is the iPhone's** (`expo-speech-recognition`, `src/core/speaking.ts`,
  `src/ui/useSpokenAnswer.ts`), never this server's. It runs with on-device required, which iOS keeps
  on the phone where it can for a language and otherwise sends to Apple; iOS reports on-device support
  only for the phone's own language, so the app says only whether a language can be heard at all.
  Tap to start, stopping by itself on a pause (Review's Type it, Sentences); hold to
  talk in Situations. What's heard fills the box and is compared like typing, the recognizer's guess
  closest to the answer taken (`bestHeard`).
- **No Say it on English cards or drills** (the owner's choice, 26 December 2026; `answerSpeech`): English is
  the owner's own language. Say it in English in a scene still listens in English.
- **Answer before you see it** (22 December 2026, the owner, from a mock; `src/ui/ReviewAsk.tsx`). On an Omnilanguage card
  that shows the English, Say it is the main button, with Show answer a quieter one beside it and Type it a keyboard
  icon: recalling a word teaches more than reading it again, and the old footer made reading it the easy choice. (Show
  answer was under them until 25 December 2026, when the owner, from a mock, gave that row's height to the card: the
  answer had nothing to put there.) When
  what was said is in (a pause, or Stop), the answer shows by itself with "You said" (`onSaid`, `saidText`); silence or an error leaves the
  card on its front and says why. The learner still taps the rating: Good is outlined for the word said or typed right,
  Again as before. Where nothing can be said (Quiet mode, Answer by speaking off, a language iOS can't hear) Type it is the main button. On
  by default (Settings, Decks and cards). **Start listening by itself**, off by default, opens the microphone once
  each of those cards is up and the word before has finished sounding.
- **Score it was removed** (16 November 2026, the owner's decision; don't bring it back without new
  evidence). It sent a Record yourself take to Azure's pronunciation assessment and colored each word
  by its score. Tried on a Thai word said with no tones at all, it gave 100 for sounds, flow and words
  said: Azure scores phonemes, and a Thai tone isn't one, so the feature showed green where tones, the
  hardest part for a learner, were wrong. Its leniency in other languages was never measured. A score
  that can't say a take is wrong is worse than none, so it went from every language. Record yourself
  stays: hearing your take next to the recording, which never leaves the phone.
- **One microphone in Review's footer** (27 November 2026, the owner, from a mock): the card's own Record
  mic beside the language line is gone. Where the footer has Answer by speaking, that mic also keeps what was
  said as Record yourself's take: the recognizer saves its own audio (`recordingOptions.persist`,
  `useSpokenAnswer`'s `keepTake`), so a second recorder never opens the microphone, and `useSelfRecording.adopt`
  takes the file only if the card it was started for is still the one on screen. A card with a recording but no
  speaking mic (no Type it word, speaking off, a language iOS can't hear) gets a record-only mic in the same place
  (`RecordMicButton`). After the answer is shown, the Yours / Compare capsule is on the card as before, and its mic
  makes a new take with the plain recorder. A take from the recognizer ends on a pause, as listening does.
- **The pitch line** (26 November 2026, the owner, from a mock; `src/core/pitch.ts`, `src/ui/PitchLine.tsx`, `PitchChart.tsx`,
  `modules/audio-samples`): after a take of a card's word, its pitch is drawn over the card recording's,
  each in semitones around its own speaker's middle pitch, so a man's and a woman's voice line up. A
  picture, never a score, which is what Score it got wrong: it shows a tone going the other way rather
  than grading it. Measured on the phone (the module decodes both files to samples, YIN finds the pitch
  in TypeScript), so the take still never leaves it. Shown in Thai, Japanese and Norwegian, where pitch
  tells words apart, or every language with Settings, Speaking's "Pitch line in every language". On
  Review's cards, and since 28 November 2026 (the owner, from a mock) on Read & Listen's lines too: the
  reader's Record yourself and a line drill's Say it draw the take over the line's own recording
  (`LinePitchLine.tsx`), in the same languages, from the offline copy where the text is kept, else the
  line's clip (`useLineFile`, which Shadowing shares). The tone and accent checks stay on cards.
- **Tone check** (28 November 2026, the owner, from a mock with each recommendation picked; the
  comparison and wording changed 23 December 2026, from another mock; `src/core/toneCheck.ts`,
  `src/ui/ToneCheck.tsx`): under a Thai card's pitch line, each syllable of the word (from its
  Transliteration, `thaiSyllables`) with its tone as the tone mark writes it, and Close to the recording
  or Different from the recording. It reads the two lines already drawn, so nothing new is measured or
  sent. A line is cut at its gaps when there's one per syllable, else into equal stretches. The take is
  moved and stretched (at most twice) to the recording's level and range, once for the whole word, and a
  syllable is different when the two are then more than 1.5 semitones apart (root mean square). It
  compares the take with the recording, not with a textbook shape, since real speech bends tones, and
  says "Pitch not clear enough to say" for a syllable with under 60 ms of voice in either rather than
  guessing. **It never names a shape heard in either line:** that had a cutoff, so two near-identical
  lines got different names, and a level read against one short word's middle called a mid tone high.
  It's still a guide: never a score and never a rating. Japanese and Norwegian have their own checks
  (below).
- **Almost level** (31 December 2026, the owner, from a tone test, then a mock; `src/core/levelLine.ts`): whether a Thai line's pitch
  moved at all, for Situations' note, and whether one word's clearly rose or fell, for Which one did you say?. **It never says that a
  tone was right**, because it can't tell: read aloud with every tone wrong, lines moved as much as they do said right. A line is
  almost level when its pitch spreads less than 1.2 semitones around its average and the same line in the voice spreads at least twice
  as far, so a line that's meant to be level isn't picked out. Of 101 lines by native speakers it picked out 3, and of 103 flattened
  on a computer, 100. On the owner's own voice, it picked out all of the ten lines said flat and none of the same ones said well. A word
  rose when it ends much further above its lowest point than below its highest (2 January 2027: a rising tone dips about as
  far as it climbs, so climb against drop called a close copy of a native recording unclear), and fell when its largest drop
  is far enough past its largest climb. With the rule before that, all twelve words the owner said came out right, and all 33
  flat stretches as neither. **The cutoffs were set on those same recordings**, so how often it's wrong for somebody else, or in a
  noisy room, isn't known. Which syllable went wrong was tested too and is left out: it often marked tones that
  were said right (#1112).
- **Pitch accent check** (28 November 2026, the owner, from a mock with each recommendation picked;
  `src/core/pitchAccent.ts`, `src/ui/AccentCheck.tsx`): under a Japanese card's pitch line, the word's
  kana reading (KanaReading, or a kana Entry) split into morae, small kana joining the one before, for
  the recording and for the take: a line over each high mora and ꜜ where the pitch drops, then Same or
  Different. The line is cut into equal stretches, one a mora; the drop is the biggest fall of at least
  2.5 semitones from one heard mora to the next, and a mora with no voice (っ, a vowel said without
  voice) is passed over. The highs and lows are drawn from the drop as Tokyo Japanese pairs them. It
  compares with the recording, as the tone check does, not with an accent dictionary (adding one, e.g.
  Kanjium's, was offered and left for later). Words of 2 to 8 morae only: longer ones are read too
  unreliably. The screen says that a word with no drop inside it sounds the same flat or dropping on the
  particle after it, since the card has only the word. A guide, never a score or a rating.
- **Accent dictionary** (28 November 2026, the owner, from a mock with each recommendation picked;
  `src/core/accentDictionary.ts`, `src/ui/accentDictionaryFile.ts`): Kanjium's accents.txt (about
  124,000 words, CC BY-SA 4.0, credited in Settings, Speaking), downloaded to the phone once from
  jsDelivr at a fixed commit as the Japanese fonts are, and kept in the documents folder, so it works
  offline and no card is sent anywhere. A word is found by its Entry and reading (`accentsOf`; with no
  reading only when the word has one). It shows on a Japanese card's reading (たまꜜご, "flat" for none,
  both when there are two), on a tapped word's reading in the reader's popover, and as the accent
  check's Dictionary row above the recording's and the take's (a drop on the particle after the word
  marked after its last mora).
- **Word tone check** (28 November 2026, the owner, from a mock; `src/core/wordTone.ts`,
  `src/ui/WordToneCheck.tsx`): under a Norwegian card's pitch line, for one word of two syllables or more
  (one syllable is always tone 1), the recording's word tone and the take's, as East Norwegian has them
  (Oslo's): tone 1 starts low on the stressed syllable and rises; tone 2 starts high
  and falls at least 2 semitones before rising. Compared with the recording, as the other checks are,
  and "Pitch not clear enough to say" rather than a guess. When the recording's pitch can't be read, the
  take is compared with the tone dictionary's tone instead (below), and the verdict says so; a homograph's
  two tones leave it unclear.
- **No Norwegian tone comparison against a made voice** (23 December 2026, the owner: Azure doesn't get
  the tones right). A Norwegian card draws the take over the recording only when it's a native speaker's
  (its AudioCredit is filled). Otherwise the take is drawn alone and checked against the dictionary, and a
  word of one syllable or a phrase shows no chart. Hearing sounds' tone questions, the pairs included,
  play only native recordings from the deck (the group was Your words before). The help sheet behind a card's tone
  chip plays two pairs from native speakers' recordings on Wikimedia Commons, got through the server the first time and
  kept (`useToneClips`; 25 December 2026, the owner): the deck had no native recordings then, and lenger/lenge and
  kiosken/kiosker are the pairs Commons has both words of. Commons doesn't say where their speakers are from, and their
  tones weren't checked against the sheet's Oslo shapes. In Read & Listen a
  Norwegian line gets a pitch line only from a real speaker (a podcast's), not a voice made for the text.
- **Norwegian tone dictionary** (28 November 2026, the owner, from a mock with each recommendation picked;
  `src/core/norwegianTones.ts`, `src/ui/norwegianTonesFile.ts`): Språkbanken's NB Uttale (v1.0, National
  Library of Norway, CC0), its East Norwegian "written" transcriptions (Oslo's, as the recordings and the
  check's shapes are), cut by `assets/make-nb-tones.py` to the tone of each word form of two syllables or
  more (about 645,000; one syllable is always tone 1), lowercased, a homograph keeping both. **Shipped in
  the app** (`assets/nb-tones/`, 3.4 MB, under 1 MB packed), not downloaded: jsDelivr can't serve this
  private repo, and the other source, the Read & Listen server, would tie it to that being on. The file is
  front-coded and searched as text (`tonesOf`), never read into a map of every word. It shows as a chip
  on a Norwegian card's back ("Tone 2", "Tone 1 or 2"), on a tapped word in the reader (inflected forms
  included, since the lexicon lists every form), and as the word tone check's Dictionary row. The other
  four dialect areas are left out: they'd need their own pitch shapes in the check too.

## Hosting

- **Beside the Anki sync server** (11 November 2026, by the owner's decision, moved from Fly.io),
  as the `reader` service in `server/docker-compose.yml`, turned on by `reader` in
  `COMPOSE_PROFILES`. Caddy serves it under `/reader` (`server/Caddyfile`), so the app's address
  ends in `/reader`. A merge to `main` that touches `server/` deploys it with the rest
  (`server/update.sh`). The owner chose one place for everything over keeping the memory apart:
  the reader peaked near 334 MB with Thai and Spanish, on top of sync and the MCP, so the server may
  need 2 GB; check `docker stats` after the first texts are written. simplemma has run in its
  low-memory form since 12 November 2026 (Languages), which should bring that down; the whole
  process hasn't been measured again.
- **The time zone (`TZ` in `server/.env`) is Anki's.** Anki decides which study day it is from the
  process's zone, so without it the day started at 4 AM UTC. The reader's own clock and every time
  it stores stay naive UTC whatever `TZ` says (`engine.utc_now`), as they were when the container
  ran in UTC, and `instant()` sends them as UTC.
- **Always on**, so background work isn't cut off. A compose healthcheck reads `/health`; one that
  stops answering shows as unhealthy and `server/update.sh`, on its 15-minute timer, restarts it
  (Fly's own check did this before). An update counts as deployed only once every service is running,
  healthy where it has a healthcheck, and has stayed up for half a minute (22 December 2026: a build
  that worked but crashed as it started was recorded as deployed). Until then each run starts what
  isn't running and looks again, without rebuilding.
- **No cron.** When the app is opened, the server refreshes the lexicon if the snapshot is over 24
  hours old, and tops up the queue of ready texts in the background.
- **Backups.** SQLite on the `reader-data` volume, backed up continuously with Litestream (v0.5.17,
  copied from its official image) to an S3-compatible bucket: the Tigris bucket it used on Fly,
  under the same `ailing` path, so the first start restores the database from it. `start.sh` runs
  the server under `litestream replicate` whenever `BUCKET_NAME` is set (`READER_BUCKET_*` in
  `.env`), restoring the database first if the volume is empty; without it, the server runs alone.
  Only one server may write to the bucket at a time: stop the Fly app before starting this one
  (`server/README.md`, Read & Listen).
- **Login.** The app is public and holds paid API keys. One long passphrase (`READER_PASSPHRASE`),
  entered once in the app and kept in the iOS keychain (`expo-secure-store`), sent with every API
  call and checked on every API route. A request's body is read only once that check has passed
  (`before_body.py`, 24 December 2026): FastAPI on its own reads all of it first, into memory.

## Lexicon

- A note's tier comes from its weakest reviewed **reading or listening card**, its Front and Audio
  cards (15 November 2026, the owner's decision from a review of the learning science): **mature**
  if the lowest interval is 21 days or more, **young** if reviewed but below that, **unreviewed** if
  no card has been reviewed (`server/reader/src/franki_reader/tiers.py`). The Reverse card (English to
  the word) is production, which says little about whether a word is recognized in a text, and used to
  hold a word young while its Front card was long mature. When a note has no studied Front or Audio
  card, all its cards decide, so a word studied only from English still counts as studied. What
  counts as known for coverage is unchanged (any studied card). The tier picks stretch words and marks
  M or Y in the model's list; `Entry.stability` is read from the same cards. A suspended card is
  left out first, as below.
- **A suspended card doesn't count** (13 November 2026, the owner's decision from a review of the
  teaching). The owner's presets suspend leeches, so a suspended card is the word the learner keeps
  failing: a note whose reviewed cards are all suspended is unreviewed, so it isn't known for
  coverage and is never a stretch word, and a note with another unsuspended reviewed card is tiered
  from that one. The cards' `queue` is read with their type and interval (`collection.py`, -1 is
  suspended; `build_entries` leaves those cards out).
- **Work in leeches** (30 November 2026, the owner: leeches should be folded into series "organically",
  not forced). A per-language switch, off by default (Settings, Practice words; `Settings.leech_words`).
  The snapshot reads each note's `leech` tag (`Entry.leech`, `collection.read_entries`), and with the
  switch on `pick_stretch(leeches=True)` makes sure one leech is among the candidates, in the place of the
  last word. It has to be a leech still being studied: young, not waiting for its review and not a
  stretch word already today, so a suspended leech (unreviewed, the 13 November rule above stays) and a
  recovered one (mature) are left out. In "Fit the text" mode it is one of the 15 words the model may
  choose from, so a leech that doesn't suit the topic or episode is simply not used; in "Any word" mode the
  picks are forced as before, so it is used. One leech at most per text, and series episodes take the
  same path. The shelf's reviewed-today text and Read a text with these words don't add one. Display of the
  tag lags by the snapshot's age (up to a day) after the server first deploys.
- Mature and young both count as known for coverage. The prompt asks the model to favor mature words.
- **Partial:** a word that only appears inside a longer deck entry (รับ inside รับอะไรดี). It counts as
  unknown for coverage, and its gloss can point at the entry it came from.
- **A compound known by splitting is glossed as itself, never as its parts** (13 November 2026). A
  word that splits cleanly into deck entries counts as known (เข้าใจ from เข้า and ใจ, ลูกน้ำ, หน้าที่;
  Japanese compounds Sudachi keeps whole the same way), but the reader used to gloss it part by part
  ("enter + heart"), which misleads for an opaque compound. Such a word now needs a gloss of its own:
  Thai's prompt asks the model to gloss every word it joins from two list words, and any it doesn't
  is asked for with the text's other unglossed words (Generation and coverage, the meanings pass). If
  there's still none, the app shows the parts' meanings labeled as parts ("Parts: to enter + heart",
  `parts` beside `gloss` in the API, `meaningOf` in src/reader/languages.ts), so they aren't read as
  its meaning, aren't put in a new note's Meaning, and aren't a word question's answer.
- **What's due and reviewed** (13 November 2026). Each note keeps, from the snapshot's study day,
  whether a card was due and not yet answered that day (`due`: Anki's `is:due` without `rated:1`),
  whether one was answered that day on any device (`reviewed`, `rated:1`), and how many study days
  after it the soonest card comes due (`due_in`, from the cards' due day or learning step). A
  snapshot can be from an earlier study day than today, so on a later day a word is taken as waiting
  once `due_in` says it has come due, and nothing is known to be reviewed. Stretch words, and the
  words a new text may use, read these (Generation and coverage). Still read only: `test_collection.py` checks a read leaves nothing to send.
- Only the latest snapshot is kept. No history.
- **Transliteration** (Thai; Japanese's reading is the same field): a word's popover always shows it under the meaning (18 November 2026,
  by the owner's decision; it used to sit behind a "Show transliteration" button). A deck word shows
  its note's `Transliteration` field, kept in the snapshot. A word off the list shows the one the model
  writes beside its gloss, in the style of the deck's (tone marks, syllables joined by hyphens), stored
  with the text (`texts.translits`). It can't be checked in code the way coverage is, so it's the model's
  word for it, and a word it gave none for shows none rather than a guess. Texts written before
  this have none for their off-list words. Only Thai's prompt asks for it.
- **IPA** (15 November 2026, by the owner's decision): the word popover shows a word's IPA beside the word, and tapping it opens a tooltip
  with where it's from ("IPA from Wiktionary"; 18 November 2026, it was a status line), in every language that has voices (English since 1 December 2026, issue #296). It's there by default;
  there is no setting. A token carries `ipa` and `ipa_source`, one of four:
  - **`wiktionary`**: the tables are Wiktionary's, built from kaikki.org's extracts by `scripts/build_ipa.py`
    into `data/ipa/<code>.tsv.gz` (`ipa.py`), under CC BY-SA 4.0, which Settings, Reading and listening says.
    **A word is looked up as written, never through its dictionary form**: a form's pronunciation isn't
    its lemma's (hablé is not hablar), and Russian stress moves between forms, so a form with no entry
    shows nothing from the table. Russian, Polish and Thai have entries for nearly every form; the
    others mostly have lemmas. A homograph takes the first entry that has IPA. Measured on the owner's
    decks (30 to 60 notes a language), single words had IPA for 100% of Russian, Polish and French, 95% of
    German, 93% of Spanish, 81% of Greek and 24% of Norwegian.
    **English is General American** (the app is written in American English): its Wiktionary entries
    list a pronunciation per accent, so the build takes the one tagged General American, else US, else
    one with no accent named, else one whose note names the US, and only then Received Pronunciation
    or UK (`pick_english` in `build_ipa.py`, which also passes over a letter's name, a for /eɪ/, and a
    weak form where there's a full one). A word given only in some other accent has none in the table
    (to, said in India) and goes to `ai`. The table has 92,772 words, most forms among them; a
    paragraph of ordinary prose had IPA for 95 of its 96 words. English has no sound guide, so its
    popover has no How it's said. The MCP's fill_pronunciation fills English notes too (17 December 2026), since English cards play no sound.
  - **`rules`** (Japanese): the kana reading (the deck's KanaReading, else Sudachi's) turned into IPA by
    rule (`kana_ipa.py`), in Wiktionary's phonemic style. Approximate: no pitch accent, no devoicing.
  - **`parts`** (Thai, 30 November 2026, by the owner's decision): Thai's table has single words but few
    compounds or phrases (ส่วน and ใหญ่, not ส่วนใหญ่), so a Thai word with no entry is put together from
    its words' entries (`ipa.thai_compound`), and kept only when it agrees with the word's romanization
    syllable for syllable and tone for tone (`thai_romanization.agrees`): that refuses a compound that
    inserts a syllable between its parts (ผลไม้) and a lone consonant read as its letter's name (ตา + ม
    + หา for ตามหา). It needs a romanization (the deck's, else the text's), so a word with none gets
    none this way. On the owner's deck it gave IPA to 110 of the 117 Thai notes the table had none for.
    It comes after the table and before `ai`.
  - **`ai`**: written by Claude for a word the table has none for (`ai_ipa.py`), shown labeled as AI
    everywhere (the IPA drawn in the warning color, "IPA written by AI, may be wrong" in its tooltip, "Written by AI. Check
    it before saving." under the note's field), since nothing checks it and stress is where it goes
    wrong. The table always wins. It's asked after a text is written, in the same background pass as the
    meanings, one call of up to 150 words with the line each is in, and kept for the language
    (`word_ipa`), so a tap never makes a call; a word it gives nothing usable for is kept empty and not
    asked again. A failed call waits `FAILURE_COOLDOWN` and its cost is reported (`/api/costs`, `ipa`).
  Saving a word to the deck fills the note's **Pronunciation** field with the IPA, to check before saving.
- **The word popover's layout** (18 November 2026, by the owner's decision, mocked as option G). The meaning's line carries the word's
  register chip and, for a word whose note is in the deck (`inDeck`), a card-stack icon with a check, drawn from two SF Symbols; its tooltip says
  "In your deck". The other statuses (a name, only inside a phrase, not in the deck, learned in WaniKani) keep their text line. The IPA is
  amber when written by AI. Both tooltips open above the text, and below it when the popover is near the top of the screen
  (`ReadWordTips.tsx`), and close on the next tap or after a few seconds.
  **On a card** (18 November 2026, by the owner's decision) the back shows that field after the answer:
  behind a "Show pronunciation" tap when the card already keeps a reading behind one (a Transliteration, a
  KanaReading: Thai, Japanese), so the sound isn't given away while the reading is hidden, and plainly
  otherwise (`renderCard`). The MCP's `fill_pronunciation` fills the field for notes already in the deck,
  from `/api/pronunciations` (`ipa.ipa_of_entry`, the same lookup a text's token gets, so a card and the
  popup agree; a Thai note sends its Transliteration for `parts` to be checked against): previewed first, never over a field with anything in it, and a note whose IPA is `ai`
  is tagged `ipa-unverified`. A single word the tables lack (most of Norwegian's: Wiktionary's Bokmål entries
  mostly have no pronunciation) is written by Claude from the note's example sentence when the call sets `ask_claude`
  (the MCP's default, 19 December 2026, by the owner's decision): the cheap model, a few cents a batch, kept in `word_ipa`
  so a word is asked once, and the response's `claude` says "off" (no key on the server) or "failed" (the call failed, or one
  did within `FAILURE_COOLDOWN`) so the MCP can tell the owner. A phrase is never asked. What Claude wrote is kept under the style it was asked in (`ipa_styles.py`, hashed per language into `meta`): editing a language's style there makes its kept words be asked again at the next start, with nothing else to update. Norwegian, Spanish and Greek were tightened that way on 19 December 2026 (Norwegian: word tone (²), /ʉ/, /ʏ/, doubled consonants; Spanish: Castilian as the table is, the stress mark before the syllable's consonant; Greek: γ, -ημα). Invisible characters Claude writes into an IPA are taken out (`ai_ipa._INVISIBLE`). Without `ask_claude` it reads only and costs nothing.
  A daily fill for notes added since (`set_pronunciation_auto_fill`) is off until the owner turns it on, and asks Claude too.
  The field is in `omnilanguageFieldNames`, after Forms, where `add_field` puts it: the live note type
  needs it too (`add_field`, which makes every device download the whole collection once, so sync every
  device first), or a TSV with no `#columns` header maps by position onto a field that isn't there.
  The editor leaves the prefilled key out of a note type that has no such field.

## Languages

Spanish was added on 26 October 2026, by the owner's decision, ahead of the Milestone 1 exit check
and of Milestone 3 where the brief put it. Mining followed on 12 November 2026 (Client). Thai
works as before.

German, French, Russian, Greek, Polish and Norwegian (Bokmål) followed on 12 November 2026, at the
owner's request for "all my other languages" but English (added later, below). Japanese, held back then, followed on
13 November 2026 (Japanese, below). The Backlog decks (Portuguese, Italian, Esperanto, Chinese) were empty, and Loopless Letters is
Thai letters, so none of them is a language here. Each new language works as Spanish does
(`spaced.py`, below), with its own deck, voices, list of common words and grammar points
(Grammar). A language with no grammar points would say so on the Grammar screen.

- **Each language's deck is a setting** (12 November 2026, by the owner's decision): `decks` in
  `/api/settings`, chosen on the language's settings page from Franki's decks, defaulting to the owner's. A
  language's skipped subdecks (Thai's consonant classes) are skipped under whichever deck is chosen
  (`with_deck`). Changing the deck forgets the old snapshot and reads the new deck at once, so a
  text is never written from the old deck's words; texts already waiting stay as they are. Another
  language still needs its deck, voices and rules for its entries in code (`languages.py`,
  `spaced.py`) and a list of common words (`scripts/build_common.py`).

- **One setting, `language`** (`th`, `es`, `de`, `fr`, `ru`, `el`, `pl`, `nb`, `ja`, `en` or `tok`), picks the
  language new texts are written and served in. It's the menu in the shelf's header. **Topics are shared**: a topic like "At a
  coffee shop" has texts in each language. The lexicon snapshot, ready texts, difficulty, progress,
  past texts, marked words, practiced stretch words and failures are per language. Only the current
  language is topped up in the background, so a second language doesn't double the spending.
  `server/reader/src/franki_reader/languages.py` holds what differs: the deck, the query, the voices,
  whether words are written with spaces, the default common-words count and what the prompt says
  about the variety (Mexican Spanish, Bokmål).
- **How many common words count as known is a setting for each language but Thai** (12 November
  2026, the owner's decision: they weren't sure of their level in each, and found 10,000 a stretch
  for every language, Spanish included): `common` in `/api/settings`, None, 250, 500, 1,000, 2,000, 3,000,
  5,000 or 10,000, chosen on the language's settings page under the deck. The defaults are first guesses from
  each deck, to be moved by feel: Spanish keeps 10,000, so nothing changed under it; German, French,
  Russian and Greek, whose decks hold advanced words, 3,000; Norwegian, whose deck holds everyday
  words, 1,000; Polish, a beginner's deck, 250 (first tried with none, so only the deck counted; the
  first Polish text came out as strings of unrelated nouns, since 89 words have no connectives, and
  1,000 was too many for someone two or three Duolingo units in, so 250 and 500 were added: the most
  common 250 families are mostly the small words). The count goes in each request, not the cached system prompt, so changing it costs no
  cache. A text already waiting keeps the count it was written with, as with difficulty.
- **The other decks**, checked on 12 November 2026: German (`🥨 Deutsch`, about 270 studied notes),
  French (`🥐 Français`, 280), Russian (`🐻 Русский`, 170) and Greek (`🏝️ Ελληνικά`, 455) are
  mostly advanced words and phrases, like Spanish's; Norwegian (`🐟 Norsk`, 150) is everyday words;
  Polish (`💈 Polski`, 89) is a beginner's (ta kobieta, i, nie, jeść / zjeść). Polish's subdecks
  (Odmiana, Przypadki, Rekcja) are conjugation and case drills ("czekać (to wait) - wy"), not
  words, so they're skipped like Thai's consonant classes.
- **The Spanish deck** is `👅 Languages::🌮 Español`, with the same Omnilanguage note type as Thai,
  so the snapshot reads Entry and Meaning the same way. What it holds, checked against the real deck
  on 26 October 2026: about 790 notes of advanced words and phrases (el blindaje, a quemarropa,
  mantener a raya, cerciorarse), and no everyday words at all (casa, tener, de: none).
- **What counts as known outside Thai** (owner's decision, for Spanish first). Since the Spanish
  deck holds no everyday words, the deck alone can't be the dictionary as it is for Thai: almost no
  text would reach 90%. A word counts as known when its lemma is one of the language's **most
  common word families**, as many as the `common` setting says, or a **reviewed deck entry**. Each
  list (`server/reader/src/franki_reader/data/<code>_common.txt`, 10,000 long, most common first)
  is built by `server/reader/scripts/build_common.py` from wordfreq's 50,000 most common forms,
  each lemmatized with simplemma and its frequency added to its lemma's, so a verb whose use is
  spread over many forms (sentar: sentamos, sentó) still counts. Ranking single forms instead
  missed llover, sentar and disculpar. wordfreq counts the web, so every list also held English
  ("the", "of", "http"), single letters and Roman numerals, which counted as known and were offered in
  Suggested words; the script leaves them out (`stray`, 23 December 2026; `tests/test_common_lists.py`),
  keeping the language's own (Polish "to" and "on", Norwegian "for"). Everyday Spanish dialogues measured 100% at 10,000; a sentence of rare words
  (ornitorrinco, escabulló, estuario) is flagged. wordfreq writes Greek's final sigma as σ, so the
  script puts ς back before lemmatizing. `server/reader/src/franki_reader/spaced.py` is the
  checker, one for every language but Thai (it was `spanish.py`):
  - Lemmas from simplemma (hablé, hablaríamos to hablar), loaded the first time a language is
    used, in simplemma's **low-memory form** (12 November 2026). The default form took 99 MB for
    Spanish and 408 MB for Polish; the low-memory one takes 12 MB and 54 MB, gives the same lemma
    for every listed word and two inflections of each, and is about as fast. Before it, Thai alone
    peaked near 233 MB and Thai with Spanish near 334 MB, measured on Fly's 512 MB machine.
  - Spanish pronouns joined to a verb come off (dámelo to dar), and a reflexive entry matches its
    forms (cerciorarse matches cercioramos and cerciorándonos).
  - An entry's article, infinitive marker or reflexive pronoun is ignored, and counts as known in
    its own right, since it was studied with the entry: el blindaje, der Gipfel, l'amertume,
    en butikk, å vente, sich verlieben, se balader, bać się, å skynde seg, and Polish's
    gender markers (ta kobieta). Alternatives split on "/" are each an entry (jeść / zjeść,
    ποιος/ποια/ποιο, der Verräter / die Verräterin), and a lone article among them isn't
    (der/die Mitwirkende); a note in parentheses is ignored (zweifeln (an)).
  - French elisions are words of their own (l'homme is l' + homme, l' counting as le). simplemma
    takes a French past participle for an adjective (craché) and some present forms for nouns
    (balade), so a French word ending like a regular verb form is also tried as that verb's
    infinitive, against deck entries only, never the common words. Polish forms simplemma gets
    wrong (je for jeść, zjadła) aren't guessed: they come back to the model as unknown words.
  - Russian ё and е are the same letter for matching, since texts, the lists and simplemma each
    write one or the other. A hyphenated word (что-то, peut-être) is known when it's listed or
    every part is.
  - A deck phrase is found by its lemmas and becomes one token, counted once, like a Thai compound:
    mantuvimos a raya is known, as mantener a raya. A rare word only inside a deck phrase
    (quemarropa, from a quemarropa) is partial, as in Thai.
  - Words are written with spaces, so the model puts `|` where a space goes
    (`¿Qué|quieres|*tomar*?`) and the server turns each back into a space. A stretch word can be
    inflected, and counts as the entry it's a form of.
- **The prompt** outside Thai is one template (`_SPACED_INSTRUCTIONS`): the list is the learner's
  flashcard words, and each request says how many common words are allowed besides ("the 3,000
  most common German words in all their forms", or "only the list" when the setting is none). A
  language's variety is named where it matters: Mexican Spanish (ustedes, never vosotros), Bokmål,
  Modern Greek with accents, Russian with ё. Each language has its own cached system prompt.
- **Voices**: a man's voice and a woman's, Azure's standard neural voices for the country,
  checked to exist with the MCP's `list_voices`: Mexican Spanish `es-MX-JorgeNeural` and
  `es-MX-DaliaNeural` (the owner's choice), German `de-DE-ConradNeural` and `de-DE-KatjaNeural`,
  French `fr-FR-HenriNeural` and `fr-FR-DeniseNeural`, Russian `ru-RU-DmitryNeural` and
  `ru-RU-SvetlanaNeural`, Greek `el-GR-NestorasNeural` and `el-GR-AthinaNeural`, Polish
  `pl-PL-MarekNeural` and `pl-PL-ZofiaNeural`, Norwegian `nb-NO-FinnNeural` and
  `nb-NO-PernilleNeural`. Each language also has a second voice of each gender where Azure's
  standard voices have one, for a dialogue between two men or two women (Audio). The speech
  request's language comes from the voice's name.
- **In the app**, a word known for being common rather than from the deck says "A common word" in
  the marked words list (the gloss leaves it out when the frequency meter shows), and outside Thai the highlight's row in the reader's key is "Might be new to you". Every
  language but Thai is set a little smaller than Thai.
- **How common a word is** (13 November 2026, the owner's idea, to decide what to add to the deck):
  the word popup shows a four-bar meter, a band (very common up to 1,000, common to 3,000, uncommon
  to 10,000, rare beyond) and the word's place, "Uncommon · #6,412", from `rank` on each word of a
  text (`frequency.py`: the place in `data/<code>_common.txt`, by dictionary form, so hablé shows
  hablar's; `null` past the list's end, which the app calls rare). Thai has a list for this too,
  `data/th_common.txt`, built by `build_common.py` from two sources (wordfreq has no Thai): the
  word counts of the Thai National Corpus that PyThaiNLP ships, which is mostly written Thai, and
  every third line of OpenSubtitles' Thai subtitles from OPUS, which are speech (downloaded on the
  first run into the temp folder; about a minute on four cores). A word ranks by the average of its
  frequency in the two, so casual words land where they're said (ครับ from #199 to #49, โอเค from
  absent to #198, ป่ะ from #7,248 to #4,378). The subtitles are cut into words with the corpus's
  words added to PyThaiNLP's dictionary, so a casual word the corpus lists isn't split, and words
  outside that dictionary are dropped (the subtitles leave fragments like ยนะ). Every other
  language's list is wordfreq's blend, which already includes subtitles and social media. It only
  ranks: Thai still counts only its deck as known. The licences of the corpus and of OpenSubtitles
  aren't confirmed. A name shows nothing.
- **Topic ideas** are ranked by fit for Thai only: their words are Thai, so every other language
  keeps the listed order.
- The reading log names each language in English, lowercase (`thai`, `spanish`, `german`, `french`,
  `russian`, `greek`, `polish`, `norwegian`, `japanese`, `english`).

### English

Added on 13 November 2026, at the owner's request: texts written around the rare words in
`👅 Languages::🗽 English` (chiliastic, velleity, kenosis), to read them in use. It works as the other
spaced languages do, with these differences:

- **The deck is the learner's own words, and common words carry the text.** The deck holds rare
  words and no everyday ones, as Spanish's does, so `common` defaults to 5,000 and is changed like
  the others'. Voices are Azure's en-US Guy, Davis, Jenny and Aria; the prompt asks for American English.
- **The learner already reads English**, so the prompt asks for `english` as a plainer paraphrase of
  the line and each gloss as a short definition or synonym, not a translation.
- **Rare words' forms** (velleities, kenoses, apricating) aren't known to simplemma, so `spaced.py`
  also tries a form's ending as its deck entry (`Rules.guesses`), against deck entries only.
- **No Practice tools and no grammar points**: telling the time or money in English is something the
  learner already does (`TOOL_LANGUAGES` leaves it out), and the grammar catalog has none for it.
- **Hidden until the app was rebuilt with it**, as Japanese was: `HIDDEN_LANGUAGES` in
  `languages.py` keeps a language out of the shelf and settings for a build that has no entry for
  it. Emptied on 17 November 2026, once the owner's build had both (the owner's confirmation).
  Toki Pona was hidden the same way from 27 November and emptied again on 29 November 2026, at the
  owner's request.

### Toki Pona (read, not heard)

Added on 24 November 2026, at the owner's request, so the example sentences on its deck's cards
(`👅 Languages::🙂 toki pona`, Lipu Linku's jan Lakuse words) get the same tap-a-word meanings as
every other language. On 27 November 2026 it also became a language texts are written in, with no
audio: Azure has no Toki Pona voice, so texts in it are read and never heard. It is the one language
with no voices (`Language.speaks` is false in `languages.py`), and that is what the rest follows from.

- **Texts work as in any spaced language**: written from the deck's words, checked in code against
  the 95-98% floor, glossed word by word, on the shelf, in daily tasks and in Your own text. The
  deck has only about 136 words, so a text written only from them stalls on noun strings, as
  Polish's 89 words did. Its particles and a few other function words count as known too, all of
  them (`data/tok_common.txt`, `common_fixed=True`), so the `common` setting doesn't apply to it
  (`PATCH /api/settings` refuses one, 422) and its settings page leaves out the common-words row.
- **Its daily task is off until chosen** (`Language.rotates_by_default`, `read_plan.default_mode`;
  the app's `dailyModeOf` says the same), because a language never read goes first in the rotation
  and a task for it would have appeared on the first day. It is listed in Daily tasks like the others.
- **Nothing is ever recorded in it.** `Engine.line_audio` returns None for a language that doesn't
  speak, so `make_audio`, the audio routes, `rerecord` and the slow recording all skip it, and
  `rendered_text` sends every line with `audio: false` even when Azure is set up. Settings sends no
  `voices` or `cast` for it (`SPEAKING_LANGUAGES` is what lists them, and `PATCH` refuses both, 422),
  and a story gives its characters no voices. There are no lessons, grammar points, forms or
  Practice tools in it either.
- **No lemmatizer and no frequency list.** simplemma has none, so `spaced.lemma` returns the word
  as written (`lemmatizes=False`), and `frequency.has_frequency_list` is false for a language whose
  common words are all counted, so the popup shows no "Rare".
- **The app keeps it out of `Language` and puts it in `GlossLanguage`**, which is what a text, the
  shelf and the server's `language` setting are typed as. `Language` stays the ten with voices, which
  every voice, Practice, lesson and common-words screen walks (`LANGUAGE_ORDER`), so those never meet
  it. A screen that asks for a `Language` from the reader's setting takes `spokenLanguage(...)`, and
  one that only needs its name, font or speech tag takes `glossInfo(...)`. Its deck is in
  `glossOnlyDecks`, found with `deckOf`. The Your own text picker lists it after the others
  (`TEXT_LANGUAGE_ORDER`).
- **The phone's one language never holds it.** Practice and Lessons read `toolPrefs().language`,
  which `useAppLanguageSync` sets from the server's language only when it is a `Language`, so
  switching the shelf to Toki Pona leaves them on the language they had. Picking a language in
  either of them switches the server's language back.
- **A silent text is already a state of the reader.** The footer drops the player ("No audio for this
  text."), the line play buttons and listen-first never show, Play all, Play Next, Play Later and
  Listen without the text are left off for it (`useQueueMenu`, the shelf, `ReadPastTexts`), and a
  download keeps the words only (`wholeText` is true with no recordings to fetch).
- **Its flag is a smiley** (`assets/flags/tok.png`, drawn like the others at 26 points in 1x, @2x
  and @3x), the deck's 🙂.
- **A tapped word nothing glosses** still gets its meaning from Claude (`/api/word-meaning`, the
  same cached call as any language), which is the one place its quality depends on Claude's Toki Pona.
- **Add to deck works** from its popover, into its own deck, through the same note queue: it needs
  no Toki Pona rules, since the prompt names the language, `ROMANIZED` and `EXTRAS` leave it with the
  common fields only, and the `Language` field comes out as `toki pona`, as in the deck's own notes
  (`test_note_queue.py`). Quick add and the other lists of languages don't offer it, since they walk
  `decks`.
- **A tapped word is said by the phone's Finnish voice** when it has no recording (`GLOSS_ONLY.tok.voice`;
  the owner's choice, 28 November 2026, #932): Finnish has every Toki Pona sound and reads its spelling as
  written. Its keyboard and VoiceOver stay English (`speech`). Every word in the deck has a speaker's
  recording from Lipu Linku, so this is for a word with no note.
- **A new note in it is recorded in a Finnish Azure voice**, the same choice: the voice saved for `tok` in the
  collection's `frankiAudioVoices` (set with the MCP's `set_audio_voice`), which both the MCP's `add_notes` and
  the phone read (`STAND_IN_LANGUAGES`, `src/core/recording.ts`), since Settings, Voices has no Toki Pona row.

### Japanese

Added on 13 November 2026, by the owner's decision, with its grammar points, vocabulary check,
Quick add and Practice tools. The deck is `👅 Languages::🍥 日本語` (about 390 notes, 189 studied when added: intermediate
words and phrases like 劇団, 約束を破る, 見せびらかす, 経験する), with the reading in `KanaReading`
rather than `Transliteration` (`Language.translit_field`).

- **Known words come from three places**, the owner's choice: the studied deck notes, the
  vocabulary learned in WaniKani, and Japanese's most common words, up to the `common` setting
  (default 2,000, a first guess, since WaniKani covers much of the everyday vocabulary). Particles,
  auxiliaries and numbers always count as known: they're grammar, not vocabulary.
- **WaniKani** (`wanikani.py`): a vocabulary or kana vocabulary subject counts once it's at Guru
  (SRS stage 5) or above, and Master (7) or above is listed to the model as well known. The server
  reads it with `WANIKANI_TOKEN` in `server/.env`, a read-only token from WaniKani's settings, once
  a day with the Japanese deck, and keeps the last list when WaniKani can't be reached. Without the
  token, Japanese counts its deck and common words only. The words are known but aren't deck words:
  they're listed in the model's word list beside the deck's (negative ids, so they never meet a
  note id), gloss with WaniKani's meaning, and say "Learned in WaniKani" in the app. Nothing is
  ever sent to WaniKani.
- **Meanings for production notes** (24 November 2026, the owner's choice, widened 26 December 2026;
  `wanikani_senses.py`, `/api/wanikani-meanings`). The app's production note for a word at Guru
  (src/wanikani/production.ts) gets its Meaning from WaniKani's glosses, which aren't written to the house
  style: 早々 is "as soon as; quickly; early", and nothing says which glosses are different senses (月
  "moon; month"). Before a batch of notes is saved, the app sends each word's accepted glosses and
  WaniKani's example sentences; Claude writes one meaning line per sense, rewording or dropping a gloss
  that misleads but adding no sense of its own, and picks a sentence and label for each when there are
  several. Code keeps an answer only when it's one to three plain lines, several each with their own
  sentence and label, and numbers them as the house style does (Meaning, Context, ContextTranslation and
  ContextLabels, line for line). The reading, sentences and recording stay WaniKani's. An answer that
  fails the check, Read & Listen off, or the server out of reach all give the note WaniKani's first three
  glosses on one line; it isn't asked about again. The writing model is used, not Haiku, since this is
  wording a card is tested on.
  (Since 1 December 2026 the senses go to the note queue with the word: the hand-off, below.)
- **The hand-off at Guru** (1 December 2026, the owner's choice; `note_queue.py`, src/wanikani/
  handoff.ts). A word at Guru goes to the note queue, not straight into the deck: its meaning,
  WaniKani's reading, sentences and recording go with it (`QueuedWaniKani.given`, kept over Claude's), Claude
  fills in the rest and the cards it gets, and is asked whether it's worth a card at all: "word",
  "kanji" (rarely met, but one of the clearest words for a kanji: its front card alone) or "no", which
  the queue lists apart for the owner to stop reviewing or keep. Only WaniKani's words are asked, since
  the owner didn't choose them. The IPA is written by rule from WaniKani's main reading
  (`wanikani_ipa`), put first in KanaReading: Sudachi's guess for a counter-day (四日 as よんにち, not
  よっか) gave a note an IPA that didn't match its recording. Saving is the approval, as for any queued
  word. A word the collection already has a note for is adopted rather than duplicated: that note is
  tagged for WaniKani and takes WaniKani's reading, IPA and recording where its own disagree. WaniKani
  stops asking a word once its note's front card has been studied in Franki, and a radical once it has
  passed Guru; kanji stay with WaniKani. An answer of Hard or better on any of the word's cards sends
  WaniKani a correct review while one is up, so its stages and review count keep up; Again sends
  nothing, since a miss would drop the word toward Apprentice and hold back lessons.
- **Splitting a line** (`japanese.py`): Japanese has no spaces, so the server splits each line
  itself with SudachiPy (core dictionary, mode C), never by the model's `|`. A word is what's
  tapped: a verb or adjective with what conjugates it (行きました, 食べさせられた, 待って), a prefix
  with the word after it (お茶), a suffix with the noun before it (学生たち) but not after a name.
  Words match by Sudachi's surface, dictionary and normalized forms, so 行きました is 行く, and
  spelling variants meet (引越し and 引っ越し, できる and 出来る). A deck phrase (約束を破る) is found
  by its morphemes and is one word, conjugated or not; a suru verb's noun and a na-adjective's stem
  count too. A compound Sudachi keeps whole is known when its shortest units are. MeCab with UniDic
  was the other choice; Sudachi was picked for its normalized forms. Its dictionary adds about 70 MB.
- **Readings**: each word's reading is Sudachi's, in hiragana, as the word is written in the text
  (破った is やぶった), except the deck's `KanaReading` for an entry written exactly as on the note.
  A word in kana only, or with digits (Sudachi reads 13日 as イチミッカ), has none. The popover's
  button says "Show reading".
- **Common words**: `data/ja_common.txt`, built by `build_common.py` from wordfreq's Japanese list,
  each form grouped by Sudachi's normalized form and shown as its most frequent dictionary form.
  wordfreq's forms are MeCab's pieces (し, なっ, まし), so a few of the listed words are fragments;
  they still count their family.
- **The vocabulary check** asks only content words in their dictionary form (`japanese.quiz_word`:
  no particles, auxiliaries, names, numbers, lone kana or pieces ending in っ), and Claude gives an
  empty meaning, so the word is dropped, for a piece Sudachi reads as a word (まし, あり). Words
  learned in WaniKani are left out like deck words, and a word written only in katakana is a
  giveaway, as most are English loanwords. The ranks stay the list's, so a score maps to the
  setting as in the other languages.
- **Quick add** (`note_queue.py`) writes a Japanese word's reading into `KanaReading`, in kana,
  and refuses one with kanji or Latin letters; Japanese has no romanized sentence.
- **The prompt** is the template the spaced languages share, with Japanese's own rule for `|`
  (between words, and never a space) and its variety: standard Japanese, kanji where a native
  speaker would use them, never romaji.
- **Voices**: `ja-JP-KeitaNeural` and `ja-JP-DaichiNeural` (men), `ja-JP-NanamiNeural` and
  `ja-JP-AoiNeural` (women). Azure bills a Japanese character as two (`tts.billed_chars`), which
  the cost figures count.
- **Grammar points** (ten at first: polite ます, past, ている, たい, てください, the volitional,
  conditionals, the causative, てしまう, keigo; its course brought the rest, 25 December 2026) are found from Sudachi's morphemes in
  `grammar_japanese.py`: the auxiliary ます, た by its normalized form (読んだ's だ is た), the
  volitional by its conjugation form. The potential and the passive share られる, so neither is a
  point. ます and the past are in almost every Japanese line, so the cap on points not set would
  keep them out of texts: both read as Know it until the owner chooses otherwise (the catalog's
  `known`, the owner's decision). Each point has a JLPT level (`jlpt`: ます, the past, ている, たい and
  てください N5; the volitional, conditionals, the causative and てしまう N4; keigo N3; the course's N5 or N4, the
  assistant's placement, the owner's to correct), shown as a badge on the Grammar screen, where "I
  know grammar through N_" sets Know it at that level or easier (Practice kept) and Don't know it
  above it. The owner chose this over a level stored on the server, so a point added later isn't
  affected by it. Levels offered are the ones the language's points have.
- **Phrases in new-card order and tiers** (17 November 2026): a deck entry is a phrase when the
  lexicon would file it as one (`japanese.is_phrase`: several words once what conjugates the last is
  set aside, a prefix or suffix not counting), so 約束を破る and 気を失う have no rank and go first
  and in Tier 1. Before, a phrase was ranked by its head word (気を失う as 気, #87). **A run of
  nouns is one word here** (18 November 2026, the owner's decision): Sudachi splits a numeral from
  its noun (一月 is 一 and 月), which made every month, 百円 and 一日中 a Tier 1 phrase. Tiering and
  the new-card order ask `is_phrase`/`rank_of` with `nouns_are_one_word`, so they rank by the list or
  fall to the last tier like any word; an entry with a particle, verb or adjective is still a phrase.
  The reader's own word checks keep the default count.
- **Practice** (`src/tools/japanese/`): telling the time, dates and money, each answer in kanji
  with its reading in hiragana where the other languages show a romanization. The counters' sound
  changes are worked out in `numbers.ts` (四時 よじ, 六分 ろっぷん, 一日 ついたち, 四円 よえん). A
  date's other forms are the short weekday and the era year (令和, 平成, 昭和, by the day each
  began, first year 元年), and a date typed in kana is accepted as its reading. Prices are whole
  yen. Reading the script has kana words (`script.ts`, 17 November 2026, the owner's decision; it was
  left to WaniKani before): small っ and ゃ, long vowels, ん on its own and katakana's small
  vowels, answered in Hepburn romaji.
- **Answers in kana** (17 November 2026): Type it, Answer by speaking and the form quiz take a word or line as its reading in kana, romaji read as kana and
  katakana for hiragana (`compareTypedAnswer`, `src/core/kana.ts`). A missing ゛ or ゜ is a wrong
  letter, not a missing accent (`stripMarks`). Japanese text is drawn in Hiragino Sans
  (`japaneseFont`), so kanji keep their Japanese forms.
- **Recordings from the reading** (17 November 2026, #480, the owner's choice): a card's recording
  in the app and the MCP's add_tts_audio send the word's KanaReading. The server says it in the
  word's place (Azure's `<sub alias>`, `Part.reading`) only where Sudachi reads the kanji otherwise
  (`japanese.spoken_reading`: 今日 meant as こんにち), since kanji as written keep the word's pitch,
  which kana alone can lose (はし). A kanji on its own always takes the reading (the owner's choice,
  31 December 2026, over trusting Sudachi there: a voice said 町 as ちょう, not まち). The MCP asks
  `/api/readings`. Azure's Japanese phonemes weren't
  used: they need a pitch accent no reading carries.
- **Verb forms** (17 November 2026, #479): `conjugation.py` writes a verb's Forms lines from its
  conjugation type as Sudachi gives it (五段-ラ行 for 帰る), seventeen forms with their readings, for
  the MCP's fill_forms (`/api/conjugations`). Japanese grammar points name the groups they practice.
- **Furigana** (17 November 2026, #477, the owner's choices: three settings, per kanji, the
  sentence too): Settings, Furigana is Off (the default), every kanji, or kanji not learned in
  WaniKani (Guru or above, and none over a word learned there as vocabulary). Shown only once the
  answer is, over the word and its example sentence's words (`src/core/furigana.ts`, `Ruby.tsx`).
  A run of kanji is split by WaniKani's kanji readings where they allow one way, else read whole.
  WaniKani's kanji and learned items are read once a study day while it's on
  (`src/wanikani/furigana.ts`).
- **Similar words** (17 November 2026, #478): a Japanese lookalike shares a start of two
  characters with a kanji in it (経験, 経験する); words a kanji apart (劇団, 劇場) are asked in
  Similar words but not held apart; by ear, a long vowel heard short and a missed small っ or ゃ
  make sound-alikes (おばさん, おばあさん).

## Grammar

Added on 26 October 2026 at the owner's request: grammar to practice or avoid, for each language.

- **Points** (listed in `server/reader/src/franki_reader/grammar_points.json`, the catalog the app
  shares, docs/grammar.md; each one's finder in `grammar.py`). Spanish: preterite, imperfect, present perfect,
  pluperfect, future, conditional, progressive, present subjunctive, imperfect subjunctive (the
  present is always allowed). Thai: the 47 points its course teaches, from ครับ and เป็น to passive
  ถูก and ตอนที่, in the course's order (5 December 2026, with the Thai course; their
  finders are in `grammar_thai.py`). The seven in nearly every line (polite endings, เป็น, มี,
  ของ, กับ, อยาก, ไม่) start as Know it, like case and aspect below. Since 12 November 2026, at the owner's request, the other languages
  have theirs (`grammar_europe.py`): German perfect, simple past, pluperfect, future, subjunctive
  II, passive, modal verbs, and verb-last after weil, dass, obwohl; French passé composé,
  imperfect, future, near future (aller + infinitive), conditional and subjunctive; Russian past,
  future with буду, conditional (бы), imperative, verbal adverbs and comparatives; Greek θα, να,
  past, perfect and pluperfect; Polish past, future with będę, conditional (by), questions with
  czy, and want, must or can + infinitive; Norwegian past, present perfect, past perfect, future
  (skal, kommer til å) and passive. Each was picked to be found from the words alone, without a
  parser, like Spanish's. Since 28 November 2026, at the owner's request, case and aspect are
  points too: Russian's and Polish's cases and aspect from a morphological analyzer, German's and
  Greek's cases from their articles (docs/grammar.md, "Case and aspect"), so Sentences names them. Each is **practice** (used at least twice in each text), **avoid**
  (left out, for grammar not learned yet), **normal** (known: allowed, and the least seen worked
  in, Exposure below) or **not set** (never marked: allowed at most twice a text). On the Grammar
  screen these read "Practice", "Don't know it" and "Know it", and a point not set has none of
  them selected (12 November 2026, the owner's wording and decision). Not set is stored as no
  choice at all; before that day normal was too, so a point set to Know it then reads as not set
  until it's marked again. At most 2 are practiced at once, so texts
  stay natural; avoiding has no limit. The choices are stored together for every language and
  apply from the next text written (`GET /api/grammar`, `PUT /api/grammar/{id}`). Forms practice in
  the app reads every language's (`GET /api/grammar/choices`; docs/grammar.md, step 2). Each point has a
  page (`GET /api/grammar/{id}`; docs/grammar.md, step 4), opened from its name here. Points set to
  Practice or Know it are drilled from the Practice tab, with questions from texts read and ones
  Claude writes ahead (`POST /api/drills`, `drills.py`; docs/grammar.md, step 5). A gap question's
  English shows only once it's answered (or on Show translation), so the sentence alone must make
  the answer the only right one: the prompt asks for a word in it that rules the wrong choices out,
  and for no wrong choice that makes a grammatical sentence with another meaning (28 November 2026,
  the owner: Thai's เคย drills had จะ and กำลัง as wrong choices that were right Thai). Only the
  prompt carries it; questions already written stay.
- **The Grammar dial** (owner's request, 13 November 2026). The end view's "For the next ones"
  card has a Grammar row beside Length: Simpler, Same or Harder, stepped from where it was when the
  view opened. It sets how many times a text may use points not set (`Difficulty.unset_uses`, per
  language, 1 to 4, 2 by default, `PUT /api/grammar/stretch`), which the generator reads in place of
  `UNSET_USES`; a rating never moves it. Harder also suggests the easiest point (the catalog's
  `level`) that isn't practiced or known, with a Practice it button that sets it to Practice, so
  the owner approves that change (Rotation, below, is the one made without asking) and nothing is
  scheduled or graded. Not a second rating: it sits
  with Length because grammar has no dial a rating could move, and a "too hard" caused by grammar
  still moves only the words. Texts already on the shelf keep the allowance they were written with.
- **The New words dial** (owner's request, 28 November 2026: texts felt light on new content). The
  end view's "For the next ones" card has a New words row between Length and Grammar: Fewer, Same
  or More, stepped from where it was when the view opened. It moves the language's text difficulty
  (`PUT /api/difficulty`, the same setting as Settings, Reading and listening) one level, Easier 3 new words in
  100, Standard 5, Harder 7, held at the ends. Nothing new on the server, and a rating still moves
  nothing; the check after reading can still step the level by itself.
- **The card says what is saved** (owner's report, 22 December 2026: it wasn't clear when or if the
  choices were saved). Each of the three rows saves on the tap, shows "Saving…" and then "Saved", and
  goes back to the last saved choice if the server refuses (`src/reader/steer.ts`). No Save button.
- **Generate, then verify, as for coverage.** The request names the points to practice and avoid,
  and the server finds them in the draft. A practiced point used fewer than twice, or an avoided one
  used at all, sends the draft back with the words named ("Don't use the Preterite; this draft has:
  hablé, dijo"). Among attempts that all miss, the closest kept is the one with the fewest grammar
  misses (uses short of a practiced point, plus uses of an avoided one, plus uses of points not
  set past 2 in all), then the highest coverage; it's served if it's at 90% or more, like any
  closest attempt, so a slip is possible but rare.
- **Not set is capped, not kept out** (owner's decision, 12 November 2026). Defaulting every point
  to "Don't know it" would keep the basics (Thai's จะ and ไหม, every past tense) out of every text
  until each was marked, and the owner didn't want the generator straining to avoid everything; nor
  a lot of unknown grammar slipping in unexplained. So the request lists the points not set as
  grammar the learner may not know, to use at most 2 times in the whole text (`UNSET_USES`,
  `grammar.py`), and a draft over that goes back like any grammar miss.
  **A draft keeps to the cap by rewriting lines, never by dropping a word a line needs** (18
  December 2026, the owner, after the texts audit found four Thai promises and predictions written
  without จะ, which was not set). The request and the message sending a draft back both say so,
  as does the one for an avoided point. Only the wording changed: the count is the same.
- **Exposure** (owner's request, 12 November 2026; `exposure.py`). How often each point came up is
  counted with its finder in every text read to the end, written before this or not, and whether
  or not the point was asked for: texts, uses, and when it was last read. Counts are a floor, as
  the finders leave forms out on purpose. The 2 known points longest since they were last read or
  last asked for (`REVIEW_POINTS`; never-met ones first) are named in each request as grammar to
  work in where it fits, with no minimum and no check, and the text records them
  (`texts.grammar`'s `review`). Counting the asking as well as the reading rotates the list when
  the model passes a point over and when the shelf writes several texts ahead. The Grammar screen
  shows each point's counts and the same 2 points ("Seen least of what you know", each with a
  Practice button), from the same `review_points`, so it names what the next texts are asked for.
  Seen is never learned: nothing here schedules or grades a card.
- **Rotation** (25 November 2026, the owner, after an audit found เคย and กำลัง required in every Thai
  text for weeks and lines bent to fit them; picked from a design page and a mock). A practiced point
  that has been learned moves to Know it by itself, and the language's easiest point not practiced or
  known (`grammar.next_to_learn`, what the dial suggests, Don't know it included) takes its place.
  Learned (`rotation.py`) is `TEXTS` (8) texts read to the end that were written to practice it,
  over `DAYS` (4) study days, with `DRILL_PASS` (80%) of its latest `DRILL_WINDOW` (10) practice
  answers right; with fewer than `DRILL_MIN` (5) answers it takes `TEXTS_UNDRILLED` (12) texts.
  And no journal entry in the last `JOURNAL_DAYS` (7) days, since it started being practiced, may
  have had a mistake on it in its first check (27 November 2026, the owner; `journal_store.slips`,
  Journal below): a point still wrong in one's own writing isn't learned. Only texts written since the point last started being practiced count (`store.practice_since`,
  stamped by every change that sets Practice), so a point taken back starts over. The practice
  answers live on the phone, so the app sends them (`POST /api/grammar/answers`, from a "sent
  through" mark, after a drill round and when the shelf opens; the server keeps each once). The
  engine swaps before a text is written (`Engine.rotate_grammar`, in `_request`), so the text
  already practices the new point, and keeps each swap (`grammar_rotations`). The shelf shows it
  as a card (`ReadGrammarRotation.tsx`): what is practiced now and why the last point moved on,
  with the new point's page and Undo. Close keeps the swap. Undo puts both back, and is refused
  with the reason once either was changed by hand. When no point is left, the learned one still
  moves on and the card says the list is used up. The owner's own choices are otherwise untouched,
  and nothing here schedules or grades a card.
- **A course language follows its grammar cards** (5 December 2026, the owner: "I don't want to
  have to explicitly set grammar points anymore"). For a language with a course in the app
  (`languages.COURSE_LANGUAGES`, which a test in `tests/tools/courses.test.ts` keeps the
  same as the app's `COURSES`), each read of the deck also reads its grammar cards, the skill cards
  tagged `skill::drill::grammar-<point>` (`collection.read_grammar_cards`), and keeps how far each
  has come (`store.save_card_grammar`). A settled card (a review a week or more out, the app's
  `isSettled`) makes its point Know it, a card being learned makes it Practice (the earliest in the
  course first, within the limit of 2 beside any practiced by hand; the rest stay not set), and a
  card not started yet says nothing (`store.from_cards`). A choice made for a point lapses once its
  card has been started, and from then on only the card decides (25 December 2026, the owner; it
  held until the card next moved on, so one tap of "I know it" in the reader left a point three
  reviews old reading Know it). Once the deck has
  any of the language's grammar cards, rotation and the dial's suggestion leave it to them
  (`store.follows_cards`), and the Grammar screen says so (`follows_cards` in `GET /api/grammar`).
  Nothing here grades or writes a card: it only reads them. A know-through-unit dial was mocked
  first and dropped for this, since it still had to be moved by hand.
  **FSRS decides settled, and the screen stops offering Practice and Know it for a point with a
  card** (8 December 2026, the owner: "it should all feed off the grammar point FSRS"). A card is
  settled while its FSRS stability is `SETTLED_DAYS` (7) or more and its recall chance now is
  `KNOWN_RETRIEVABILITY` (0.8) or more (Anki's own `prop:r`, `collection._forgotten`), so a point
  whose card has faded or gone long overdue is practiced again; a card FSRS never scored settles by
  its interval as before. `GET /api/grammar` and a point's page say `has_card`, and for such a point
  the Grammar screen only shows its tag ("Know it" or "Practicing", with "Set by your grammar card" where
  the card did it, `setByCard`), with nothing to pick and nothing shown for a card not started (8 December
  2026, the owner: the status "should just be inferred from the grammar point FSRS status"; the Follow my
  card / Don't know it choice was dropped; `GrammarCardState.tsx`). A "Don't know it" set before the point
  had a card stays until the card is started.
  **Nothing offers to set a point with a card** (25 December 2026, the owner, from a mock). The server
  refuses it (409 from `PUT /api/grammar/{id}`, for an app from before this), and a text's grammar, a
  line's (Explain), `GET /api/grammar` and the journal's mistakes say how far the card has come (`card`,
  or `has_card`), so the reader's note, Explain's chips and the journal leave their buttons out. A point's
  page says only where it is in the course ("Unit 5: At home", then "You're learning it now."): how texts use
  it is the Grammar screen's to say. A tag beside a point whose card is being learned says Practicing or
  Learning, never Know it (`grammarTagWord`), though everyday grammar is let into texts from the start; the
  grammar book's contents leaves it out. A card the learner stopped (`skill::stopped`) counts as none, so
  its point can be set by hand. The Practicing card's Know it, Seen least's Practice
  and the page's "Set it to Know it?" are for points without a card only. The "I know through N_"
  level still sets points by hand.
- **Lesson** (25 November 2026, the owner, picked from a mock: one page over three steps). What
  meets a point when it starts being practiced, opened from the rotation card's Open lesson and a
  point's page (`ReadGrammarLesson.tsx`, `/read-grammar-lesson`): the catalog's explanation, then
  example lines written from the known words, each with its English behind a tap and a play button
  (an Azure recording from the clip cache, `clips.speak_clip`, recorded again once the cache drops
  it; the phone's voice when there's none), then "Practice 5 questions", a short round of the
  point's drills. Claude writes the examples once a point (`grammar_lessons.py`, asked for on first
  open, kept in `grammar_lessons`; `POST` writes fresh ones), and code keeps an example only if it
  passes Your topics' checks, the point's own finder finds the point in it, and in Thai it fits the
  woman's voice that reads it (`gender.thai_fits`). The cost is kept as "grammar_lessons". Nothing
  here grades a card.
- **Points Claude writes** (25 November 2026, the owner, from the rotation design: Claude writes the
  next point when the list runs out). When a language has at most `LEFT` (1) point neither practiced
  nor known, the engine asks Claude for the next one in the background (`Engine._maybe_write_point`,
  from `rotate_grammar`), at most `PER_DAY` (1) a study day. Claude proposes the point and describes
  its finder as data (`grammar.FinderSpec`: marker words or phrases, longer words that merely start
  with one, and neighbors that rule a match out, the shape every Thai finder already has), with
  example lines and look-alike lines (`written_points.py`). Code keeps the point only when at least
  3 examples pass Your topics' checks and its finder finds every one, it finds nothing in a
  look-alike, and no point the language has already finds most of the examples. A kept point is
  stored in `written_points` (id `<language>.c<n>`, level after the hardest), registered beside the
  catalog whenever the store opens (`grammar.register`), and from then on chosen, found, drilled,
  rotated and taught like the catalog's. A swap that found no point left keeps its slot open, and the
  next text starts the new point in it, showing the card again (`Engine._fill_open_slot`). The app
  reads them from `GET /api/grammar/written` and keeps a copy (`useWrittenPoints`,
  `setWrittenPoints`), and a written point's page and lesson say "Written by Claude", as Your topics
  do, since code can't check its explanation. Japanese is never written for: its finders need
  Sudachi. The cost is kept as "written_points".
- **Finding points.** Thai points are words, matched on the coverage segmentation; the segmenter
  sometimes joins one onto the next word (กำลังกิน), so a word starting with the point counts, with
  listed look-alikes left out (ต้องการ, "want", isn't ต้อง, "must"). Spanish points are verb forms,
  found from their endings, with simplemma confirming the word is a form of a verb, plus lists of
  irregular forms (the other spaced languages the same way, with auxiliaries and particles matched
  as words). That's close but not perfect, on purpose: a form shared by two tenses counts as
  neither (hablamos is "we speak" and "we spoke"), words that are also nouns are left out (vino is
  "wine", fuera is also "outside"), and a rare irregular form can be missed. A full parser (spaCy)
  would be more exact but adds about 100 MB to a process already near 334 MB. Russian and Polish
  case and aspect use single-language analyzers instead (pymorphy3, Morfeusz), each loaded on its
  language's first line, and claim a word only when every reading agrees (`grammar_morph.py`).
- **What the other languages' finders can't tell apart**, so they leave it out: French regular
  subjunctives look like the present (qu'il parle), so only irregular ones count (soit, fasse);
  Russian говорите after вы is "you speak", not a command; a Norwegian -et past (snakket) counts
  only straight after a subject, since eplet is a noun with its article; and a lowercased German
  word simplemma knows as a noun (Garten) isn't taken for a past form. German marks the
  participle, not its auxiliary, since it's at the end of the clause, and for the future marks
  werden, as "morgen" also ends like an infinitive. Each finder is checked on present-tense texts
  that must find nothing (`tests/test_grammar_europe.py`), since a false find under "avoid" sends
  a good draft back.
- **In the reader**, a text's practiced points show as chips under its practice words, and their
  words are underlined solid; a word using an avoided point that slipped in is underlined dashed;
  a known point worked in, or a point not set that turned up, gets a thin gray line (the owner
  chose it over a dotted one, which already means a word). Tapping any of them explains the
  grammar, and a point not set offers "I know it" and "I don't know it" to mark it there, unless it
  has a grammar card: then it says "Grammar you're learning" (or "Grammar you haven't learned yet",
  its card not started) and offers nothing (`grammarNoteLine`). Which
  points are not set is read from the choices as they are when the text is opened, so one marked
  since isn't still explained as unmarked.
- Each text records the grammar it was asked for (`texts.grammar`), so the log shows what each
  text practiced.

## Generation and coverage

- **The server re-segments every line.** The model's `|` breaks are not trusted for coverage: the
  server removes them, splits the line again with the lexicon-first segmenter, and computes coverage
  from that. The model's breaks are only a cross-check, and the asterisks still mark stretch words.
  The reader's tap targets come from the server's split.
- **A Thai space is a clause break** (12 November 2026). Written Thai has no commas or periods; a
  space ends a clause or sentence. The model puts a space instead of `|` there
  (`สวัสดี|ครับ ไป|ไหน`), the server keeps it (one beside a `|` is dropped as noise), the reader
  shows it as a gap, and the voice pauses there (Audio). Before this every Thai space was dropped,
  so a two-sentence line was spoken as one run with no pause; texts written then still are.
- **A target range, not only a floor** (owner's decision, 12 November 2026; the range moved up on 15
  November 2026, below). The 95% floor with a 98% aim gave texts that were nearly all known words,
  so every dialogue was too easy, and the target was lowered to a range starting at 92%. A text has
  a ceiling, `CEILING_GAP` (4 points) above the target, and a draft over it goes back for revision
  with a message asking for more natural words outside the list, each glossed. A text still over the
  ceiling after 3 attempts is served anyway (too easy is never a reason to drop one), choosing the
  attempt closest to the range. The request names the range, and the prompt tells the model to write
  natural target-language speech rather than word-for-word English idioms.
- **The target is 93%, 95% or 97%, and texts hold at most 98%** (15 November 2026, the owner's
  decision: not to go against the research, which finds 95% the least adequate for reading and, since
  speech can't be reread, for listening; below it comprehension varied widely). **Standard is 95%,
  Easier is 97%, Harder is 93%** (`STANDARD_FLOOR`, `EASIER_FLOOR` and `HARDER_FLOOR`,
  `difficulty.py`), chosen per language in Settings (Text difficulty) or stepped easier by a poor
  check after reading and harder by a high one. **Harder is below the research's least** and the setting says so: the
  evidence is that coverage helps gradually, not as a cliff, and the reader has a gloss on every
  word, but at about 7 new words in 100 expect more lookups. It is only ever a deliberate choice: a
  floor saved by an older server never reads as Harder, and the spread-out rule (`crowding.py`)
  allows three new words in ten at that level, since two in ten is ordinary there. A text may hold at most 98% known
  words (`MAX_CEILING`; the ceiling is 4 points above the target but never higher): above that it has
  about one new word in 50, too few to learn from, and the research calls 98% the comfortable end of
  adequate coverage. **The end-of-text rating is gone** (the owner's decision, the same day, after
  working through it): a rating is a feeling, which tracks fluency more than learning, the range is
  two points wide, and a prompt after every text for that was a poor use of a tap; the check after
  reading, which measures understanding, and effective coverage (`recognition.py`), which measures
  lookups of known words, are the better signals. **The number of practice words isn't a difficulty
  setting**: they are words already studied, so they count as known and more of them repeat a few
  words more without making a text harder, while the words outside the deck are what makes it harder
  (from 95% to 97% about 5 new words in 100 become about 3). Nothing moves the practice word count:
  a dialogue takes up to 3 and a story 4 (`generator.PRACTICE_WORDS`; the owner's choice, 22 December
  2026, 2 for both before).
  **The cost the owner already found:** at 95% to 98% a text can hold very few words the learner
  hasn't studied, which is why it was lowered on 12 November. The practice words, the grammar
  points and the guess-first prompt are what keep a text from teaching nothing; 95% is as many new
  words as this allows, so a text that is still too easy is a reason for the challenge mode in
  issue #298, not a rating. The reader's "fewer than usual"
  note (`underFloor`) now shows for any text under 95%, which after 3 attempts is the closest one
  that is still at 85% or more (`MINIMUM`, unchanged: raising it to 90% would drop more texts for
  cost, and is the owner's call).
- **New words spread out, with a clue** (15 November 2026, the owner's idea from a screenshot of a
  line with four new words in a row). Coverage counts a whole text, so a draft can hold the right
  share of new words and still pack several into one sentence, where nothing around them is known
  well enough to infer a meaning from, and the guess-first prompt is wasted. Two parts, both in the
  system prompts (Thai's and the shared template): spread the words that aren't known out (at most
  two in any ten words, never two in a row), and put each stretch word and each new word where the
  line shows what it means from words the learner knows (a fire before its sparks), with a short
  clue and no explanation, and a stretch word's second use in a different situation. The first is
  also checked in code (`crowding.py`): more than `CROWD_MAX` (2) words that aren't known, in any
  `CROWD_WINDOW` (10) counted words in a row, send the draft back with those words named. It is
  **soft, like the grammar rules**: if no attempt is clean, the closest by coverage is kept (a less
  crowded one on a tie), so a text is never dropped for it alone, and it costs more revision rounds
  when the model clusters. The clue can't be checked in code: it rests on the prompt, and a second
  model call to judge it was left out for cost. Watch the effect through the guess-first lookups.
- **Revise rather than regenerate.** A text under the 95% floor goes back to the model with the
  unknown words named ("replace ทอน, กลิ่น"). At most 3 attempts in total.
- **The closest attempt is kept** (owner's decision, 26 October 2026, so texts don't fail for
  being a little short). If none of the 3 attempts reaches the floor, the one with the highest
  coverage is served, as long as it's at least 85% (`MINIMUM` in `coverage.py`, 90% until 12 November 2026); under 85% the text
  is dropped as before. 90% is where the brief's evidence says listening comprehension already
  varied widely between people. All 3 attempts are still made first, and the prompt asks the model
  to check every word against the list before answering, so most texts meet the floor. The reader
  notes a text under 95% ("fewer than usual") and offers to highlight the words outside the deck,
  each of which has a gloss. Since the texts table records each text's coverage and floor, how
  often this happens can be read from it, and the exit check's median coverage still counts these
  texts as they are.
- **Model:** `claude-sonnet-5-6` at `high` effort (raised from `medium` on 26 October 2026, so more
  texts meet the floor on the first try, at the cost of more output tokens per text), with server-side refusal fallbacks
  (`fallbacks: "default"`). The owner chose Sonnet to start, at half Opus's price; revisit once real
  texts show whether its Thai holds up within the vocabulary. The reply is JSON held to a schema (`output_config.format`): a title,
  roles (who A and B are, like Waiter and Customer, shown above the lines in the reader), lines (speaker, `|`-split text, English), and glosses for words off the list. Revisions are
  appended to the same conversation, never edited, so the model's earlier thinking stays valid.
  Thinking counts against `max_tokens` (32,000), so a response cut off there is asked again once at `medium` effort with 48,000 (both calls are counted in the cost), and a story episode, which also returns a recap, plan and choices, starts at `medium` (16 November 2026, after episodes kept failing with "The response was cut off").
  `server/reader/src/franki_reader/generator.py`.
- **A refusal and an answer cut off are told apart** (4 December 2026): every call to Claude reads
  its answer through `answer_text` (`claude_errors.py`), which raises `Refused` or `CutOff`, and a
  cut-off tells the learner "Claude's answer ran too long and was cut off. Try again." instead of
  "Claude didn't answer". `tests/test_no_bare_stop_reason.py` fails on a stop reason compared
  anywhere else under `server/`.
- **Cheaper model for short, checked calls** (15 November 2026): glosses for common words, word forms,
  IPA, the vocabulary check and audio lesson content
  use `claude-haiku-5-5` (`CHEAP_MODEL`, about a twentieth of Sonnet's price). Haiku has no server-side
  refusal fallback, so those calls send none and treat `stop_reason: "refusal"` as a failed call, as
  they already did. Texts, drills, sentences, topics, the note queue, the writing check and Situations
  stay on Sonnet, where a wrong answer is taught back to the learner. Find word, Look up a word,
  Fix a flagged card, memory hints, Explain and comprehension questions moved to Sonnet on
  22 November 2026: Haiku missed words a learner asked for (it listed "tired" and "boring" but
  not น่าเหนื่อย for "tiring"), and a miss in those is read by the learner as a Thai fact. Watch the spot checks in
  `/api/costs` and Russian word forms first.
- **Written by** (15 November 2026, a trial): the write sheet (the shelf's +) has a Sonnet or Haiku switch,
  sent as `model` on `POST /api/shelf/write` (Sonnet when left out, 422 for any other model) and used
  by Surprise me too. It's per text, so the same topic can be asked of both and compared. The model
  that answered is kept with the text (`texts.model`), shown after the shelf row's length ("Dialogue ·
  3 min · Haiku"), and priced in `/api/costs`. Haiku sends no refusal fallback, so a refusal
  fails that attempt as it does when a fallback also declines. Practice texts, story episodes and
  topic-queue texts stay on Sonnet. Remove the switch once one model is chosen.
- **A listed stretch word missing from the text** sends it back too, even at full coverage (15 November 2026: a word used once is enough; it was 2).
- **Prompt caching.** The lexicon is the same on every call that day, so it sits in a cached prefix.
- **Glosses come with the text.** The model returns an English gloss for every word not in the
  lexicon in the same response, so a tap never needs its own API call. Lexicon words use the
  deck's `Meaning`.
- **Common words are glossed after the text is written** (13 November 2026). A common word counts as
  known without being in the deck, so the model isn't asked to gloss it, and a tap showed "No
  meaning available" (most of a Norwegian text, whose deck is small). `meanings.py` finds the words in
  a new text with no gloss (the text's, the deck's, or one kept earlier) and has Claude gloss them
  in one batched call, each with the English of a line it's in. The answers are kept per language and
  lower-case word in `word_meanings` and never asked for twice (a word it gave nothing usable for is
  kept empty, not retried). `Engine.top_up` runs the same pass over the 30 newest waiting or read
  texts, up to 150 words a call, so texts written before this are filled in. A failed call waits
  `FAILURE_COOLDOWN` and never keeps a text from being served. The cost is `meanings` in `/api/costs`.
  The deck's meaning wins over a kept one.
- **A word is glossed in each line it's in** (24 December 2026, from the texts audit). One meaning per word was
  wrong wherever a small word changed sense inside a text (German ihr "you", then "her"; French le "the",
  then "him"; Polish to "this", then "it's"). `meanings.missing` lists a word again for every further line,
  after every word's first, so a pass that reaches 150 words loses a second sense and never a word's only
  meaning. A line whose answer differs keeps its own in `texts.line_meanings`, which the reader puts before
  the text's. Only words nothing else glosses: the writer's glosses and the deck's still hold for the whole text.
- **Kanji in the word popup** (18 November 2026). A Japanese word's popup lists each kanji in it once,
  with its English meanings and kun and on readings (`kanji.py`, `data/kanji.json`, from KANJIDIC2,
  CC BY-SA 4.0, so the list carries the credit line). It's a lookup in a file shipped with the server:
  nothing is generated, asked of a model or fetched, and `kanji` is on every word the server sends
  (null for a word with none). A kanji KANJIDIC2 doesn't list (々) is skipped. The marked words list
  shows the same block (`ReadKanji`). With a WaniKani token entered, each kanji also carries the level
  that teaches it, read from WaniKani once a study day and kept on the phone (`useKanjiLevels`,
  `src/wanikani/kanjiLevels.ts`); without one there is no tag.
- **Word forms** (13 November 2026). The popup's "Dictionary form" line says what a word is a form
  of, not which form. After a text is written (`Engine.fill_forms`, `forms.py`), one Claude call a
  text is given each word that is a form of another (the ones with a dictionary form shown) with the
  line it's in and its English, and picks the form it has there from the language's own list
  (`data/forms/<code>.json`, `form_primers.py`), or `none`. It's per text, not per word like
  meanings, because one spelling can be different forms in different lines (чем is the instrumental
  of что, and also "than"). Code checks only that the answer is on the list for a word that was
  asked about; a wrong note is worse than none, so the prompt says to answer `none` when unsure. A
  word that occurs more than once is asked about at its first appearance. The answers are kept on
  the text (`texts.forms`; NULL until asked, `{}` once asked and nothing fit), so a tap never makes a
  call and a text is asked once. A failed call waits `FAILURE_COOLDOWN` and never keeps a text from
  being served; its cost is `forms` in `/api/costs`. `Engine.top_up` fills the newest 3 texts a pass
  that have none (`BACKFILL_FORMS`), so texts written before this get them. Thai has no list: it has
  no inflection. Each form's primer (what it means, a table of endings, examples) is fixed text
  written once per language, in the repo and reviewed, served by `GET /api/forms?language=`: nothing
  is generated when the chip is tapped. In the app the chip sits after the meaning, and opens a page
  sheet (`ReadFormSheet`) that ends with what the form is in the tapped word. Not done: the marked
  words list (a mark isn't tied to a text) shows no form.
  **Card sentences too** (24 December 2026): `/api/glosses` picks the forms of each sentence it's
  asked about, after it answers (`Engine.fill_sentence_forms`, `forms.sentence_batches`), and keeps
  them by sentence (`sentence_forms`), so each sentence is paid for once. The chip shows from the
  next study session, as a sentence's own meanings do. A lone word has no line to judge it by and is
  never asked about.
  **The word a form goes with** (15 November 2026): the same call also gives the one word in the
  line the form goes with and the English of the word with it: the preposition that puts a noun in its
  case ("в", "in hoods"), a verb that takes the case (помогает, dative), the auxiliary of a compound
  tense ("a", "has eaten") or the word a subjunctive follows (que, να). Code keeps them only when the
  word is one of the language's own for that kind of form (`helpers.py`, `data/helpers/<code>.json`):
  prepositions for any case, before the word; a verb with the one case it takes (found by its
  dictionary form); and for a form id the auxiliaries and triggers that go with it, anywhere in the
  line, since a verb-final clause puts the auxiliary last. Anything else is kept as the form alone, so
  a wrong claim shows nothing rather than something wrong. The popup shows it as a line under the
  meaning ("в + prepositional: in hoods", `helperNote`), and the meaning itself leaves the helper out
  (the gloss prompts say so), since it is a word of its own with its own tap. The gloss prompts
  also say to gloss a word in the sense and form it has in its line, not its most common one (18
  December 2026, the texts audit: a Russian text glossed чужим "stranger's" where it was the noun,
  and дома "at home" where it was the genitive of дом). Each word's kept form is
  `{id, helper, phrase}`; forms kept before this hold only the id, and a text in a language that has
  helper words is asked again by the backfill, once (`forms.is_current`).
  **Contractions** need no model: a word that is a preposition and an article in one (στο, al, zum,
  au) says what it is made of ("σε + το") from a table in the same files, shown in the same place.
  Only contractions that are never anything else are listed (French des and du are also plain
  articles, German am is also the superlative's marker). Not done: Japanese verb chains, and reflexive
  or passive "se", "-ся", "się".
- **Form quiz** (16 November 2026, the owner's idea: a practice word shown in its dictionary form that
  you tap to put in the right form). A few words of a text are hidden behind a slot in the line, and a
  tap opens a sheet to type the form that fits. Nothing new is generated: `form_quiz.py` picks the words
  in code from what `render` already has, a known word (never a practice word, a name or one outside the
  deck and common words) with a dictionary form and a form named by the forms pass, so the sheet can say
  why. First appearance only, since that is the line the form was picked for; never the first word of a
  line, whose capital says nothing; one to a line, spread down the text, different forms where it has
  them, and the same words every time (`text_id` only moves where the spread starts). One slot for every
  four lines, at most three, so a short text still reads as a text. The server flags them `quiz` on the
  word (`Word.quiz`); the app decides whether to show them. **The word is hidden, not shown as its
  dictionary form**: shown in a dictionary form it read as part of the story and the wrong grammar went
  unnoticed. The slot is a solid accent pill with a question mark, as wide as the word so the line wraps
  where it would have, and says nothing of the word to VoiceOver. It shows the real word while its line
  plays (the voice is saying it, and listening first is a fair way to answer), and goes back to the pill
  when the line stops, until it's answered or skipped. The sheet (`ReaderFormQuiz`) shows the line with a
  blank, the dictionary form and its meaning, and a field. Typing is compared with the form in the text
  (`typedCompare`, case and spacing ignored, accents counted: Polish ę is not e), and a wrong answer says
  what the text has and the form's name with the helper word (`formParts`). After a miss, **Explain why** asks Claude on the server why the line has that form (`POST /api/texts/{id}/lines/{n}/form`, `explain.py` `FORM_SYSTEM`: not paragraphs, which weren't read, but four short parts the sheet draws (`ReaderFormQuiz.tsx`, `FormWhy`): the line with the deciding word marked (`deciding`, kept only if it is in the line, `markDecider`), one `rule` sentence, up to two `changes` shown as before and after chips, and a `tip`), only on the tap and kept per word in `form_explanations` (an answer kept as paragraphs is asked again); it counts with the other explanations in `/api/costs`. **Practice only:** nothing
  grades a card, rates, schedules or is saved; the answers last as long as the text is open
  (`useFormQuiz`), and `tests/reader/noGrading.test.ts` scans the hook. It's on by default, with a switch
  in the reading options menu (when the text has slots) and in Settings, Reading and listening, Word forms
  (`formQuiz` in `prefs.ts`). Thai has no inflection, so it never has a slot. Not done: a fading tally of
  missed forms to lean later texts toward them (the Practice tools' `marks.ts` shape), multiple choice,
  and slots in a text's recap or choices.
- **A text's meanings are its own** (13 November 2026, changing "Common words are glossed after the text is written" above). A word was glossed
  once, from the first line it turned up in, and that meaning was kept for the language and shown in
  every later text, so Spanish vino ("came" or "wine"), cara ("face" or "expensive") and sobre
  ("envelope" or "about") showed their first sense everywhere, and the check after reading marked the
  learner wrong for knowing the word. Now the meanings asked for a text are kept with that text
  (`texts.meanings`, by lower-case word, a column added at startup) and shown there, after the
  model's own gloss and before the deck's. Every new text asks for each of its words that has no gloss
  from the text or the deck, whatever was kept for the language, so a text pays for its own common
  words: one call per text when it's written (up to 150 words), never one per word. Answers are
  numbered, so one call can ask for a word in two texts and keep each one's sense. `word_meanings`
  still keeps the first meaning each word got, only as the fallback for a text with none of its own
  (a failed call) and for cards' example sentences, which have no text and still ask once per word.
  The check's word questions take their answers from the text's words as the server glosses them,
  so they use the text's own meaning. The top-up pass now also asks, once, for the words of the 30
  newest texts that only had the language's meaning, so texts waiting to be read get their own sense
  too.
- **A tap on a word with no meaning asks for one** (20 November 2026, by the owner's decision, which
  overrides "a tap never makes a call" for meanings). A card's example sentence is glossed once, and a
  word nothing glossed stayed "No meaning available" (the background pass keeps a word it got nothing
  for as empty, and the app keeps the first answer). Now the popover on a card's sentence, a lesson's phrases, a text, and the shelf's and a story's
  "Last time" line calls `/api/word-meaning` for a word with no meaning (`needsMeaning`), passing the
  line's English: `Engine.define_word` returns the kept one when there is one, else asks Claude for
  that one word, ignoring the failure cooldown and replacing an empty kept row (`save_meaning_batch`
  upgrades an empty meaning, never a real one). The answer is kept, so the next tap is free. Grammar
  explanations pass no lookup (they have no English line), so their taps never make a call.
- **Stretch words** are 1-4 words (15 November 2026: was 1-3, `MAX_STRETCH`), each asked for once or twice (twice for a word with several forms or senses or a longer phrase, once for a simple one), young words first (most fragile, below), then ones reviewed today. No random assignment.
- **Stretch order: fragile young words first** (15 November 2026, the owner's decision from a review of
  the learning science). The order is words returning from an earlier day (`RETURN_DAYS`), then young
  words not waiting, lowest FSRS stability first (the note's most fragile studied card, read from
  Anki's memory state into `Entry.stability`, `lexicon.stability` in the snapshot), then words
  reviewed today. A word just reviewed is at its strongest, so another encounter adds the least; a
  young word's memory is weakest and gains most. Retrievability can't rank them: FSRS schedules a
  review for when it falls to the desired retention, so every word that isn't due sits just above
  it, and the lowest is simply the soonest due. **A young word due within `PRIMING_DAYS` (2) study
  days is left out** (`stretch.due_soon`): read that close to its review, the exposure primes it,
  principle 9's corruption softened by the days between. A word reviewed today is exempt, since its
  next review is a full interval away. Sentences' practice words (`sentences.candidates`) use the
  same pick. This relaxes the 13 November rule only for young words due in 3 or more days; a word
  that is due or past due is still never picked or used.
- **Several texts in one study day don't repeat their practice words** (15 November 2026, the
  owner's decision). A word that was a stretch word in a text already read today goes after every
  other candidate (`pick_stretch`'s `today`, from `store.practiced_since`), returning words
  included, so it still fills a pick when too few other words qualify but is never the only kind
  while a fresh word is left. A pick made only of today's words drops one of them (a single
  practice word is kept), so the next text isn't the same words again.
- **Never a word due today that isn't reviewed yet** (13 November 2026, the owner's decision, from
  brief principles 4 and 9). Reading a due word in context with its gloss, before its Anki review
  that day, turns the review into short-term recall: it's rated Good and FSRS lengthens an interval
  the learner didn't earn, the corruption principle 9 prevents, by priming rather than grading. So
  no stretch pick (the shelf's texts, a story episode, a typed topic, either practice-word setting)
  takes a word with a card due today and not answered today on any device; a word answered today is
  fine and goes first, then young words not due (`stretch.py`, from the snapshot's `due`, `reviewed`
  and `due_in`, Lexicon). A mature word counts only once reviewed today. "Read a text with these
  words" from Review is unchanged: its words were just reviewed. A text already written waits on the
  shelf as it is; its practice words aren't checked again when it's opened.
- **Nor anywhere else in a new text** (13 November 2026, the owner's decision, following the item
  above). While a text is written, a word with a card due today and not answered today counts as not
  known (`Engine.writing_lexicon`, by the same `due`, `reviewed` and `due_in` as `stretch.py`, and
  `snapshot_days` for a snapshot from an earlier day): it's left out of the word list the model is
  given, and the checker counts it as unknown in any form, even where it's also one of the common
  words (spaced.py, japanese.py) or splits into known Thai words (`withheld` in `lexicon_from`). A
  draft that uses it anyway goes back with it named like any other unknown word, and the text's
  stored coverage is the one measured that way. The text's own practice words are never withheld:
  the ones picked are never waiting, and those of "Read a text with these words" were just reviewed
  in Franki, whatever a snapshot read before Franki synced says. Only writing changes: reading a
  text, its glosses and its known or unknown marks, the vocabulary check and everything else that
  reads the lexicon use the snapshot as before, so a text written earlier isn't re-marked. Texts
  already written stay as they are, and cards' example sentences aren't affected.
  - *Prompt cache.* The list is the cached prefix. The withheld words come from the snapshot and
    the study day, so the prefix is the same for every text written from one snapshot on one day: a
    write's revisions and a top-up's texts share it, as before. It changes when the snapshot is read
    again after reviews (which already changed it whenever a tier did) and at the rollover, and a
    "Read a text with these words" text, whose words aren't withheld, has its own. Fixing the
    withheld words for the whole study day was considered and not done: the cache lasts 5 minutes,
    so it would only keep words out after they'd been reviewed.
  - *A heavy review day.* With 150 words due, those are out of the list until reviewed (and until
    a later snapshot shows it). Most are young or recently missed words; the words most texts lean on
    are mature with long intervals, and in every language but Thai the common words carry most of the
    coverage, so the target is normally still reached. A draft that leans on withheld words is revised
    up to 3 times as usual; if none reaches the target, the closest attempt at 85% or more is served
    with the reader's "fewer than usual" note, and under that the text is dropped and the topic waits
    `FAILURE_COOLDOWN`, like any other miss. Nothing waits for the reviews to be done first.
  - *Reviewing first.* So the shelf suggests it: while the language's deck has reviews due, a card
    at the top says how many ("12 Thai reviews due. Review them first, and new texts can use those
    words.") and opens that deck's review (`ReadReviewFirst`, `src/reader/reviewFirst.ts`). The count
    is the deck list's own row, so it never says 12 and opens a deck with none. It's a suggestion,
    never a gate: nothing on the shelf waits for it.
- **Stretch words come back on later days** (brief, design principle 4). A word that was a stretch
  word in a text read on an earlier study day goes ahead of other reviewed and young words, until it
  has been one on 3 different study days (Anki's, in `TZ` from its "Next day starts at"; `study_day.py`)
  (`RETURN_DAYS` in `server/reader/src/franki_reader/stretch.py`). It still has to be reviewed today
  or young, and not waiting for its review, so a word that has matured since is left alone. In "Fit
  the topic" it's offered first, and the model may still pass it over if it doesn't fit.
- **Words looked up outside the deck come back too** (`met.py`). A word outside the deck was met
  once, in the text that needed it, and picking a word up from reading takes several meetings. A
  word tapped or marked in a text read to the end, and still not known to the deck, is offered to
  later texts (3 at most, `MET_OFFERED`) until it has been met on 4 different study days
  (`MET_DAYS`, the day it was looked up included), counted from the texts read in the last 30 days,
  whichever text brought the word, and never twice in a day. It stays a word outside the list: it
  counts against the coverage target and takes the place of another unfamiliar word. Prompt only:
  the model uses one where it fits, and no draft is sent back for leaving them out. A meeting is
  counted by the word as written, so a word that comes back in another form isn't counted and is
  offered again until its lookup is 30 days old. Nothing here touches a card.
- **Short stories** as well as dialogues: a "Text type" setting (`form` in `/api/settings`),
  applying from the next text written. A story is told by a narrator (speaker `N`), one or two plain
  sentences a line, and is spoken in voice A. The brief's feasibility test found narrative drops
  coverage faster than dialogue (92.3% against 96-100%), so stories are an option, not the default,
  and the floor and revision loop are the same for both: a story that can't reach the floor is
  served at its closest attempt if that's 90% or more, like any other text. The system prompt describes both forms, so its cached lexicon prefix is shared;
  the request names the form. Each text records its form (`texts.form`), so the log can show
  whether stories rate differently.
- **Story paragraphs.** The model marks the line that opens each paragraph (`paragraph` on a line, stored in
  the line's JSON); `_paragraphs` in `generator.py` makes the marks consistent (the first line opens one
  whenever any line does; a dialogue has none). The reader shows such a story as continuous text: a gap
  between paragraphs and nothing else, no per-line rows, dividers or buttons. Audio stays one file per line;
  the player bar's previous and next line buttons replace the per-line play button, the line being played is
  shaded inside the text, and Show English puts a paragraph's translation under it. Stories written before
  this have no marks and keep the line-by-line view; nothing is rewritten. A "Paragraphs" switch in the reader
  (on by default, kept in the reader's prefs) turns paragraph mode off for a story, giving the line-by-line view.
- **Dialogue length** is a setting: 6, 8 or 12 lines (`lines` in `/api/settings`), applying from the
  next text written. Longer dialogues have more room for unknown words before missing the floor.
- **The model chooses stretch words to fit the topic** (the default). It gets 15 reviewed or young
  words and uses 1 to the current stretch count of them, so a dialogue about ordering food isn't
  bent around "tiger" because tiger happens to be due. The text records the ones it used. A text
  that uses none or too many goes back for revision. The other setting,
  "Any word" ("Any due word" until 13 November 2026), hands the model that many words to use, which
  keeps every word in rotation at the cost of odder dialogues. It's a setting on the Topics screen (`GET`/`PATCH /api/settings`),
  stored on the server so background writes follow it, and like the text difficulty it applies from
  the next text written. It's separate from difficulty on purpose: the text difficulty decides how
  much coverage (the practice word count is separate); this decides only which words.
  **A story episode uses the whole count** (`_story_stretch`; as many as were offered when fewer
  were), picked from the same 15, and is told to let them shape what happens (the owner's choice,
  18 December 2026). Asked for "1 to N that fit", a story's episodes kept to one word, the food of
  yet another dinner scene; a story can go wherever its words need it to, where a typed topic can't.
- **A known word is never a stand-in** (24 December 2026). Proofreading 15 texts in seven languages as a
  native editor would, the most common mistake in nearly every one was a known word stretched over
  one the learner lacks, with the English quietly saying what was meant: rain that "gets big"
  (大きくなる for 強くなる), snow that is "emptied out" (tømme for måke bort), a tableful of tom yum called ซุป.
  The learner takes the line as right, so it teaches a mistake. `RIGHT_WORD`, in every
  language's prompt, says to use the right word and gloss it, or have something simpler happen, and
  that the English says no more than the line. Thai's prompt also says "Sense comes before coverage",
  which the others had already, and the English of a story's choice says only what its line says: it
  named a cost the line left out in most episodes. The line isn't told to state the cost: asked to,
  the model wrote abstract ones ("pierde las palabras") or made every option "X, even though Y". The
  coverage floor and the revisions are unchanged.
  - *What it does, and doesn't.* Seven drafts in Thai and seven in Spanish from the prompt before and the one
    after, proofread blind, lines only. Thai: words stretched 11 times, then 3; mistakes that would
    teach something wrong 5, then 1; small ones 30, then 36. Spanish: stretched 5, then 7; serious 3, then
    3; small ones 39, then 29. Coverage stayed the same (measured in Thai). So it helps, most in Thai, and
    it doesn't make a text right.
- **Titles and glosses as they're read** (24 December 2026). A Thai title the model spaced out word by
  word (แกง ที่ แม่ ชอบ) is closed up (`close_up_title`), keeping a space between two clauses or beside a
  number. A gloss whose word the model marked as in the line (`*klebt*`) is kept under the plain
  word; under the marked one, tapping the word never found it.
- **An editor reads every text** (`editor.py`, 24 December 2026, the owner, shown what it fixed). A draft
  that passes every check can still say what no native speaker would: the word is known, the line isn't
  natural. So once a draft has passed (or is the closest attempt kept), one call to a stronger model
  (`EDIT_MODEL`) reads it as a native editor and returns only what it changed, in the lines, choices,
  recap line and title, with a gloss for each word it brought in. Told only to fix the writer's own next
  draft, the model kept its mistakes; told to read another's, it finds them.
  - **The evidence:** four texts (two real Thai episodes, a new Thai draft and a new Spanish one), proofread
    blind before and after by another model. Mistakes that would teach something wrong: 11, then 0. Small ones: 29,
    then 5. The new drafts, written after the fix above, had 1 serious and 9 small, then 0 and 1.
  - **Code still decides** (`apply`). The changes go into the draft and the writer's checks run over it again
    (`assess`), so an edit can't take a man's line to ค่ะ, change how many quotations a line has, bring in
    grammar set to be kept out, or lose the last use of a practice word or a practiced grammar point. When
    the edited text breaks one, the changes are tried one at a time and only the ones that would break it are left out.
  - **The right word may cost a little coverage:** up to 2 points under the text's floor (`SLACK`), never
    under 85%, nor under 95% for the text heard with its words hidden (`EAR_LEAST`). A text already
    under its floor isn't taken further under. In tests it moved by a point or less either way.
  - **It eases what the quotas force** (#1330) without changing them: the writer still has to use a practiced
    grammar point twice, and the editor may leave one of them.
  - **A pass that fails** (no answer, a refusal, unreadable) is logged and the text is shown as written.
  - **It reads the check's questions too** (`question_editor.py`, 25 December 2026, the owner, after an audit
    of the texts found stiff and wrongly put ones that nothing had read). Once the code has passed them and before
    Haiku answers them, one call to the same model returns the questions it corrected, or says one can't be put
    right. A correction is checked in code as a new question is, with one more word the learner lacks allowed
    (`EDITED_UNKNOWN`), and one that doesn't pass is dropped, since the question was wrong before the edit too. A
    pass that fails leaves them as written. Its cost is part of `questions`.
  - **Its cost is kept apart**, as `editing` in `/api/costs`' `other_calls`, not in the text's own, so what
    it adds can be seen. In tests it was about 13 to 28 cents a text, most of it thinking, more for a stiffer text.
- **Names.** The model wraps a person's, pet's or place's name in tildes (`~Kasia~|mieszka`). A
  name is left out of the coverage count, for and against, so it never sends a draft back for an
  unknown word. The server limits it so the mark can't be used to get past the floor: at most
  `MAX_NAMES` (4) different names, and in a spaced language each must start with a capital letter
  (`name_problems`). Thai has no capitals, so the limit is all it has. `segment_line` finds a marked
  name's pieces by position, so jasmine written as a word elsewhere in the line isn't a name, and
  joins them into one piece. The model forgets the tildes on some, most often a name inside a
  quotation (แม่ถาม «เจมส์หิวไหมคะ»), so a word it wrote on its own (between `|`) spelled exactly like a
  name the text marks anywhere (`text_names`) counts as that name too, unless the deck has it as a
  known word (มะลิ beside a girl named มะลิ). Every reader of a text's lines passes its names to
  `segment_line`, which reads them at render, so texts written before this show it too. The app gets that word with status `"name"` and shades it with its own
  color (the Name switch in the reader's key hides the shading; the name still isn't counted).
  Nothing is migrated: a text written before this has no marks and shows as it did.

## Shelf

Changed on 12 November 2026 by the owner: Read & Listen opens on a shelf of texts already written,
in place of a list of topics to pick from and settings to change between texts. The owner found the
topics, favorites and constant setting changes awkward, though the texts themselves were good.

- **The tab opens on the language read last** (`language`), and its header has a menu of every
  language with how many texts each has waiting. Switching changes `language`, so only the language
  being read is ever written for.
- **A genre for a dialogue, a story or a series** (27 November 2026, the owner). The New text sheet has a Genre
  row (Any, Everyday life, Comedy, Mystery, Romance, Adventure, Sci-fi, Fantasy, Horror, Drama, News
  report) that Surprise me follows too. The list is `genre.py` on the server and `src/reader/genre.ts` in
  the app. It goes to the model as one sentence in the user message (never the cached system prompt) and
  shapes plot and tone only: the topic still says what it's about and the 95-98% known-words check is
  unchanged. Any sends nothing, so a text written without a genre is what it was before. A series takes one too
  (`stories.genre`, set when it starts), told to the model for every episode, so the kind of story
  stays the same through the season.
- **The shelf writes nothing on its own** (13 November 2026, by the owner: 41 of 65 texts written in
  a month were never read, and each language opened filled its own shelf of 3). It holds the texts
  asked for: a typed topic, Surprise me (`asked`), a practice text, and each running story's next
  episode, which is written once its last one is read. Before this the shelf kept `SHELF_SIZE` (3)
  texts written ahead per language, one each of `due`, `liked` and `new`, refilled every time one
  was read; those texts keep their reasons and show as they did, but none is written any more, and
  the top-up no longer reads Anki every 30 minutes for a due text (the snapshot is daily again).
- **Spending.** A text is written only because it was asked for, in the language being read. Nothing
  waits unread unless it was asked for. A failed text is reported to the next request for its topic
  and that topic waits out `FAILURE_COOLDOWN` before it's tried again.
- **Steering instead of settings.** Press and hold a card for Remove from shelf (the text is taken
  off unread: status `skipped`, counted in the costs). The end of a text has Shorter, Same or
  Longer, which sets the length (`lines`) the next texts are written at. **There are no liked
  themes** (14 November 2026, by the owner): "More like this", "Write more about this topic" and
  the settings page's "Themes you like" are gone, because a liked topic quietly steered everything
  written toward it, and every text should come from something asked for that time. The topics
  table's `favorite` column is no longer read or written, and `PATCH /api/topics/{id}` is gone. A
  text written under the old shelf keeps its `liked` reason, shown as it was.
- **Write one about anything.** A typed topic is written in the background (`/api/shelf/write`,
  with Dialogue or Story chosen there) and joins the shelf when it's ready, beyond the 3
  (`asked`). The owner still picks whenever they want to (brief, principle 10); the shelf only means
  they don't have to every time.
- **Play all** plays the shelf's texts (Up next), one text after another, with
  background audio. A text whose last line has played is logged as read, unrated, and the next one
  opens. Whether iOS keeps the app running across the gap between two texts with the screen locked
  is unverified.
- **Browse** (17 November 2026, the owner chose from a mock, after a simpler list the same day: "it
  should feel like browsing a streaming app and creating your own shows"). The home is rows of
  covers that scroll sideways, each a tint (picked from the id, so it keeps its color) with the kind
  small and the title large, never a picture. Top to bottom: the reviews-due row; a **banner** for
  the pinned story (its next episode, practice words, Play episode N, Episodes); **Your stories** (the
  other running and ended stories, with how far through the season each is and whether its next
  episode is ready; See all opens Stories); **Texts** (what the shelf has: texts asked for
  that aren't story episodes, the name used for them in the app since then, with Play all); **Hear
  again**; **Reread** (texts read, newest first; See all opens the full list); and Marked
  words. A text's cover says its length, model and reason; the line count is gone. Play all
  plays only the Texts row: the reader's Next after an episode still goes on to the shelf
  (`playOrder`), while Play all moving on stays within it (`upNextOrder`). The header's + opens a
  sheet with three tiles: **Series** (what this file calls a story elsewhere: episodes that pick up
  where the last one ended), **Dialogue** and **Story** (a one-off), each of those two with Surprise
  me, or a topic, and Written by; it isn't shown offline, and neither are the rows that need the
  server. The app says "Series" for the running kind, while the server's routes and tables keep
  `story`. **On the card table** (24 December 2026, the owner chose from a mock) every text, series and book is a book
  with a colored cover (`Cover.tsx`): the pinned story's next episode lies on the gold with Play and Episodes beside it
  (`ReadStoryTop.tsx`), and the rest stand on shelves on the cream sheet, in the order Texts, Your texts, Your books,
  Reread, Your series, then Queued notes, Marked words and This week. A series' own page (`GET /api/stories/{id}`, with
  its Last time and practice words) has its next
  episode, Last time, and its episodes by season, and its ••• sets the order, pins it to the top, ends it or
  continues it. The newest season and episode come first (••• sets newest or oldest first, kept in the
  reader's settings as `episodeOrder`). With several seasons each folds under its header: the latest
  starts open and earlier ones closed, and what the reader opens or closes is kept per series on the phone. **Audio lessons moved to a tab of their own** (Lessons, shown while Read & Listen
  is signed in), since they're speaking drills rather than texts to browse.
- **The reader on the card table** (24 December 2026, the owner chose from a mock). A text is a page of paper as wide
  as the screen, between the header and the player, whose controls lie on the gold (`ReaderPage.tsx`, `PlayerBar.tsx`).
  The text scrolls inside the page, so a line is followed by its place on the page rather than on the screen
  (`src/reader/follow.ts`). The line playing is a band across the page. After Done, the three numbers are on the gold,
  the check is a card on a pile, and what was marked and "For the next ones" are on the sheet under it
  (`ReaderEnd.tsx`). The check's questions and the vocabulary check's are cards on a pile too, with the same choices
  as Practice's quizzes.
- **The language's settings page** (the shelf's gear button) holds what's set once: the deck,
  common words, voices, grammar, practice words, and the progress
  summary (moved off the home screen). The story that used to be here (start a new one, Read from the
  start) was removed on 18 November 2026, by the owner: the + sheet, Stories and the banner do both. The `form` setting is no longer shown: the shelf varies it.

## Your own texts

Decided 25 November 2026, the owner choosing from a mock: a text the owner found themselves (an
article, a chapter, song lyrics), pasted in and read like the texts written for them, as the step
from texts written to the deck toward native material. `server/reader/src/franki_reader/own_text.py`,
`routes/own_texts.py`; in the app `src/ui/reader/ReadOwnText.tsx` (New text's Your own text) and
`src/reader/ownText.ts`.

- **Pasted, not fetched.** A link would have the server fetch any page and pull the article out of
  it, which paywalls and most news sites defeat. A page comes in through the share sheet instead
  (#257, `targets/share/`, `src/core/shareInbox.ts`): text selected in any app, or a Safari page's
  article, read by Safari in the page as shown (`GetPageText.js`), so a page the owner is signed in
  to works and nothing is fetched. It opens Your own text filled in, with the language set from the
  script where only one language is written in it. Up to 30,000 characters (`MAX_CHARS`), split into lines (sentences; in Thai, at spaces,
  short pieces kept with the line they end) and into parts of about 3,000 characters at a paragraph
  (`split_parts`), each its own text titled "Part 2 of 3", read in order.
- **A preview before it's added** (`POST /api/own-texts/preview`): its coverage against the deck as
  it is now, counted as a written text's is, the new words most frequent first, its size, and what
  translating and recording it will cost. Nothing is checked against a floor: it's the owner's text,
  and the preview says when it's below the 90% the written texts keep to.
- **Then as a written text after writing** (`POST /api/own-texts`, `Engine._make_own`): one Claude call
  per part translates its lines (Haiku, low effort; a failed one leaves the part without English
  rather than off the shelf, and the reader says so, `untranslated`), then meanings, IPA, forms and every line's audio, as `make_text` does
  after writing. Stored with reason `own` under a hidden topic named after its title. No
  comprehension questions are written. A part that fails for any other reason doesn't stop the
  parts after it, and is served too.
- **A part left without English is translated again** (28 November 2026, the owner: a restart
  mid-run made the parts not yet reached ready with no English, `store.connect`, and nothing
  translated them after). Once the server has started (the app's lifespan, `start_own_retry`) and
  in each `top_up`, `retry_own_translations` takes the own texts ready or read whose lines have no
  English, or whose translation stopped part way, one at a time, through the first run's own code (`_make_own_part`: the translation and
  its cost, meanings, IPA, forms and audio, none in Toki Pona). Each part is tried once per start
  and `OWN_TRANSLATION_TRIES` (3) times since it last got anywhere, its first run included
  (`texts.own_tries`, counted before the call), so one that never translates stops costing a call.
  Each run's English and cost are kept as it comes (22 December 2026, `store.save_own_run`), with how
  many lines are done (`texts.own_done`), so a video's or an episode's translation cut off by a
  restart, or failed part way, goes on from the run it was in and no run is paid for twice. A pending part is left to
  its first run, and only one retry pass runs at a time.
- **Its own row on the shelf** (`own` in `/api/shelf`, "Your texts"), never in Up next or Play all,
  which are the texts written for the owner. It comes after them in the reading order (Next, and
  what's downloaded for offline), and Remove works on it as on any shelf text.
- **It counts as reading, except for the level.** Its reading time, its lines on cards ("From your
  reading"), and the words looked up in it count as any text's do. It never moves the language's
  difficulty (`record_reading`): that level is about texts written to it.

## Read and Listen tabs

Decided 2 December 2026, the owner choosing from a mock of three layouts. Read & Listen was one tab
holding both the texts written for the learner and real-world media, and a video or a podcast was
four taps deep (+, New text, A video) and then filed under Your texts beside pasted articles; the
shows followed were seen only inside A podcast. The tabs now split by where attention goes.

- **Read** (the `(read)` group, `ReadShelf.tsx`) is anything followed on the page: the story banner,
  series, texts, your own texts, books, photos, Reread. Its + has a series, dialogue or story written
  or a text of your own; it no longer offers A video or A podcast.
- **Listen** (the `(lessons)` group and `/lessons` path, kept so links to it still work) is anything
  taken in mostly by ear, in three pages under a segmented control, **Videos | Podcasts | Lessons**
  (`ListenTab.tsx`, `src/reader/listenPages.ts`; 8 December 2026, the owner's choice: two pages, Lessons
  and Watch & listen, hid videos and podcasts behind Lessons, a one-page mock of all of it was turned
  down for sub-navigation, and a custom tab bar for a sixth tab was turned down, below). **Videos**
  and **Podcasts** (`ListenMedia.tsx`, built from `ArtworkGrid.tsx`; laid out like Pocket Casts, 8 December
  2026, the owner's choice) are a search field that opens Find, then the shows or channels followed as a
  three-across grid of their artwork with a dot for new ones, then the own texts with a video (thumbnails,
  two across) or an episode (rows) (`ownByTab`). A touch and hold on any of these, and on Continue
  listening, lifts it and opens iOS's context menu (`HoldMenu`, `ListenItems.tsx`; 22 December 2026,
  the owner's choice, from a mock, over the action sheet other lists use): a followed show's newest
  episodes to play now, Move to another language and Stop following; a followed channel's or
  playlist's newest videos (`newestListed`), Open in YouTube and Stop following; an added video's Open
  in YouTube and Remove; an added episode's Play Now, Play Next, Play Later, download and Remove. The
  menu is built before it opens, so newest episodes and videos are listed only once the feed has been
  read (none offline). A followed show belongs to one language
  (`podcast_follows.language`, Thai for those followed before it had one); the follows of every language are one library, and
  language chips under the Videos / Podcasts control (`ListenLanguageChips`, `listenLanguages.ts`, 18 December 2026, the owner,
  from a mock) narrow Videos and Podcasts together: the flag's language to begin with and again when the flag changes, All for every
  language, a flag on each tile on All. They list the languages something is followed in or added in (`watchedLanguages`) and show with two or more. Continue listening,
  the videos and episodes added (each language's shelf, `api.shelf(language)`) and a show's menu follow the chip, and Find and Add start in
  its language; moving one also moves its automatic preparing. Podcasts' followed shows sit under Continue listening, the
  episodes' row then titled Episodes. Downloads is not on the page: it is in Settings, Reading and listening, Texts, videos and podcasts. Each is there only while its switch is on, with an
  Add, and an empty row offers the first one; offline with nothing added, the page says why.
  **Lessons** is the audio lessons (`ReadLessons`). With one page
  there is no control. The tab opens on the page picked last (`Prefs.listenPage`), except that a link
  whose point is a lesson (Today's plan's Listen, From zero) opens Lessons (`listenOnLessons`). The
  header's gear opens the shown page's settings: Videos' or Podcasts' switch, or Audio lessons.
  A single text is played from Past texts.
- **Listen on the card table** (24 December 2026, the owner chose from a mock). The pages' control, the language chips, the
  search field and the one episode to continue are on the table; everything there already is on the sheet under them. On
  **Lessons**, New lesson is a small pile of cards for each kind there is to make now (`NewLessonCards.tsx`), side by side, or
  one under another on a small phone or with large text. Your lessons (`LessonRow.tsx`) are rows of their own rather than
  `NavRow`s: a tap plays one, so there's no chevron, and the button at the end downloads it (green once it's on this iPhone).
  On **Podcasts**, only the episode played last is on a card, with a Play button; the rest of Continue listening are under
  Also started on the sheet. A followed show, channel or playlist has its name under its picture, since two shows can look alike at this size.
  Without a picture it has a color of its own (`useCoverColor`, as a text's book does), and a show's episodes have the show's (`showColor`).
- **The players on the card table** (24 December 2026, the owner chose from a mock). What plays and its controls are on
  the table, and what's read is on paper: a lesson's transcript, its phrases and its cards on the sheet under
  `LessonControls`, and Watch's lines on a sheet under a video or on a page above an episode's player (`WatchPage`).
  Their round buttons and scrubber are shared (`RoundButton`, `ScrubTrack`). Now Playing shows the thing itself
  (`NowPlayingCover`): a text's book, an episode's artwork, or a small pile of cards for a lesson, with the line
  being read on a card under it. A series' book has its number, its name and the series' own color, so an item in Up Next
  keeps the series it's from (`TextSeries`, `seriesOf`; one put there by an older version has none until it's opened).
  Theater mode isn't on the table: its controls are over the video.
- **Five tabs still.** A sixth would have gone under iOS's More; folding audio lessons into Practice
  was the other option and was turned down, since a row among Cram and the tools would hide them.
  A tab bar of our own, to fit a sixth tab, was weighed on 8 December 2026 and turned down: it would
  give up the native bar's shrinking on scroll and
  the iPad sidebar, and six tabs are too narrow on an iPhone.
- The followed shows and their counts come from `useFollowedShows`, which A podcast's Following
  uses too, so the two never disagree. Settings keeps one page per feature: Read & Listen (the
  server, which both tabs need) and Audio lessons.

- **The mini player is the app's own card, not the tab bar's bottom accessory** (2 January 2027, the
  owner's choice from a mock, over keeping the system's pill with a back 15 button added). iOS fixes the
  accessory at one line's height, which cut titles short and had no room for back or the previous item.
  `TabPlayer` draws it over the bottom of each tab's stack (`TabStack`): the whole title, the seek line
  with its times, and previous item, back, Play, forward and next item. Each tab's list ends in
  `PlayerRoom`, and the tab bar doesn't shrink on scroll while the card is up.

## Videos

Decided 28 November 2026, the owner choosing from a mock, with the embedded player picked over opening
the YouTube app. A YouTube video's subtitles, read under the video as it plays (Watch,
`ReadWatch.tsx`, the `watch` route).

- **Off until turned on** (Settings, Reading and listening, Texts, videos and podcasts, Videos; `prefs.videos`), since the phone
  then asks YouTube for subtitles and loads YouTube's player. With it on, Listen has a Videos
  row whose Add opens A video (`ReadVideo.tsx`), and a YouTube link shared to Franki skips the share card's choices and
  opens it (`kind: 'video'`, `ShareViewController.isVideo`).
- **The phone reads the subtitles, not the server** (`src/reader/youtubeCaptions.ts`). The server asked
  through youtube-transcript-api until 29 November 2026, when YouTube started refusing the droplet's
  address ("YouTube refused to give your server the subtitles"), which no server-side code can fix.
  The phone's connection isn't refused, so Check reads them there (the player endpoint with the
  Android app's identity, then the track's link) and sends them with the link (`captions` on
  `/api/videos/preview` and `/api/videos`, both times, so the server keeps nothing between the two).
  The server never contacts YouTube and `youtube-transcript-api` is gone from it. It is still an
  unofficial route YouTube can change, so its failures are refusals that say so, never a crash, and a
  proof-of-origin token on a track's link is reported as YouTube turning the phone away. The channel's
  own subtitles come first; YouTube's automatic ones only when there are none, and the preview and
  Watch say which. The title and channel are from the player's reply. Up to an hour of video.
- **Theater mode, not YouTube's fullscreen** (30 November 2026, the owner choosing from a mock). YouTube's
  own fullscreen button is off (`fs:0` in `playerHtml`), because it hands the video to iOS's player, which
  nothing of Franki's can draw over. Watch's Theater chip turns the phone to landscape (`useTheater`:
  `expo-screen-orientation`, with the plugin in `app.json` starting the app locked to portrait) and
  `VideoPane` fills the screen as the same web view, so it keeps playing and doesn't reload. Franki draws
  the subtitles and an icon-only control bar over it (`WatchTheater.tsx`); words are tappable, and a
  tapped word pauses the video until its pop-up closes. The orientation is locked back to portrait on
  leaving, including by leaving the screen, and holding the phone upright again leaves too (read from the
  accelerometer, `src/core/theaterTurn.ts`, since the lock stays on landscape). The top bar's ⋯ holds
  Translate again. Every other screen stays portrait.
- **Cues become lines with their times.** Sound marks ([Music], ♪, >>) go; a cue too short to read
  alone and not ending a sentence is joined with the next, up to a longest line (`lines_of`), which
  is what automatic subtitles need. Thai is the exception (19 December 2026, the owner): a cue ends
  where the timing says, even inside วันอังคาร (Tuesday), and the dictionary reads วัน + อังคาร as two
  words, so a cue's edge can't be trusted. Its cues are run together until a sentence ends or a new
  speaker starts, then cut between words into lines of at most 70 characters (`_thai_lines`). **Where a
  line may end is chosen by what makes the next one start exactly when it's said** (`_thai_cut`,
  1 January 2027, the owner: playing a line began halfway through ไทย): the longest pause, else a word
  that begins a cue, whose time is known. A line that begins inside a cue starts at a guess shared out
  by letters, so that is only for a cue longer than a line. Each line's start and end are kept beside the text
  (`video_texts`, `video_store.py`).
- **A video is translated knowing what it is** (29 November 2026). Subtitles rarely say who is
  speaking, and the translator, given only the lines, read two teachers' greetings as one person's.
  A timed text (a video or an episode) is now translated with an `own_text.Context`: its kind, its
  whole title, the channel or show, the start of the video's description (links taken out, sent by the
  phone beside the subtitles as `description`, and told to the model as information, never
  instructions), which lines the subtitles mark as a new speaker's, and the six lines before each run
  with their English, so a name or a speaker carries across runs. Where a line clearly holds more than
  one person's words the English separates them with " / " (`TURN_MARK`), keeping one translation per
  line; the lines and their times are unchanged. A `>>` in a cue used to be thrown away; it now splits
  the cue there (`video.timed`, its time shared out by length) and marks the new cue as a turn
  (`Cue.turn`), which `lines_of` never joins to the line before. The context is kept with the video
  (`video_texts.title`, `description`, `turns`) so a retry has it. This is the one translation that
  uses the stronger model (`MODEL`, medium effort) and not the cheap one, since telling speakers apart
  is the part the cheap one got wrong: the preview's cost estimate says so (`estimate_cost(timed=True)`),
  at about 20 times a pasted text's per character. A pasted text is unchanged. Videos added before this
  keep their translations until Translate again (the Watch header's ••• menu, `POST
  /api/texts/{id}/translate-again`, `Engine.retranslate`) redoes one in the background: the English
  under each line is replaced, and its cost added to the text's, as each run finishes; a failed run
  leaves the old English from there on, to be gone on with ("A part left without English", below), and
  a second tap while it runs is refused. While it runs, the text's reply carries `retranslating` (`done` and `total` lines, kept in memory by `Engine.retranslation`), which Watch polls every three seconds to show "Translating again", "12 of 80 lines" and a progress bar (`TranslatingAgain`), and to read the text again when it ends. It uses the title and channel kept
  with the video, which for an old one is all there is (no description or turns). An episode's
  context is its title, show and the start of its feed notes (`podcast_texts.description`).
  **Translate again also cuts an episode's lines again** when Azure made its transcript (`recut.py`,
  1 January 2027), so one added before its lines started exactly can be put right for the price of its
  translation: the transcript is kept, so Azure isn't paid twice. A line that comes out as it was keeps its
  English and its explanations; the explanations of one that's gone go, their cost kept with the text's.
- **It's an own text** (`reason = 'own'`, on Listen's Videos row, never moving the difficulty), made
  as a pasted one is (`own_text.preview_lines`, `Engine.add_video`): translated a part's worth at a
  time, glossed, and not recorded, since the video is its sound. Its cover says Video, it opens on
  Watch, and it's left out of the shelf's reading order and of Up Next, which have no recording to play.
- **Watch** plays the video in YouTube's privacy-enhanced embedded player (youtube-nocookie.com, its
  own subtitles off), which posts its time about five times a second; the line being said is shaded
  and kept in view. A line's time jumps there, Loop line plays the current line again and again,
  the speed menu slows or speeds it, Hide text listens first, English shows each line's translation (off until tapped). A word's tap opens the reader's gloss popover with
  Add to deck. Finished logs it as read. A video its owner won't let play embedded says so, with Open
  in YouTube. The embed's own ads and tracking come with it, which the owner accepted in the mock.
- **Watch's controls are one row of buttons** (`WatchControls`): Loop line, Shadow, the speed (`SpeedMenu`: it shows the speed
  playing, filled when that isn't 1×, and opens iOS's menu, the owner's
  choice from a mock on 22 December 2026. A video's menu is 0.5×, 0.75×, 1×, 1.25× and 1.5×, YouTube's steps of
  0.25; an episode's adds 0.6×, 0.7×, 0.8×, 0.85×, 0.9×, 0.95× and 1.1× (`PODCAST_RATES`, the owner's choice,
  2 January 2027, over one list for both); a video's speed is kept, `prefs.watchRate`, an
  episode's is Up Next's `podcastRate`, and theater mode has the same button), Search,
  Hide text and English, each in the main button's color while on, and Theater first for a video. The owner chose
  them from a mock on 5 December 2026, and on 25 December 2026, from another, a name under each symbol
  (Loop, Hide and the rest), which seven symbols alone didn't make clear; theater mode keeps the
  symbols alone, since it has less room. A video's row sits under the picture. A podcast's sits in its
  player (`EpisodePane`), which is at the bottom with the lines above it, since the lines are what is
  read and the player is what the thumb reaches; it has its own play button, so the floating one is
  video only.
- **The lines get the room** (30 December 2026, the owner, from a mock of three layouts). Finished is at the
  end of the lines on both, and under the text while it's hidden, not pinned below; only a playlist's bar is
  still at the foot. An episode's player no longer shows its show's row or the sleep timer, repeat and Up
  Next: they're in the header's ⋯ menu (`watchToolbar.tsx`). Dragging the transcript makes the player small
  (a handle, the seek line, then Loop line, back 15, play, forward 30 and English) until the handle is
  tapped. The lines following the audio don't shrink it. Turned down: one small size with a button for
  everything else, and leaving every control up.
- **English keeps your place, and a button goes back to the line being said** (1 January 2027, the owner asked
  for both). Showing or hiding English changes every line's height, so the line being said (or the first
  on screen, once it's been scrolled away) is held where it was (`useKeepPlace`, `heldRow` in
  `src/reader/follow.ts`). The reader does the same for English, Paragraphs and the text size. Once the
  line being said has been scrolled out of view, the reader's pill (`ReaderJumpToLine`) says Current line,
  since Watch's lines have times and no numbers.
- **Scrolled away from, the lines stay where they are** (1 January 2027, the owner's choice, over being pulled back
  at every new line). Once the line being said is out of view, the next one doesn't scroll to itself: Current line
  does, or a line asked for with a button (its time, its play button, Shadow's), or the audio reaching what's on
  screen. Nor do the lines move under a finger, or while they glide after it (`scrollsOn` in
  `src/reader/follow.ts`, `useFollowing`). The reader is the same, with its "Line 7".
- **An episode lights each word as it's said** (1 January 2027, the owner's choice from a mock, over the whole line
  alone and over the same lines cut without regard to pauses), inside the shaded line, as the reader does and with
  the same setting (`followWords`). Azure's transcript says when each word was said. Those times are kept beside the
  cues (`podcast_transcripts.words`), matched to the lines' words and sent as each word's `time`, from where its
  line starts (`timing.add_heard_times`). A transcript from before then has times for groups of up to 36
  characters, which are shared out over their words by letters, so a word can light a little early or late; one
  from before 20 December 2026 has whole phrases, and a stretch of over 5 seconds (`MAX_SHARED_MS`) is too long to
  share out, so its lines are lit whole. So are a video's, whose subtitles give no word times here, and an
  episode's with its show's own transcript. Only the line being said is drawn again as its words light
  (`WatchWords`), since an episode has hundreds.
- **Transcribe again gives an older episode exact word times** (1 January 2027, the owner asked for it). It's in
  Watch's ••• menu only where Azure made the transcript before its words were kept (`podcast_store.lacks_words`),
  since any other would cost the same and change nothing. A tap asks first with the length and the price, Azure's
  and the translation's together (`Transcripts.again_usd`, sent as `transcribe_again_usd`). The server then
  transcribes the episode from the address it plays from (`POST /api/texts/{id}/transcribe-again`), replaces the
  kept transcript, and cuts the lines again in the same step, so a restart can't leave the new one with old lines
  (`Engine.cut_again`, `recut.py`). If any came out different they're all translated again. Until then the episode
  reads as it did, Watch says "Transcribing again" (`transcribing_again`), and Translate again is refused. One that
  fails changes nothing and says why, when Watch is next opened if it was closed (`useTranscribeAgain`).
- **A video starts where it stopped, and the mini player is the way back to the last one** (19
  December 2026, the owner choosing from a mock). A video plays only in YouTube's player on Watch, so
  it can't be in Up Next, and leaving Watch used to lose the place. Watch keeps each video's id, text,
  title, channel, list and second (`src/reader/videoPlace.ts`, `video-places.json` on the phone, the
  latest 100, written every 5 seconds while it plays and as Watch closes; `useKeepVideoPlace`). Any
  way of opening a video then starts it there (`useVideoStart`, which holds the player back until the
  places are read, as an episode does), unless it was opened at a second. The player's 0 before it starts isn't
  kept (`isVideoTime`). A video's last part counts as
  finished (`reachedEnd`, below) and it starts from the beginning; the first 10 of one not kept before aren't
  kept, so a tap on Play and a Stop leaves nothing, as for an episode.
  A video with a place shows a bar along the foot of its picture wherever that picture is listed (`VideoThumb`,
  `videoShare`; 22 December 2026, the owner choosing from a mock).
  The tabs' player shows `VideoMiniPlayer` for the latest one instead of Up Next's
  (`useVideoPill`): the thumbnail, title and channel, with no Play. A tap on it, or its button, opens
  Watch on that video from that second, playing. The X hides it until another video is watched (the
  place stays, so the video still starts where it stopped). It shows until Up Next plays something again.
- Podcasts came next (below).

## Podcasts

Decided 28 November 2026, the owner choosing from a mock with each recommendation picked. A podcast
episode's published transcript, read under the episode as it plays, on the same Watch screen as a
video (`EpisodePane.tsx` in place of `VideoPane.tsx`).

- **Off until turned on** (Settings, Reading and listening, Texts, videos and podcasts, Podcasts; `prefs.podcasts`), a switch of
  its own since it reaches other places than Videos: the server asks Apple's directory and a show's
  feed, and the phone plays the episode from the show's own site. With it on, Listen has a Podcasts
  row whose Add opens A podcast (`ReadPodcast.tsx`, which finds a show; picking one opens its page, `ShowPage.tsx`), and Shows you follow, and an Apple Podcasts link shared to Franki opens it (`kind: 'podcast'`,
  `ShareViewController.isPodcast`).
- **Finding a show** (`podcast.py`): Apple's directory (the iTunes Search API, no key) searched in
  the language's own storefront, the first eight results' feeds read to say whether their latest
  episodes have transcripts; a feed's link; or an Apple Podcasts link, looked up to its feed, and to
  its episode when the link names one. Feeds are kept 30 minutes in memory. Shows used before are
  kept on the phone (`podcastStorage.ts`, at most eight) and listed under Used before, after the
  shows followed (see "Playlists and whole shows", Following).
- **Only an episode with a transcript with times can be added**: `<podcast:transcript>` as JSON,
  WebVTT or SRT, the best kind first (HTML has no times), or one Azure made. Every episode is listed.
  Episodes up to two hours.
- **Transcribe** (28 November 2026, the owner, from a mock with each recommendation picked): an
  episode with no transcript of its own shows its price to transcribe (`transcribe_usd`, at
  `franki_speech.transcribe.USD_PER_HOUR`, an estimate of about $1 an hour that Azure's pricing page
  didn't confirm), and a tap asks first with the length and the price. One whose feed gives no length
  has no price to show, so it isn't offered, and the server refuses it. The server has Azure's fast
  transcription fetch the episode's audio itself (`audioUrl`, so nothing is downloaded), in the
  background, and the app asks `/api/podcasts/transcript` until it's ready; the phrases become cues,
  kept in `podcast_transcripts` so an episode is never paid for twice unless the owner asks for it
  (Transcribe again, under "Videos"; a tap on Transcribe and
  automatic preparing share one call, `transcripts.py`, when both ask at once), and the cost goes in
  `call_costs` ("transcribe"). Podcasts only: a video
  without subtitles would need its audio taken from YouTube, which its terms don't allow.
  A phrase can run to half a minute in Thai, so a phrase that comes with its words' times is cut into
  cues at the pauses between them (`podcast.cues_of`, `WORD_GAP_MS`, `WORD_GROUP_CHARS`), and a line
  starts when Azure heard its first word, not at a time shared out by length (20 December 2026). Thai has
  a cue for each word (1 January 2027), since its lines are cut from words and not from these groups, and a
  cue starts up to `LEAD_IN_MS` (100) early where it's quiet, so the first sound of a line isn't clipped. A
  transcript kept before 20 December has only whole phrases and keeps the shared-out times; the shape of the
  words in Azure's answer is unverified until a live call.
- **Transcribing an episode adds it to Listen** (2 January 2027, the owner: asking for a transcript is
  asking to read along; before, it was checked and then added by a second tap). The app sends `add` and
  the server adds it when the transcript is in, so leaving the page doesn't lose that. The price asked
  covers both: the transcription and about what translating it costs (`translate_usd`, worked out from
  the episode's length). How much of it the deck knows shows on the episode's page afterwards. An
  episode with its show's own transcript is still checked first, since that check is where its price is.
- **Feeds are untrusted.** Read with defusedxml (no entity expansion), size-capped (15 MB a feed, 5 MB
  a transcript), and only from a public web address, redirects included, so a feed
  can't be pointed at the server's own network. `public_url` checks what the address says; the name is
  looked up, checked and connected to by address in `franki_speech.public_web`, which the MCP's
  `add_audio_from_url` uses too (22 December 2026: a public name leading to a private address got
  through).
- **A feed that answers 403 is asked again with Chrome's TLS handshake** (`browser_get`, curl_cffi),
  once per address. Patreon's feeds sit behind Cloudflare, which refuses Python's handshake from a
  server's address whatever the headers while `curl` and a phone get through (18 December 2026).
  Only a 403 triggers it, so every other request stays plain httpx, and its redirects are checked
  as any other's.
- **It's an own text** as a video's is (`Engine.add_podcast`, sharing `_add_timed` and
  `timed_preview` with videos): cues joined into lines with their times (`video.lines_of`), kept in
  `podcast_texts`, translated and glossed, not recorded (`_make_own_part` skips a text with a video or
  an episode, retries included). Its cover says Podcast and the show; it opens on Watch and is left
  out of the shelf's reading order and Up Next (`isWatched`).
- **Playing**: `expo-audio`, with the lock screen's controls (back 15, forward 30) and playing on
  with the screen locked while Watch is open. Going to a line is exact (`seekExactly`): given no tolerance,
  expo-audio passes iOS an unlimited one, and it may start anywhere near. Opening Watch stops whatever Up Next was playing
  (`claim`), for videos too; leaving Watch while an episode plays carries it on in Up Next ("Playing
  an episode"), and a video stops.

## Playlists and whole shows

Decided 29 November 2026, the owner choosing from a mock (podcasts and playlists together, followed
shows kept on the phone, nothing prepared without a tap). A show or a playlist is listed whole, and an
episode or video is translated and glossed only when asked for, so a course costs what is picked.

- **Nothing is made until it's picked.** A list holds every episode or video as it is; picking several
  ("Playlists, channels and shows as pages") and Read along checks up to `MAX_BATCH` (20): it asks what each
  would give (`/api/podcasts/preview`, `/api/videos/preview`, which pay for nothing), the total price is
  shown (`BatchReview`), and Prepare adds them one after another (`usePrepareBatch`). One that can't be
  checked or added is left out with the reason and never stops the rest. An episode opened from its row still has
  its own check and its Transcribe, as before.
- **A row says where its text stands** (`itemState`): on the shelf (opens on Watch), being prepared (the
  text is still `pending`; the list asks again every 5 seconds), or not asked for. The server says which:
  `/api/podcasts/episodes` takes the `language` and returns each episode's `text_id` and `preparing`
  (`podcast_store.added`), and `/api/videos/shelf` does the same for a playlist's video ids
  (`video_store.added`). The match is by feed and guid, or video id, within the language.
- **Adding twice makes one text.** `POST /api/podcasts` and `/api/videos` return the existing text's id
  for an episode or video already on the shelf in that language, so a batch run again after a failure
  doesn't pay for what went through.
- **The phone lists a playlist** (`youtubePlaylist.ts`), as it reads subtitles, because YouTube refuses
  the server's address: the browse route YouTube's own page uses, with continuations followed to
  `MAX_VIDEOS` (300), searched for its videos rather than walked down a fixed path: `playlistVideoRenderer`, and `lockupViewModel`, which YouTube's playlist page moved to in December 2026 (its length is a badge on the thumbnail, its channel the avatar's label; a page read as empty with nothing but the old name). It is
  unofficial and can change, so a failure is a `Refusal` saying so. A video's subtitles are read when
  it's checked, not when the list opens, so opening a playlist asks YouTube for the list only. Paste a
  playlist's own link (`youtube.com/playlist?list=`) into A video; a watch link that names a playlist
  is still that video, and automatic mixes (`RD`) can't be listed. A playlist shared to Franki is `kind: 'video'` (`ShareViewController.isVideo` accepts a `/playlist` link with a `list`) and opens its list at once, and a channel's link opens the channel ("Following channels and playlists").
- **Following** (decided 30 November 2026, the owner choosing from a mock: rows, and opening a show clears
  its count). Follow, in the ⋯ menu of a show's page, keeps it on the server
  (`podcast_follows`, up to `MAX_FOLLOWS` = 40, named from its own feed), so it is on every device; the
  phone keeps a copy (`podcast-follows.json`) for when the server can't be reached, replaced each time
  it is read. Followed shows are listed under Following, before Used before (which holds the last
  eight shows used that aren't followed). Each follow stores `seen_guid`, the newest episode with a
  transcript when the show was last opened; the phone counts the episodes with a transcript newer than
  it (`newEpisodeGuids`) from the show's feed, read when the add screen opens, and says so on the row
  ("2 new episodes with transcripts"). Opening the show lists those apart ("New since you last looked")
  and moves `seen_guid` to the newest (`POST /api/podcasts/seen`), so the count clears. A `seen_guid`
  that has left the feed can't be counted from, so it shows no count until the show is opened.
  A followed show can also prepare its new episodes without a tap, under a monthly limit ("Preparing
  automatically").

## Playing an episode

Decided 8 December 2026, the owner choosing from a mock (a library with Continue listening, followed
shows and a mini-player; any episode plays whether or not it's prepared, with Read along to prepare
it). The first of four steps: playing and places here; downloads, following YouTube, and automatic
preparing within a monthly limit come after it.

- **Any episode plays, prepared or not.** Each row of a show's list (A podcast, `ReadPodcast.tsx`) has
  a Play button, and a touch and hold offers Play Now, Play Next and Play Later, as a lesson's does.
  It plays in Up Next (`QueuedEpisode`, keyed by feed and guid) on the shared player, from the show's
  own site as Watch plays it: no server, no Claude and no Azure, so playing costs nothing. The server
  sends each episode's `audio` with the list for this, and a prepared episode's text says which episode
  it is (`podcast.feed`, `podcast.guid`). A prepared episode's cover on Listen's Podcasts page offers
  the same three on a touch and hold, from the shelf card's own `podcast` (show, artwork, audio, feed
  and guid), with its download and Remove. An episode that won't load from the show's site stops the queue with "Couldn't play the
  episode from the show's site. Check your connection, then try again.", as a lesson that won't load
  now says too.
- **A tap on an episode's row opens the episode** (`EpisodeDetail.tsx`, a step of `ReadPodcast.tsx`), with
  Back to episodes under it: its show, date, length, place and Downloaded when it's on this iPhone on the
  table, its title and Play on the card, then a row on the sheet for each other thing to do (24 December 2026,
  the owner, from a mock) and Words you know, how much of it the deck knows. Remove Download is in the header's
  ⋯ menu, out of the way of Play (18 December 2026, the owner, from a mock). The ways to read along are Read along
  when the episode is on Listen, Add to Listen when it has a transcript, and Transcribe for reading along
  when it has none, its price under it, which asks first with the price and length, since Azure is paid for it. Play
  starts the episode and opens its player, from the row's Play button as well, so there is always
  something on screen saying it plays. Decided 10 December 2026, from a mock.
- **Controls**: the tabs' player and Now Playing as for a lesson, with the show's artwork and
  name, a seek line, back 15 and forward 30 seconds (`EPISODE_BACK_SECONDS`, shared with Watch's player),
  the sleep timer, and a speed button opening the same menu of speeds as Watch's (`SpeedMenu`; `prefs.podcastRate`,
  one speed for every episode, apart from a text's Slow). The lock screen shows the show and artwork.
- **An episode with its transcript has one player: Watch** (22 December 2026, the owner, from a mock:
  "I keep clicking out of the read along experience"). Every way to an episode's player goes through
  `useOpenPlayer` (the mini player, a show's Play, Continue listening, Downloads, search), which opens
  Watch when the episode has a text and Now Playing when it hasn't. The phone keeps which episodes have
  one (`src/reader/episodeTexts.ts`, learned from the shelf, a show's list and each text read), so the
  tap needs no request. Now Playing gives way to Watch if the server says there's a text it didn't know
  of. With the server out of reach and the text not kept, Now Playing is the player.
- **Watch plays an episode on the tabs' player** (`EpisodePane`), not one of its own, so leaving and
  coming back hand nothing over. Under the lines are Now Playing's controls too: previous and next item,
  the sleep timer, repeat and Up Next, and the speed button opens the menu of speeds. Hide text
  puts the artwork where the lines were and stays as it was left (`prefs.episodeTextHidden`). When the
  queue moves on, Watch follows to the next episode's text (`useFollowPlayer`), or gives way to Now
  Playing for something with none, and an episode that played to its end is logged as read.
- **Read along** (Now Playing, for an episode with no text yet) opens the show's list at that episode as
  a sheet: its check, or Transcribe for one with no transcript, so nothing is paid for without
  the price being shown. Adding stays a tap: playing an episode never adds it (the owner's choice, 22
  December 2026). The button's label and the line under it follow the episode's state (`readAlongAsk`,
  read once as Now Playing opens): Being prepared, Add to Listen, "Transcribe for reading along
  ($0.54)", or disabled when it has no transcript. The line is there only where it says something the
  label doesn't. Until the server answers it is a plain Read along with no line.
- **Places are kept apart from the queue** (`src/reader/episodePlaces.ts`, `episode-places.json` on the
  phone, the latest 200): every 15 seconds while it plays, when it stops, and on Watch too. Up Next,
  a show's list, Continue listening and Watch all read that one place, and it wins over the queue's own
  copy, which can be older. **One rule says when a video is watched and an episode is played**
  (`reachedEnd`, `src/reader/finished.ts`; the owner's choice, 19 December 2026, replacing "started
  playing" and a separate 30-second rule for each): playback got to the last 5% of its length, never
  less than the last 30 seconds, since closing credits and sign-offs are rarely watched through. It is
  the same for a video in a playlist, a video opened alone and an episode. Watch counts a video the
  moment it plays into that part (`useWatchPlaylist`, once per video, logging a finished reading or
  setting the phone's mark), not only when YouTube reports `ENDED`, and a player reporting an end far
  from the end (an error, a stalled stream) counts for nothing (`endCounts`); the end of a video still
  moves a playlist on. Seeking into the last part counts, since it's the position that's judged. A
  played episode starts from the beginning. The first 10 seconds of one never started aren't kept,
  so a tap on Play and a Stop leaves nothing behind. A show's list tags each row Played or with the
  minutes left.
- **Continue listening** heads Listen's Podcasts page: the five episodes started and not
  finished, the one played last on a card and the others under Also started, each with its show's artwork (the tabs' player has it too). A tap plays it on and opens its player.
- **Watch and Up Next are one player for an episode.** Opening Watch while something else plays puts
  the episode in its place, paused (what was playing goes to the top of Up Next, keeping its place);
  leaving Watch changes nothing about what's playing. A video still stops Up Next (`claim`).
- **A link opens a show** (`franki://podcast?feed=...&language=ru`, `src/app/podcast.tsx`), for a dundundun
  task such as the daily language podcast: `feed` is the show's feed or its Apple Podcasts link (encoded),
  and `language` is the one its episodes are read in, for Read along and Download new episodes. It opens
  the show's episode list, as a tap on a followed show does.
- **Never a rating, and never logged as read**: an episode played through is only marked played on the
  phone. Today's plan's Listen item counts lessons, not episodes.

## Sorting, filtering and archiving episodes

Decided 8 December 2026, the owner choosing from a mock (a row of controls above the list over a
header menu; the full set of filters; archive kept on the phone; each show remembering its choice).

- **A show's list has Sort and Filter** (`EpisodeViewBar.tsx`, the rules in `src/reader/episodeView.ts`),
  each opening the system's sheet of choices. Sort is Newest first (the
  default), Oldest first, Easiest first (by how much you'd know, below), Shortest first or Longest
  first; an episode with no date, length or score goes last either way. Filter is All episodes, Not played (anything not played to its end, so one in progress
  is still there), In progress, Played, Downloaded, On Listen (prepared) or Archived. A filter that's
  on is filled, and "23 of 31 episodes" says the list is short. Select's All picks what the view
  shows.
- **Archive hides an episode from its show's list**, for episodes that are done with. A touch and hold
  offers Archive or Unarchive, and so does a swipe on the row. Archived episodes are out of every
  filter but Archived, which lists only them. Archiving a downloaded episode asks whether to remove the
  download too. It changes nothing on the server, and a show's Download new episodes and Prepare new
  episodes carry on as before.
- **Played comes from the places** (`episodePlaces.ts`), so the touch and hold offers Mark as Played, or
  Mark as Unplayed for one already played (`finishEpisode`, `unfinishEpisode`, which drops the place), and so
  does the row's swipe (Played or Unplayed beside Archive; a full swipe still archives) and Now Playing
  (`setPlayed` in `useAudioQueue.ts`: it stops the episode first, since stopping keeps the place it stopped
  at and the mark must come after). It is a mark on the phone, never a rating.
- **A playlist's or a channel's videos have the same bar** (`VideoList.tsx`, which lists both). Sort is As listed (YouTube's order, the
  default), Reverse order, Shortest first or Longest first; a video's date isn't read, so there is no date
  sort. Filter is All videos, Not watched, Watched, On Listen, Not prepared or Archived, from the shelf
  (`/api/videos/shelf`). A video can also be marked watched by hand, from its swipe (Watched beside Archive)
  or a touch and hold, for any video listed, prepared or not: a mark on the phone by YouTube id
  (`videoMarks.ts`, `watched-videos.json`), counted by the Watched and Not watched filters and never a
  reading logged on the server. A Watched from Watch's Finished can't be unmarked here. Archive is a swipe, or picking videos and Archive N under the bar (a swipe can't
  be found by VoiceOver); it is the same phone-only archive, keyed by the list's id.
- **A video is a row as YouTube's own list draws it** (`VideoRow.tsx`, decided 18 December 2026, the owner choosing from a mock): its
  thumbnail (`videoThumbnailUrl`, from YouTube as the Videos page's covers are) with the length on it, two lines of title, the channel (or a
  channel video's date) and, only when there is one, where it stands (Watched, On Listen, Being prepared), each on its own line. A video not
  yet asked for is picked with the circle on its thumbnail; the ⋮ opens the same menu as a touch and hold, so Archive and Mark as Watched can be
  found without a swipe. **Hide watched** (a chip beside Sort and Filter) leaves watched videos, by the server or by hand, out of the list for
  that playlist or channel, except under Watched and Archived, where it would leave nothing. Off by default.
- **Watch has a playlist bar for a video opened from a list** (`WatchPlaylistBar.tsx`, decided 18 December 2026, the owner choosing from a
  mock): above Finished, the list's name, "3 of 12 prepared" and Previous and Next, and a tap on the name opens the list sheet (the
  `watch-list` route, `WatchListSheet.tsx`). The list screen hands Watch its list through `watchList.ts` (memory only, so Watch asks YouTube
  for nothing, and a Watch restored without it has no bar) with the `list` param. The queue (`watchPlaylist.ts`, `useWatchQueue.ts`) is the
  list's videos that are on the shelf and finished preparing, in YouTube's order whatever the list is sorted by, minus archived ones except
  the one playing; the position counts those, not the whole playlist. Nothing in it is prepared or translated. Tapping a row, Previous or Next
  sets the screen's `text` param (on the screen's own `navigation`, since the sheet is still the focused route while it closes) and
  `ReadWatch` remounts for the new video, which starts at once (`play=1`, `playerHtml`'s `autoplay`). **A video that plays to its end** in a
  list is logged as read, as Finished does (once: Finished afterwards only leaves), and goes on to the next one in the queue, stopping after
  the last (`useWatchPlaylist.ts`; the player's state 0, `ENDED`). A failure to log it doesn't stop the next video.
- **Kept on the phone only** (`episode-list-view.json`, `useEpisodeView.ts`): each show's, playlist's and
  channel's sort, filter and Hide watched, and up to 1,000 archived episodes or videos per list (the oldest archived go
  first), for up to 100 lists. A list's choice is remembered the next time it opens.

## How much you'd know

Decided 18 December 2026, the owner picking the tag (option A) from a mock of a tag and a bar under
each row.

- **A show's episode rows say how much of each you'd know** ("96% known"), worked out on the server
  as an episode's preview is (`engine.timed_preview`'s coverage, the same count a prepared text is
  checked by), so the tag and the preview can't disagree. The tag is green at the reader's floor or
  above (95%, `FLOOR`), amber below the written texts' 90%, and plain between (`knownTag`,
  `src/reader/ownText.ts`). An episode with no transcript, or longer than a prepared one may be, has no tag.
- **Scored as the list opens** (`useEpisodeKnown.ts`, `knownBatches` in `src/reader/podcasts.ts`): the
  newest 60 episodes with a transcript, five a request, to `POST /api/podcasts/known`, which reads the
  feed once and each transcript it hasn't scored. The server keeps each score until the deck's snapshot
  or its common-word setting changes (`deck_stamp`), for up to 2,000 episodes, so a list opened again
  costs nothing and a word learned since moves the number. It reads transcripts only: no Claude, no cost.
- **Easiest first** sorts by that score, the most known first, unscored episodes last (`viewEpisodes`).
- **Playlists' and channels' videos have no tag**: scoring one means reading its subtitles from YouTube
  first.

## Heard in the wild

Decided 18 December 2026, from the same mock: the words you started lately, met in a real video or
episode.

- **A word is new when its note's first card was first answered in the last 14 days** (`RECENT_DAYS`,
  as Your words counts it) and none of its studied cards was started earlier (`startedNotes`,
  `src/reader/heardWords.ts`). It's matched on the phone, so a word answered a minute ago counts: a
  word in the text whose spelling or dictionary form is the note's word or a form it lists
  (`heardWords`, over `lineWordIndex`). Names are skipped.
- **In Watch** (videos and episodes alike), those words have a gold underline (`WordView`'s `heard`,
  in theater too), and a card above the lines says "5 of your new words are in this episode" with a
  tile for each, its first time under it; a tap plays from there (`HeardWordsCard`). The tiles are one
  row that scrolls sideways (25 December 2026, the owner choosing from a mock): wrapped, twelve of them
  left room for one line of the text. A tapped one's
  popup adds "New in your deck. You started it 3 days ago." and the other times it comes up, each a tap
  away (`HeardWordNote`). The card is hidden with the text and while searching.
- **After Finished**, when any came up, a sheet lists them with their pronunciation, meaning and where
  they came up, and a button that plays the line where each first did (`HeardWordsSheet`). Done or
  Close leaves Watch, as Finished does without the sheet; with none, Finished leaves at once.
- **Hearing a word is never a rating**: nothing here schedules or writes a card, and the sheet says so.

## Downloading episodes

Decided 8 December 2026, the second of the four steps in "Playing an episode", from the same mock
(a followed show's Download new episodes, and a Downloads screen), with downloading in the
background as well as with Franki open (the owner's choice, over open-only, for a new build).

- **Any episode downloads by a touch and hold** (Download, Stop Downloading while it comes, Remove
  Download, which asks first), from its show's list, a prepared cover, Continue listening and
  Downloads. On cellular with Only on Wi-Fi on it asks first, with the size at about 1 MB a minute, as
  a lesson does. It comes from the show's own site, as playing does: no server and no cost.
- **Download new episodes**, in the ⋯ menu of a followed show's page, keeps its newest
  three not yet played (`KEEP_NEWEST`, `planShow` in `src/reader/episodeDownloads.ts`). An automatic
  download that drops out of the three is deleted, unless it's started and not finished; one made by a
  tap is never deleted by a show. Unfollowing a show turns it off; turning it off keeps what's there.
  The switch is this phone's own (downloads are), never the server's.
- **Downloads** (Listen's Podcasts page, and Settings, Reading and listening, Texts, videos and podcasts, Podcasts) shows the space
  used of Most space to use (500 MB to 5 GB, 1 GB at first), Only on Wi-Fi (on at first; for the
  automatic ones), Remove after playing (on at first: a day after an episode is finished), and the
  episodes kept. Once full, new episodes wait; a tap still downloads one.
- **Playing goes to the file when there is one**: Up Next (`playEpisode`'s `source`) and Watch
  (read as it starts). The queue keeps the show's address, never the file's,
  so a removed download just streams again.
- **The pass** (`runEpisodeDownloads`, `src/ui/reader/episodeDownloadRun.ts`) runs with Franki open at
  launch, on coming back, on joining Wi-Fi and when a show or a setting changes (`EpisodeAutoDownloads`),
  and with Franki closed as an iOS background task (`episodeBackgroundTask.ts`, expo-background-task),
  which iOS runs when it chooses, usually overnight on power and a network. The task is registered only
  while a show downloads its new ones and Read & Listen and Podcasts are on.
- **The background task reads everything with the phone locked**: the index and settings are files in
  the documents folder (`episode-downloads.json`, `episode-download-settings.json`, never the
  Keychain), the server's address is in `episode-background.json`, and the passphrase is re-saved
  readable after the first unlock since starting up (`allowPassphraseInBackground`) while a show
  downloads its new episodes. Without that the Keychain refuses it until the phone is unlocked.
- **iOS starts Franki for the task with no window**, and Expo starts JavaScript only for a window, so
  `plugins/withBackgroundStart.js` starts it when none comes, and `index.ts` defines the task. None of the
  app's screens or state load then. They must not: with the phone locked the app would read its Keychain
  settings as the defaults, find Podcasts off and unregister the task.

## Following channels and playlists

Decided 8 December 2026, the third of the four steps in "Playing an episode", from the same mock (a
channel's Videos and Playlists, Follow in its header, and a Following row of covers on Listen).

- **A channel's link opens the channel** (the `channel` route, `ChannelPage` in `VideoPages.tsx`): `youtube.com/@name`, `/channel/UC...`,
  `/c/name` or a bare `@name`, looked up to its channel (`resolveChannel`, YouTube's `navigation/resolve_url`)
  and shared to Franki too (`ShareViewController.isVideo`). It lists the newest videos from the channel's
  Videos tab (about 30, with their lengths; live streams and premieres yet to air are left out) and, on its
  Playlists tab, its playlists, each opening as a pasted playlist does. Its videos are listed as a playlist's
  (`VideoList.tsx`), so nothing is translated without its price shown. All of it is read by
  the phone (`youtubeChannel.ts`) through the same unofficial browse route as a playlist, since YouTube
  refuses the server; a failure is a `Refusal` saying so. Any video plays on Watch, prepared or not
  ("Playlists, channels and shows as pages"), in YouTube's player only, and the screen says it can't be
  downloaded or played locked.
- **Follow**, in the ⋯ menu of a channel's or a playlist's page, keeps it on the server (`video_follows`,
  `video_store.py`, up to `MAX_FOLLOWS` = 40), with the phone's copy (`video-follows.json`) for when the
  server can't be reached, as a show's is. The server can't reach YouTube, so the phone sends what it's
  called and its picture, and the language its videos are read in (the one picked on A video), which
  opening it uses again.
- **New videos are counted from the ids listed when it was last opened** (`seen`, up to 500), not from the
  newest one, since a playlist isn't in date order. A channel is counted from its public feed
  (`/feeds/videos.xml?channel_id=`, its newest 15, Shorts left out); a playlist from the playlist itself
  (`fetchPlaylist`, up to 300), since its feed lists only its first videos and a course adds new ones at
  the end. What YouTube lists is asked at most every half hour (`useFollowedVideos`). Opening one lists
  its new videos apart ("New since you last looked") and moves `seen` to what's listed now, the feed's
  ids included, so a video the feed lists and the Videos tab doesn't (a live stream) isn't counted again.
- **Listen's Videos page** heads with Following, a cover for each channel and playlist with its count of
  new videos ("2 new videos"); a tap opens its page (`/channel?id=UC...`, `/playlist?id=PL...`). A video
  watched to the end says Watched in a list (`/api/videos/shelf`'s `watched`, from the reading log).
- A followed channel or playlist can prepare its new videos without a tap ("Preparing automatically").
- **Marked watched or played from outside the app** (the MCP's `mark_videos_watched` and `mark_episodes_played`,
  `server/mcp/franki_mcp/media.py`; decided 19 December 2026, the owner: "mark videos in my Thai playlist as
  watched via the MCP"). The server keeps them in `media_marks` (`media_store.py`, `POST /api/marks`): a video by
  its YouTube id, an episode by its show's feed and guid, so it works for a video never prepared. The show has to be
  one that's followed (24 December 2026): the server fetches the feed, so its address is never one a tool's caller
  made up. A mark is never
  a reading, because a reading counts toward the reading log, its minutes, the level and the listening schedule,
  and a mark says nothing about time spent. The app reads them (`/api/videos/shelf`'s `marked`, `/api/podcasts/episodes`'
  `marked`) and lists them as Watched and Played, in the Watched, Not watched, Played and Not played filters and
  Hide watched, like Watch's Finished: a mark on this phone is the only one its swipe can take back. The phone's
  own marks (`watched-videos.json`) and episode places stay on the phone, so the MCP can't see them.
- **A video's release date** (19 December 2026, the owner: "add info about release date to the lists"). The phone
  reads the exact day from the same player response as the subtitles (`playerMicroformatRenderer.publishDate`,
  `publishedDay` in `youtubeCaptions.ts`) and sends it as `captions.published`; the server keeps it in
  `video_texts.published` (`video.published_day` drops anything that isn't a YYYY-MM-DD) and `/api/media` lists it.
  Only a video prepared after this has one: a playlist lists the ids it saw and YouTube's own wording ("3 years ago"),
  not a date, and reading each video's page to find one would be a request per video. An episode's date is its feed's
  (`published`), which the MCP reads when it lists a show's episodes or the prepared ones.

## Preparing automatically

Decided 8 December 2026, the last of the four steps in "Playing an episode", from the same mock (Prepare
new episodes for reading along on a followed show, and a monthly limit), with videos as well as episodes
(the owner's choice). It is the one exception to "the owner asks for each text": the switch on a show,
channel or playlist is the asking, for each new one.

- **The switch** (`useAutoPrepareSwitch`, Prepare new episodes or videos automatically) is in the ⋯ menu
  of a followed show's, channel's or playlist's page. It is the server's (`auto_sources`, `auto_store.py`), off at
  first; unfollowing turns it off. What's out when it's turned on is never prepared: a show's episodes in
  its feed then, read by the server, and a channel's or playlist's videos listed then (`there`, sent by
  the phone). Only what comes out after.
- **One limit a month for all of it** (`Settings.auto_prepare_usd`, $10 at first; $5, $10, $20 or $50 on
  Downloads, `AutoPrepareLimit`), counted by the study day's month (`study_month_start`), from the
  estimate shown before a tap prepares one and what Azure charged to transcribe (`auto_spent`). An item
  is prepared only when its estimate fits what's left; once one doesn't, the rest wait. A tap is never
  counted against it or stopped by it. Downloads says what's spent ("$3.20 spent in December").
- **Each new episode or video is decided on once** (`auto_considered`): prepared, left for the limit, or
  left with the reason (no subtitles in the language, too long). One left for the limit isn't tried
  again next month, so a new month doesn't start by spending its limit on a backlog; it can still be
  prepared by a tap. One already prepared by a tap counts as prepared and costs nothing. An episode a
  passing failure stopped (Azure busy or out of reach, a transcript's site down) isn't decided on yet:
  it's tried again after 1, 3, 8, 20 and 30 hours (`auto_retries`, `auto_store.RETRY_AFTER`), then left
  with the reason (22 December 2026; before, the first such failure left it for good). Azure taking
  over ten minutes to answer isn't tried again, since it may have been paid for.
- **Episodes are prepared by the server**, which reads each show's feed once an hour (`AutoPreparer.run_every`,
  started by the app's lifespan), at most three a show a pass (`PER_PASS`), so a season put out at once
  goes a few at a time. One with no transcript of its own is transcribed by Azure first when it's set
  up, as Transcribe does, inside the limit; without Azure it's left with that reason. Longer than two
  hours (`MAX_EPISODE_SECONDS`) it's left, as a tap would be. One whose feed doesn't say how long it is
  counts as the longest Azure takes (five hours, about $5) when the limit is checked, and is left with
  that reason when so long a one wouldn't fit (22 December 2026: counted as free, it went past any limit).
- **An episode is measured before Azure is asked to transcribe it** (24 December 2026), since Azure charges for
  the audio there is, and a feed or a file's own header can say it's shorter. The server reads the audio through
  with ffmpeg (`podcast.episode_measurer`; nothing is kept or decoded), and the length measured is what's checked
  against the two hours and the month's limit. One whose audio can't be read counts as the longest Azure takes,
  like one with no length. A site that's down is a passing failure. A tap on Transcribe isn't measured: it shows
  its price from the feed's length, and the person decides.
- **Videos are prepared from the phone while Franki is open**, since YouTube refuses the server: at
  launch and on coming back, at most every half hour (`runAutoVideos`, called by `EpisodeAutoDownloads`
  while Videos is on), the phone lists each channel and playlist set to (`listedNow`), asks the server
  which are new and how many there's room for (`/api/auto-prepare/new-videos`, at most three a source),
  reads their subtitles as a tap does, and sends them (`/api/auto-prepare/video`), where the limit is
  decided. A video with no subtitles in the language is sent as refused, so it isn't read again. Not in
  the background task: the switch's subtitle says new videos are prepared when Franki is next open.
- Nothing about it rates a card or writes to the collection; a prepared one goes on the shelf as a
  tapped one does.

## Playlists, channels and shows as pages

Decided 19 December 2026, the owner choosing from a mock ("Playlists should be their own page, not a
sheet, and the focus should be on having it be a nice, normal playlist watching experience first. You
should not HAVE to generate transcripts for every video"; podcasts in the same change; Shuffle kept;
swipe to select several "à la dundundun").

- **A playlist, a channel and a show are pages pushed on the stack** (the `playlist`, `channel` and `show`
  routes; `VideoPages.tsx`, `VideoList.tsx`, `ShowPage.tsx`), never inside the add sheet. A video's sheet
  (A video) and a podcast's (A podcast) only find one: picking it closes the sheet and pushes its page,
  since a full screen isn't reliably shown over a sheet. Listen's Following, Now Playing and
  `franki://podcast` open the pages directly.
- **Any video plays, prepared or not.** A tap on a row opens Watch with the video (`watchTarget`): a
  prepared one opens its text as before (`ReadWatch`), any other plays in YouTube's player
  (`WatchVideo.tsx`) with Up next under it. Reading along is optional, one video at a time: Read along
  (`ReadAlongCard.tsx`) checks its subtitles and shows how much you'd know and the price, and Prepare adds
  it. Once its lines are ready Watch switches to the text at the same second (`playerHtml`'s `start`), so
  watching isn't interrupted.
- **The playlist plays as a playlist.** Play starts at the first video not watched (`firstToPlay`), Shuffle
  plays the list in a shuffled order (`shuffledIds`, held with the list), and the queue holds every video
  but the archived (`watchQueue`), prepared or not, so the next one plays when one ends. The bar under
  Watch says where it is ("2 of 206").
- **An Up next card sits above the list** (`UpNextCard.tsx`, the owner's choice from a mock, 22 December
  2026): the video Play starts, Play and Shuffle, and the bar with "0 of 206 watched". On the card table (24
  December 2026, the owner, from a mock) the picture, name and count are over it (`MediaHeader.tsx`), with a
  channel's Videos and Playlists, and Sort, Filter, Hide watched and the list are on the sheet under it. A
  show's page has the same card with a round play button, no thumbnail and no Shuffle.
- **Selecting several** (`useRowSelection`, `SelectionBar.tsx`, `PaintSelection.tsx`, from dundundun's
  `RowSelection`): a swipe to the left on a row (a full swipe picks it at once), Select in the row's menu, or
  Select videos (episodes) in the header's ⋯ menu starts it. Each row then has a circle, a finger held on
  the circles' column and then dragged picks a run (`paintSelect.ts`; one that moves at once scrolls, the
  owner's choice, 22 December 2026, since claiming the touch as it landed made scrolls pick rows), and All
  in the header picks what the view shows. Both lists draw their rows as the end comes near
  (`useRenderWindow`), since a whole feed at once made starting to select slow. The
  bar acts on them all: a playlist's Watched, Archive, Read along and More (Mark as Unwatched, Unarchive); a
  show's Played, Archive, Download, Read along and More (Remove Download, Mark as Unplayed, Unarchive).
  Read along checks up to `MAX_BATCH` with the total price first, as before; episodes with no transcript
  are left out and the alert says so (one alone asks to transcribe it).
- **A page's header ⋯ menu** holds what used to be switches above the list: Follow or Stop following, and
  once followed Prepare new ones automatically and, for a show, Download new episodes; a playlist's also
  Open in YouTube.
- **A show's page leads with listening.** Resume (the episode in progress most recently) or Play (the
  first not played in the list's sort) under its cover (`showPlayFrom`) on its card, and each row's play button, as before.
- **Up next follows the list's sort** (the owner's request, 2 January 2027): on a show's page, and on a
  playlist or channel, where Watch and the video Today picks go through the list in that sort too
  (`videoOrder`). The filter and Hide watched only narrow what's listed.
- **An episode's row** (the owner's pick from a mock, 24 December 2026, in place of the one of 22 December): the
  name with its date and "% known" under it, and at the right a play button saying the length, the time left
  with the part played filled in, or Played (`playPill`, `EpisodeRow`). It has no ⋯ button: a touch and hold
  opens the menu, and so does VoiceOver's More. The price to transcribe is on the episode's page, not the row.

## The speaker's voice

Decided 28 November 2026, the owner choosing from a mock (a new field, over keeping the clip in
Source; the rest as recommended). A word added to the deck from a text keeps the line it was met in,
and the line as it was said (`src/reader/heardLine.ts`).

- **Source holds the line**, as the house style already writes it for a word met somewhere: the
  line with the tapped word in bold, its translation, and where it's from (a podcast's show and
  episode, a video's channel and title, a Read & Listen text's title), with a `source::` tag for a
  show or a channel (`heardTag`, spelled as the MCP's `source_tag`). Watch and the reader both send it,
  for a phrase selected in the reader too (the owner's choice), as one bold run, when it's within one
  line: one running across lines has no one line to keep.
- **SourceAudio holds the clip**, a field of its own added at the end of Omnilanguage with the MCP's
  `add_field` (the Audio field is the word's own recording). A note type without it keeps the line and
  no clip, and the note editor says so under Source. The Anki templates don't show it, so Anki and
  AnkiMobile don't play it on the back; Review's "From" box plays it from its speaker button, in place
  of the phone's voice (`RenderedCard.sourceAudioFile`).
- **The clip** (`/api/texts/{id}/lines/{line}/clip`, `routes/clips.py`): a podcast's line is cut from
  the episode on the show's own site by ffmpeg, which asks for the parts it needs rather than all of it
  (`podcast.episode_clipper`; an MP3 has no exact index, so one is read up to the line), from 150 ms before
  the line to 150 ms after, at most 20 seconds, leveled, and kept on disk. ffmpeg would follow a
  redirect anywhere, so it reads only from an address on the server itself (`relay.py`), which fetches
  each part it asks for through the same check as a feed. A Read & Listen text's line
  is its own recording. A video's line has none: YouTube's player doesn't let its sound be taken.
- **Fetched once the note is saved**, in the background, so nothing is fetched for a word that isn't
  (`useLineClip`, `keepLineClip`): Add to deck, a queued word opened from the queue, and Approve all
  alike. A word sent to the note queue carries where it was heard (`heard`, kept in `note_queue`), and
  the server puts its Source on the note Claude writes. A clip that can't be had leaves the line, with
  one alert. Saving a recording and a clip at once take turns (`audioEdits`), since each saves the
  whole note.

## Shadowing

Decided 28 November 2026, the owner choosing from a mock with each recommendation picked. Shadow in
Watch (`useShadowing.ts`, `ShadowPanel.tsx`, `src/reader/shadow.ts`): each line plays once and stops,
for the learner to say it back.

- **Tap to record**, Record yourself's own button: the microphone is on only while a take is made, so
  Bluetooth headphones keep their quality between takes. Line again replays it, Next line goes on, and
  a line's time plays that line. Loop line is off while it's on.
- **A podcast's line gets the pitch line**, the take over the speaker's (PitchLine), from the same
  clip as above, which Compare plays too. A video's line is compared by ear (Both: the line, then the
  take), since YouTube's player doesn't let its sound be read. The tone and accent checks stay on
  cards: a single word's can be read reliably, a sentence's not.
- **A line stops a little past its end** (250 ms), and only once the player has been seen inside it,
  so the position before a seek isn't taken for the line ending (`shadowTick`). Never a rating.

## Read a photo

Decided 28 November 2026, the owner choosing from a mock (Claude for the languages the phone can't
read, and a look-up first with Your texts as an option; the rest as recommended). A photo of a menu,
a sign or a page, taken or chosen on New text's A photo, or shared to Franki, read and shown with
every word tappable (`ReadPhoto.tsx`, the `read-photo` route, `src/reader/photoText.ts`).

- **Read on the phone** by Apple's Vision (`modules/text-recognition`, a local module: a rebuild),
  which hands back each piece of text with its box, put in reading order in TypeScript
  (`readingOrder`). Apple publishes no list of what it reads, so the app asks the phone
  (`photoLanguages`) and matches the language to it (`visionLanguage`). On iOS 18 it reads Thai,
  Japanese, Russian and the big Western European languages, but not Polish, Greek or Norwegian.
- **Claude for the rest**, off until Settings, Reading and listening, Texts, videos and podcasts, Photos turns it on, and asked
  each time with the price (`PHOTO_READ_USD`, about a cent): the photo, shrunk as a topic image is,
  goes to the server (`/api/photos/read`, `photo_text.py`) and on to Anthropic, isn't kept, and is
  capped at 30 a study day. The cost is recorded as "photo".
- **A look-up first**: the text, editable where it was misread (Fix the text), glossed through
  `/api/glosses` with nothing saved, each word tappable with the reader's popover and Add to deck,
  which keeps the line it was read in as Source (where it's from: the name given, else "A photo"; no
  clip, since a photo has no recording). **Add to Your texts** opens Your own text filled in with it
  (`prefill`), to be checked, translated and recorded like a pasted text.
- **Only the text is kept.** A shared photo is saved by the share extension at most 2048 pixels on
  its longer side (ImageIO, made upright), moved out of the App Group when taken
  (`shareInbox.take`), and deleted with its share when Read a photo is left.

## Books

Decided 28 November 2026, the owner choosing from a mock (sharing an EPUB to Franki too; the rest as
recommended). An EPUB read chapter by chapter (`src/reader/epub.ts`, `books.ts`, `ReadBook.tsx`,
`ReadBookAdd.tsx`, `routes/books.py`, `book_store.py`).

- **In from Files or the share sheet**: New text's A book, Your books' add tile, or an EPUB shared to
  Franki (the share extension takes one file and copies an EPUB into the App Group as `book`; any other
  file is refused saying what Franki reads).
- **Read on the phone**: the EPUB's spine in reading order, each chapter's text as paragraphs, titled
  from its table of contents (EPUB 3's nav, else EPUB 2's NCX), else its heading. Images, styles,
  scripts and ruby readings are left out, a document under 200 characters isn't a chapter, and one over
  150,000 is split at a paragraph. A book with DRM is refused saying so; one whose fonts are only
  obscured isn't DRM and reads.
- **Kept on the server** (`books`, `book_chapters`), up to 500 chapters and 4 million characters, so its
  chapters are counted against the deck there: the book page shows each chapter's share known and
  reading time, counted once a study day.
- **A chapter becomes texts only when opened**, after its price: Read only (translated and glossed) or
  Read and listen (recorded too). Its lines are split into parts as a pasted text's are, with no
  30,000-character cap, and it lands in Your texts as the book's chapter (`book_texts`). A chapter is
  read once all its texts are. Removing a book keeps the chapters already opened.
- **Read only is never recorded** (`Engine.silent`, with a video's and an episode's text): not when made,
  not when a line's audio is asked for, and not when voices change. That last check is new for video and
  podcast texts too, which a voice change used to record.

## Stories

Added on 12 November 2026 by the owner, with the shelf: an ongoing story in each language, whose
next episode is the top of the shelf.

- **Several stories run at once, one pinned to the top** (17 November 2026, by the owner: a new
  story used to retire the old one, for no reason anyone wrote down). A story (`stories`) is started
  from the + sheet or Stories, with an optional line about what it's about, and
  runs (`active`) until it's ended. Each language has one pinned story (`pinned`), the one the
  home's banner shows (`pinned_story`); a new story is pinned only when none is running, and ending
  the pinned one passes the pin to the newest running story. Stories (`GET /api/stories`) lists the
  language's stories, running then ended; a story's page pins, ends and continues it (`POST
  /api/stories/{id}/pin`, `/end`, `/continue`). An ended story's episodes stay on its page and in
  Reread's full list. **Spending:** each running story writes its next episode once its last one
  is read (the top-up goes through them all), so a story left unread writes nothing more and each has
  at most one episode waiting. Only the pinned story's episode is downloaded for offline. Play all
  never includes an episode (Shelf, Browse).
  **The next episode is started by the request that asks for it** (25 November 2026): the shelf,
  the Stories list and a story's page start a running story's missing episode before building their
  answer (`start_missing_episodes`), so the card says "Writing episode N" at once, not "isn't written
  yet" with the write begun after the answer. A `top_up` that arrives while another is running sets a
  flag and the running pass goes round once more, because the call that matters (the one after an
  episode is read) used to be dropped when it landed mid-pass, leaving nothing to write the episode
  until the shelf was next opened.
- **Continuity is carried in words, not in the conversation.** The first episode's request asks the
  model to invent two to four named characters and a place, and to return the story's name
  (`series`, in the text's language like a title, so the shelf card reads in the language being
  learned; a story named before this keeps its English name) and its cast and setting (`cast`) beside the text. Every episode returns one sentence
  about what happened in it (`recap`, on the text). Each later episode's request names the story,
  the cast, and the last 12 recaps (`STORY_RECAPS`), so the request stays short however long the
  story runs. All three fields are optional in the reply's schema and asked for only in a story's
  request.
- **A story's request lists the names the language's other stories use** (25 November 2026, by the
  owner: a second series reused the first one's protagonist). The model invents names with no
  view of the other series, so `engine._names_taken` gathers each other story's character names and
  cast sentence, running or ended, and `_taken_names` asks for names none of them has.
- **A later episode is told how the earlier ones spelled the names, and their titles** (25 November
  2026, the owner, after an audit of the Thai stories). The cast, recaps, ending and voices are all
  in English, so each episode spelled a name afresh: Mali as มะลิ and มาลี, Fai as ไฝ, ฝ้าย and ไฟ
  ("fire"). `generator.name_spellings` counts the spellings the earlier episodes' lines mark
  (`~name~`), and `_name_spellings` asks for a returning character's name exactly as most episodes
  wrote it. The latest `STORY_RECAPS` titles are sent too (`_earlier_titles`), since two episodes
  came out as แหวนสองวง. A title or series name written like a line (ทาง|ป่า) has its markup taken
  out (`parse_line`), and `store._clean_titles` cleans the ones kept before.
- **The last episode's ending is quoted too** (added 19 November 2026). A recap is one or two
  sentences, so it dropped small state: an episode ended with the cake still baking and the next
  opened with it burnt. The next request now also quotes the previous episode's last
  `STORY_ENDING_LINES` (3) lines in English (`StoryContext.ending`) and says not to contradict them.
- **An episode is a story-form text like any other**: the same coverage target, revision loop and
  stretch words, filed under the story's own hidden topic. The next one is written only once the
  last has been read, so at most one waits.
- **An episode ends on a choice** (added 13 November 2026). The same request asks for two or three
  `choices`: short options for what happens next, written like lines (`|` between words, English
  beside each) and counted in the text's coverage, so one with a word outside the deck is sent back
  like any other draft. Fewer than two is no choice, and the story carries on as before. They're
  stored on the episode (`choices`, and `chosen`, the index picked) and sent with it as segmented
  words. The app saves the pick when it's tapped (`POST /api/texts/{id}/choice`), which can change
  until the episode is read: reading is what writes the next episode, and its request then says
  "the reader chose X". No pick means no line saying so. A read episode refuses a new pick (409).
  Play all stops at an episode that has choices. Not built: a typed option of the reader's own.
  **Each option has to matter** (18 December 2026, from the texts audit): it's something a main
  character chooses to do about the moment the episode ends on, and costs or risks something the
  others don't. The reader stopped picking after episode 4 of a story whose options ignored the
  moment ("go to the park" while the teacher waited for an answer) or only fetched something
  ("look for an ATM" again).
- **Last time is shown in the story's language** (added 13 November 2026). The same request asks
  for `recap_line`: the recap as one line of the story's language, written like a line and counted
  in coverage like the choices, with its own English. It's stored beside the English `recap`
  (`recap_line`, `recap_english`), which stays what the next episode's request carries. The shelf
  sends it as words (`last_recap_line`), and the card shows them to tap, with the English behind
  Show English, hidden again each time the shelf is left. An episode written before it shows the
  English recap. The line must carry the recap's main event and who did it (16 November 2026):
  told it could be "simpler than the recap", the model kept filler and dropped the event ("the man
  knows where the temple is"), and the English shown is that line's own translation, so the card
  read as a worse recap than the one stored.

- **Seasons** (added 14 November 2026). Episodes of one story kept replaying the last one (the same
  characters doing the same thing with a new stranger), because the request only said "something new
  happens". A story now runs in seasons of `SEASON_EPISODES` (8) episodes, worked out from the episode
  number, so a season needs nothing stored but its plan. Every episode returns `plan` (in its
  shape since 18 December 2026, below; before that two or three sentences on where the season was
  heading and how its finale ends), kept on the story
  (`stories.plan`, replaced each episode, an episode that gives none leaves the last) and sent with
  the next request. The request says which episode of the season this is, that the next one is the
  finale, or that this one is the finale (resolve the main question, no cliffhanger, the choices
  being what the next season could be about). Since 25 November 2026 the finale is also asked to
  resolve it in a scene, whatever kind of question it is (a mystery, a romance, a contest): a
  season ended with its villain "gone far away" in one line of a police officer's. The ask says
  nothing about secrets or villains, since not every story has one. The episode after a finale opens a new season with the
  same cast and a new problem, and is sent the plan written for it (below), or none. Every episode's request also says to open in the
  new scene, not retell what happened or repeat a beat from the last episodes. A story that was
  already running has no plan until its next episode writes one.
  The shelf's story sends where the card's episode falls (`season`, `season_episode`, `season_length`),
  and the card shows it beside the story's name ("Episode 8 of 8 · Finale"); an older server
  sends none and the card keeps its running episode number.
  Every shelf text also sends `created_at` (when it was written, with its UTC offset). The story card
  showed it as "Released Nov 16" until the shelf's layout was simplified (17 November 2026, Shelf).
- **X-Ray** (added 19 November 2026, by the owner): who a series' characters are, as far as the
  episode being read. Every episode's reply carries `xray`, a list of `{name, fact}` for each named
  character it introduces or tells something new about (a fact is English, under twelve words, true
  as of that episode; it is `xray` because `characters` on a text already means the drawn dialogue
  speakers). The request lists what is already known ("Characters so far") and says not to repeat
  it. The story keeps one entry per character with each fact tagged by the episode that gave it
  (`stories.characters`, `xray.py`), so a card shown for episode N uses only facts up to N and gives
  nothing later away. A series already running has none until its next episode, whose request asks
  for every named character with `since`, the episode each first appeared in. `GET /api/texts/{id}`
  sends `xray` (each character's description, `first_episode` and whether they turn up in the text)
  and tags each name word that is one with `character`; matching allows an inflected name
  (`xray.matches`). A series' own page sends `xray` as of the last episode read. In the app a tap on
  a character's name shows their description in place of "A name", with See all characters; the
  reader's header has a Characters button opening the sheet (in this episode first, then earlier),
  and the series page lists them. Display only: nothing here rates or writes a card.
  **A character is kept under its Latin name, and the spellings its lines use are kept beside it**
  (3 December 2026, by the owner, after Thai names showed as "A name" because Mali never matched
  มะลิ). Each `xray` entry also carries `written`, the name as the lines write it (left out in a
  language in Latin letters), kept in the character's `spellings` (`xray.add_spelling`); `tag_names`
  matches a name word against the name and every spelling, and `visible` sends `written` so the
  sheet titles a character มะลิ with Mali beside it. The request shows the spellings already kept
  ("Mali (written มะลิ)"). A series saved before this has none, so once a run `Engine.fill_spellings`
  asks Claude (the cheap model, `xray_spellings.py`, `call_costs` feature `xray_spellings`) which
  name the lines mark is which character, and keeps an answer only if it is a name the lines mark.
- **A plan with a step for each episode, and characters who solve their own problems** (18 December
  2026, the owner, after an audit of the Thai series รักที่กรุงเทพ). Rewritten as two or three
  sentences each episode, the plan drifted: the season's question ("will James stay?") was answered
  in episode 5 and again in 7 and 8, money ran out in four episodes with nothing changing, and a debt
  and a mother's doubt were started and never heard of again. Ploy's mother handed James the job,
  the room and the meals. The plan (`_plan_ask`) now has four labeled parts: **Question** (the
  season's, open until the finale), **Wants** (each main character's want this season and what
  stands in the way), **Episodes** (a line for each of the season's 8, the told ones kept as they
  happened, later ones changed only by what happened or was chosen) and **Open threads**. A
  mid-season episode is told to write what its own line says (unless the reader chose otherwise),
  to move or close an open thread, and not to reopen a closed one. Every episode is also told that
  the main characters solve their problems by what they do or at a cost, never by being handed the
  answer, and that news comes in a scene rather than by phone (one call or message at most,
  `_STORY_RULES`). A story already running keeps its old plan until its next episode rewrites it in
  the new shape. Nothing stored changed: `stories.plan` holds the longer text.
- **A season planned before it starts** (18 December 2026, the owner: "a stronger model for
  planning seasons", after the audit of รักที่กรุงเทพ). Sonnet planned a season inside its first
  episode's request, beside the lines, recap, choices and glosses, at `STORY_EFFORT`. Now the
  episode that opens a season (a new story's first included) is preceded by one call to a stronger
  model (`season_plan.py`, `PLAN_MODEL` Opus 5.6 at effort high; Fable was more than a plan needs,
  the owner), told the story so
  far (cast, X-Ray facts, recaps, the last season's plan, the finale's last lines and the reader's
  choice) or what a new story is to be about, the genre and the names other stories use. It returns
  the plan's four parts as JSON, eight episode lines exactly, and `render` writes them in
  `_plan_ask`'s shape. The episode is then told to write the plan's line "1:" (and, for a new story,
  to use the characters it names; `StoryContext.planned`, `_planned`), and returns the plan as every
  episode does, so the episodes after it keep it up to date as before. What the plan cost is added to
  the episode's own (`texts.cost_usd`), a few cents a season rather than a new figure in
  `/api/costs`. A plan that fails is logged, its cost still counted, and the episode plans the season
  itself as before; one written for an episode that is then dropped is kept in memory by story and
  episode, so writing it again doesn't pay twice. A season already running keeps its plan: the
  planner first runs at the next season's start.

- **A story's place shows, lightly** (19 December 2026, the owner: "we don't have to be super strict
  about it", after รักที่กรุงเทพ ran 13 episodes in a market, a school and a house that could be
  anywhere). The season planner (`season_plan.py`) and every episode (`_STORY_RULES`) are told that
  when the title or what the story was asked to be about names a place or a world, it shows: a
  street, a landmark, how people get around, what they eat, a detail or two and not a tour. It is a
  nudge, not a check: nothing is counted or dropped for a missing place. A place's name is marked in
  tildes like a character's, so it stays out of the known-word target (the four-names limit applies).
  A season already planned keeps its plan, so a running story picks this up at its next season.
- **Each character keeps how they talk** (18 December 2026, the owner, after the texts audit of
  both Thai series). Ton called himself หนู in one episode and ผม in the next, the man in black
  switched between ฉัน and ผม, James between ผม and เรา, and children called adults คุณ. Each
  episode now returns `speech`, a short English line for each character who speaks and has none
  yet ("says ผม and ครับ; calls Ploy คุณ and her mother คุณแม่"), or whose way of talking the story
  changes (two people growing close). They are kept on the story (`stories.speech`, by name, a
  line listed again replacing the one kept; `cast.parse_speech`, `store.set_story_speech`) and sent
  with every later episode (`StoryContext.speech`, `_speech_ask`) to keep to. A story already
  running has none until its next episode. The audit's readout of a text (the MCP's
  `get_read_and_listen_text`) shows them. Thai's instructions also say how a child and an adult
  address each other (พี่, น้า, ลุง, ป้า, หนู; no ครับ or ค่ะ to a child) and that a speaker keeps
  the word they call themselves through a text, which covers dialogues too.
- **No phone-call endings** (18 December 2026, the same audit). Eight of that series' first eleven
  episodes ended on a phone ringing, the easiest "something heard" for a small vocabulary, and the
  request showed only how the one before ended. It now lists the last line of each of the latest
  `STORY_ENDINGS` (5) episodes (`StoryContext.endings`, `_earlier_endings`) and asks for a different
  kind of moment, and the choices' ask no longer offers "something heard" or "someone arriving" and
  rules out a phone ringing, a call or message, or an arrival.
- **Not the container plot** (added 14 November 2026). With a small vocabulary nearly every text was
  someone opening a box or drawer, finding something, and a stranger arriving to explain it. Every
  request, dialogues included, now says that plot is overused unless the topic is about it, and to
  give the people a want, a choice or a problem instead (`_PLOT_VARIETY`).
- **"Last time" above the text** (added 14 November 2026). The shelf card's recap is also shown at
  the top of the next episode in the reader (`last_time` on `GET /api/texts/{id}`: the previous
  episode's `recap` and `recap_line`), so the episode doesn't have to retell it. It's the shelf's
  `ReadRecap`: the line in the story's language to tap, its English behind Show English.
- **Story so far and Welcome back** (27 November 2026, by the owner, who found one line too little
  after a break). The English `recap` of every episode already told is sent as `so_far` (`recaps`,
  `away_days`, and `characters` as of the episode before, so nothing from the open one is given
  away): on the open episode (`GET /api/texts/{id}`) and on the series card (`GET /api/stories/{id}`,
  not the Stories list). It costs no request to Claude. The series page shows it as the **Story so far**
  card (`StorySoFar`: the latest three, All episodes for the rest), open by itself after a week away.
  An episode opened by hand after `WELCOME_BACK_DAYS` (7, `welcomeBack.ts`) days without finishing
  one opens on the **Welcome back** sheet (`WelcomeBack`: the recaps, who's who, Go to episode N,
  which only closes the sheet: nothing on it starts the audio) before it plays. Play all and a resumed text skip it. English only: a recap in the
  story's language for every episode would be a Claude call each. The threshold is not a setting.

## Topics

- Topics now sit behind the shelf, and the old topic routes (`/api/topics`, `/next`) stay for
  Review's "Read a text with these words", which asks for a text on the best-fitting idea written to
  practice the words just studied.
- **A text is written in the background, never inside a request.** Three attempts and the audio
  can take longer than an iPhone waits on one request, so `/next` answers 202 while a text is being
  written and the app asks again every few seconds. One write per topic at a time; a request that
  arrives while one is running waits for it rather than starting a second.
- **A failed write is reported once and then cools down.** The next request for that topic gets
  the reason (503 with a sentence). Asking again after that is a deliberate retry. The background
  top-up skips that topic for 30 minutes (`FAILURE_COOLDOWN`) and carries on with the others, so a
  topic that keeps missing the floor doesn't keep spending. Each topic reports its state (`ready`,
  `writing`, `failed`, `idle`) for the app to show.
- A text is stored as `pending` until its audio is made, then `ready`; one left pending by a
  restart is made ready at startup. A text whose every attempt was under 90% is stored as
  `dropped`, never served, so its cost is still on record; so is a first attempt Claude answered
  with nothing usable (a refusal, a cut-off, invalid JSON), as a dropped row with no text.
- A text leaves the queue once a reading is logged for it, rated or not, so the same text is never
  served twice. Only a `ready` text becomes `read`: a dropped or skipped one keeps its status, so
  the costs still count it as what it was.
- **Topic ideas**, so topics don't all have to be thought up. About 30 everyday situations
  (`server/reader/src/franki_reader/suggestions.py`), each with six Thai words it's likely to need, offered on
  the topics screen a few at a time (until the shelf, which now writes from them itself), ordered by how many of those words the deck knows: the best fit
  is most likely to clear the floor on the first try. The owner still picks (brief, principle 10).
  A fixed list rather than generated ideas, so offering them costs nothing. Tapping one adds it as a
  topic and opens it, so trying an idea doesn't start a queue of texts for it. Topics already added, or added and removed, aren't offered again.
- **Removing a topic** (press and hold it) hides it from the list and the background top-up. It's
  a flag on the row, not a delete, since its texts and readings point at it. Adding a topic with the
  same name brings it back, with any text it still had ready. 

## Your topics

A grammar page the owner asks for by typing a topic ("Serial verbs") that the fixed catalog
(`grammar_points.json`) doesn't have. Claude writes it in the background from the known words
(`grammar_topics.py`): a one-line `lead` (the card's headline), an `explanation` in the catalog's
format and 3 to 6 `examples`, each with its English and the `words` that show the structure. The
routes are `/api/grammar-topics` (not `/api/topics`, which are the reading topics). A page's status
is `writing`, `ready` or `failed`; a rewrite or new examples that fail leave the old page `ready`
with a `note` saying what happened, cleared by the next write that works.

- **Nothing is graded or scheduled.** There is no finder, no exposure count, no due date and no
  card; the server never touches Anki or FSRS for a page. A Situation may take a page as its
  `focus` (title and lead): the other person works the structure in and invites the learner to use
  it, never naming it, and the feedback notes say how the learner's lines used it.
- **Code verifies the vocabulary and the format, not the grammar.** An example is kept only if it
  has at most one word outside the known ones (the drills' check), no `|*~` or em dashes, its
  `words` in the line in order, and isn't a repeat. A failing example is dropped, never repaired;
  fewer than three left fails the write. Whether the explanation is right is Claude's word alone,
  so the app labels every page "Written by Claude".
- **Writes are asked for and capped.** Each write (a page, new examples, a rewrite) is counted when
  it starts, 10 in a study day across all pages (429 past that), and a language holds 30 pages
  (409 past that). Writes are costed in `grammar_topic_writes`, shown under `topics` in
  `/api/costs`, failed calls included. A title is one page per language, any case.

## Characters

A dialogue's speakers are shown as small drawn characters instead of the A and B badges (12 November 2026).

- **The model picks, the app draws.** Each text's draft has `characters` beside `genders`: for A and B, one of the keys in `server/reader/src/franki_reader/characters.py` (parent, grandparent, child, friend, waiter, shopkeeper, doctor, teacher, traveler, person), or "none" in a story. The key is stored with the text (`texts.characters`) and sent with its `genders`. An unknown key is dropped, not retried: the speaker shows the badge.
- **The gender picks the version.** A parent is a father or a mother, from `genders`, so there are 20 drawings from 10 keys and no key says a gender.
- **Two alike.** When A and B share a character and a gender, B is drawn with other hair (or glasses, under a cap), in B's own color.
- **Drawn in code, from the theme.** `src/reader/characters.ts` is a list of shapes naming tones; `ReadSpeaker.tsx` paints them in the speaker's colors (gold for A, green for B) with `react-native-svg`, so dark mode needs no second set. `test_characters.py` checks the app draws every key the server can pick.
- **Speakers are named** (13 November 2026). `roles` holds each speaker's first name in Latin letters, with a job first where the situation gives one ("Waiter Luc"); a friend or relative is only a name. Texts written before this keep roles like "Friend". The reader lists them in a card headed "In this text" above the lines, apart from the dialogue.
- **Older texts keep the badges.** A text with no characters, or a speaker with no gender, shows A or B as before. Texts already written are not redrawn.

## Aspect pairs

Russian and Polish verbs come in aspect pairs, and the deck keeps each pair as **two notes, one per
verb**: tagged `perfective` or `imperfective`, each with `AspectPartner` holding the other. Separate
notes because each aspect is learned and forgotten on its own (FSRS schedules them separately, and a
word counts as known only when its own note is studied), and because some verbs have one aspect only.
Drilling a pair together is the practice layer's job (`AspectPartner` is a form in the forms drill),
never a shared card.

Add to deck keeps the pair linked both ways, whichever half is added first (30 November 2026, the owner: a Polish verb tapped in the reader opened the note editor, which they never fill in by hand):

- **A Russian or Polish verb goes through the note queue like any word.** Claude writes `AspectPartner` (Polish had no such extra until then) and the verb's `aspect` in the same call as the rest of the note (`note_queue.py`, `aspect_of`); the aspect isn't a field, so it is kept on the queued row (`note_queue.aspect`) and becomes the `perfective` or `imperfective` tag when the note opens or is approved (`reviewTarget`, `aspectTagOf`). Nothing checks either against Wiktionary; the editor shows the partner for the owner to check, and Approve all saves it as written, as every other field.
- **After the verb is saved, from the editor or Approve all**, `usePairFollowUps` runs `pairFollowUp` over the saved verbs and offers two things, each one alert for the batch: queue the partners the deck lacks (Claude writes their notes for review, with their own `AspectPartner` pointing back), and link back a partner already in the deck whose `AspectPartner` is empty. A partner that lists some other verb is left as it is. Declining adds nothing.
- **Only when the queue can't take the word** (no Claude key on the server, or no Read & Listen language), Add opens the editor, and then `POST /api/aspect-pair` (`aspect.py`, one cheap Claude call, made only then) fills `AspectPartner` and the tag in, as before, and `useAddMinedWord` makes the offer after the save. A failed lookup opens the editor without a suggestion.

The call's cost goes in `call_costs` (feature `aspect`) and is not yet in `/api/costs`.

## Server API

Every `/api` route needs the passphrase as `Authorization: Bearer <passphrase>`; with no
passphrase set, they all refuse. The server reads it as `APP_PASSPHRASE`, which
`server/docker-compose.yml` fills from `READER_PASSPHRASE` in `server/.env`. `/health` is open.
Through Caddy, every route is under `/reader` (`/reader/api/topics`, `/reader/health`). The routes
are listed at the top of `server/reader/src/franki_reader/app.py`.

- A text comes back already split into words by the server, each with its status (known, partial,
  unknown, or none for punctuation), its gloss and whether it's a stretch word. The app never
  segments Thai itself.
- When something isn't set up yet (no API key, no word list), the route answers 503 with a sentence
  the app can show as is.
- The production app is built by `uvicorn --factory franki_reader.app:production_app`, so importing the
  module opens no database.
- **What Claude wrote is reviewed through `/api/audit/*`, never through the app's own routes**
  (28 November 2026, the owner: everything stored that Claude writes should be readable by the MCP).
  The audit routes cover texts of any status (dropped drafts and skipped texts included) with every
  answer asked about their lines, audio lessons with their script and marks, grammar pages (Your
  topics and the points' lessons), and the practice caches (drills, sentences, the vocabulary check,
  meanings). They only read, because the app's routes for the same things don't:
  `GET /api/grammar/{id}/lesson` writes a lesson that's missing and records its examples, and
  `GET /api/lessons` listens to old lessons for their pauses. `audit.py` holds them; the MCP's
  `reader.py` has a tool for each. A dropped draft says why it was dropped (`texts.dropped_for`:
  below the floor, over the ceiling, no usable answer and its reason, or the problems its last
  attempt still had; one dropped earlier says what its row still shows), a text carries its own
  `meanings`, and a lesson's script names each native line's voice (`gender`). What the phone alone keeps (crams, Situations' conversations,
  Ask Claude about a card) and what nobody keeps (the production checks, Fix with Claude) stay out
  of reach.

## Status

`GET /api/status` (12 November 2026) is for another app, not Franki: dundundun's "Franki" task
(fdsimms/flashcards#79). It says what's due in Anki now and whether a Read & Listen text is waiting
in the current language, with when one was last read to the end. What's been added since is below, and
`server/README.md` lists all of it for whoever gives out the key: add to that list with the answer.

- **Every language** (`read_and_listen_languages`, 17 November 2026): each language the app can show,
  with `waiting` (often 0) and `last_read_at`, so dundundun can make one task per language and
  choose which get one today (its Settings, Franki). `read_and_listen` stays as the current
  language's entry, for a build of dundundun from before this.
- **Today's languages** (`read_and_listen_today`, 19 November 2026): which languages get a reading
  task today, chosen here and not by the other app (`read_plan.py`), since which language to read
  next depends on what has been read. Each language is Every day, Rotate or Off (Settings, Daily
  reading tasks: `daily_tasks`, `daily_rotate_count`; a language not set rotates). Every day
  languages are always listed. Rotating languages take turns, the one read least
  recently first, once one has been read before or has a text waiting (1 December 2026, the owner:
  a text takes seconds to write, so the task doesn't wait for one; it opens the shelf's way to ask for
  one, and a language nobody has started isn't picked first just for never having been read); one never read goes before any that was, and of those the one with most texts
  waiting (a name order sent German first for two days running, the day dundundun decided this
  itself). A rotating language read to the end today counts as a turn. The picks are kept for the
  study day (`meta.read_plan`), so the list doesn't change as texts are read and written. `done` is
  whether a text in it was read to the end since the study day began. A language being maintained
  (Settings, Languages; 22 December 2026) gets no task, as if it were Off, and keeps its own choice for
  when it's being learned again: Today's plan brings it an easy text every two weeks instead. The server
  reads that from the collection (`status.maintained_languages`), and each language's entry says it in
  `maintaining`. dundundun shows one task for
  each entry and chooses nothing. The choices are in Settings, Reading and listening, Daily reading tasks
  (`ReadDailyTasks`, `src/reader/dailyTasks.ts`): a menu per language and a stepper for the count.
- **Its own key.** It opens with the passphrase or with `STATUS_TOKEN` (`READER_STATUS_TOKEN` in
  `server/.env`), a key that opens this route and nothing else, so the other app never holds the
  passphrase that writes texts and spends on Claude and Azure.
- **Anki's own counts** (`status.py`): it syncs, then reads `deck_due_tree`, the numbers Anki's deck
  list shows, review limits included, never a lookalike of the queue. Every deck with something due
  is listed by its full name, and the totals are the top-level decks'. Learning cards coming due
  later in the study day are listed by when, so the other app can place a task ahead without asking
  again. **New cards are left out**: Franki's progress gate is Franki's own, so Anki's new count can
  differ from the one Franki shows. Reviews and learning cards count the same in both.
- **Study time** (`study_days`): the last 7 study days, each with the cards answered on it on every
  device and the time Anki logged for them (the review log's `time`, capped by each preset's
  maximum answer seconds), and the seconds spent in Read & Listen (`readings.seconds`), every
  language, plus reading alone split by language (`reading_seconds_by_language`), so a per-language
  task can count its own language's reading. Listening isn't reading (the owner's choice, 31
  December 2026): the split leaves out what played with the words hidden, and videos and podcasts
  played. A study day is the 24 hours before a cutoff, as Anki's own statistics count them.
- **Franki's own counts** (`franki`): Anki can't count new cards the way Franki does, so the app
  sends its deck list's totals (`deckListTotals`, the header's numbers) after each recount while
  its "Share today's counts and crams" setting is on (`useCountsReport`, off by default), to
  `PUT /api/franki-counts` with the passphrase. Status shows the last report only when it was
  made since today's study day began; an older one says nothing about today.
- **WaniKani for dundundun** (`franki_wanikani`, 17 December 2026): dundundun has no connection to WaniKani of its own. Under the same setting
  the app sends WaniKani as its row counts it (`waniKaniReport`, `useWaniKaniReport`): reviews up now and coming, lessons available and started today,
  and the items at Apprentice, with words handed off at Guru, radicals past Guru and skipped words already left out (WaniKani's own summary
  still lists a handed-off word until Franki's answer credits it). It goes to `PUT /api/franki-wanikani` each time the stats are read, and status
  returns it whatever day it was sent, with `reported_at`, for dundundun to judge how old it is.
- **Franki's crams** (`franki_crams`): crams are in the Anki collection, which this server doesn't read, so under the same setting the
  app sends every cram not yet finished, and one finished today (`cramsReport`, `useCramsReport`),
  to `PUT /api/franki-crams`, each with its name, day, when its day ends, when it was last
  practiced, when it was finished and its step for the day (`next_step`: what its Next card asks for,
  `cramNextStep`, with the study day it was worked out for; the report is sent again when a new study day
  begins). Each report replaces the last, and turning the setting off,
  or signing out of Read & Listen, sends an empty list. Status shows the last report whatever day it was made (crams change only
  while Franki is open), and `null` before the first, which dundundun reads as "not known" rather
  than "none". dundundun writes a task each day one runs that says that step (Practice, Listen, Rehearse, Plan, Start
  the lesson; done once the step is "done"), and a check-off task once its day is over, mirroring Franki's
  own Today cards. Without a step for the day (an app built before it), the task is a plain practice one.
- **It only reads**, under the same lock and the same 45-second limit as the lexicon
  (`due_with_timeout`), and a read leaves nothing to send (`tests/test_collection.py`). It writes no
  texts: a shelf that's empty says `waiting: 0`.

## Audio

- **What a screen says aloud** (25 December 2026, the owner, from How it sounds: "Should we just use azure
  recordings in more places, like here?"). A word or line no card has a recording of is said in the Azure voice
  chosen for its language in Settings, Voices, recorded the first time and kept on the phone
  (`useRecordedVoice`, over `drillClips.ts`): Practice's answers, the grammar and forms drills, crams, the weekly
  test, a journal entry's corrections and a card's example sentence. The phone's voice says it instead where the
  language has no Azure voice, Read & Listen is off, or the recording takes over 2.5 seconds, so a play button always plays.
  - **How it sounds' words are recorded when the guide opens**, all of the language's (`guideWords`, about 40), and
    kept where iOS doesn't clear them, so the guide works offline. The IPA sheet records only the sounds tapped.
  - **An answer is recorded while its question shows** (`useAnswerReady`, after half a second), so Show answer
    doesn't wait. A clock or calendar being explored isn't.
  - **A journal entry is said a sentence at a time**: the server takes 500 characters a recording, an entry has up to 2,000.
  - **The latest sound asked for is the one that plays** (`soundTurn.ts`): a line waiting for its recording gives way
    to a word tapped meanwhile.
  - **Left on the phone's voice:** a word tapped in a text with no recording (most are tapped once, and waiting would
    hold up reading), and Situations' live replies, which have their own switch.
- **Speakers are read in a voice of their gender.** The model says in `genders` whether A and B are
  a man or a woman (`male` or `female`; `none` in a story), and varies it from text to text: a man
  and a woman, two men or two women. The text is stored with it (`texts.genders`), and
  `gender.voice_for` picks each speaker's voice: A uses the first voice of their gender, and B the
  same unless A is the same gender, when B uses the second. A story's narrator is read in the
  man's voice, and its characters in voices of their own (below). A text from before this has no genders and is read as it was recorded, A a man and
  B a woman.
- **Story characters have voices of their own** (15 November 2026). A story episode is still told by
  the narrator (speaker `N`, the man's voice), but what a character says aloud goes in the language's
  quotation marks inside the narrator's line, and the model names who says each one (`quotes` on the
  line, in order) and, once for each new character, `speakers`: name, `male` or `female`, and
  `child`, `adult` or `elder`. Only episodes are asked (`request.story`); the system prompt is
  untouched, so its cache is shared. Code does the rest (`cast.py`):
  - `quote_spans` finds the quotations in a line (« », " ", „ " , 「 」 and a straight "); a mark
    never closed starts nothing. A line whose names don't match its quotations in number, or that
    names someone not in `speakers`, goes back for revision like a vocabulary miss. A text whose
    attributions never fit is kept as the closest attempt, its unnamed quotations read by the narrator.
  - **Quotations are punctuated the way the language's own books do it, by code** (`typography.py`,
    24 December 2026, widening the period rule of 18 December). The model writes them the English way
    now and then in every language, and each has one right form, so `written` puts it right when a
    draft is read, in the lines, the choices and the recap line, rather than sending it back for
    another draft. A sentence's period goes after the closing mark in Russian, Spanish and Polish
    («Иду домой».); in other languages that depends on whether the quotation is a whole sentence, so
    it's left as written. The comma before "she said" goes after the mark everywhere but in English
    («Jeg er her», sier hun). Russian and Polish get their dash before who said it («Иду», — говорит
    Аня. „Idę” – mówi Ania.), only after a quotation ending on a mark or a comma, so a name in
    quotation marks («Метро» закрыто) gets none. A question or exclamation mark, or an ellipsis, stays
    inside. A period left on its own after the mark is read with the quotation (`_join_unspoken`).
  - **French has its spaces** (`french_spaces`, 25 December 2026, the owner, after the audit): a non-breaking one
    inside « » and before a colon, a narrow one before ! ? and ;, put in by code in the lines, choices, recap line,
    titles and the check's questions. `_join` keeps them where it closes up ordinary spaces, the app never breaks a
    line at one (`wrapGroups`) and draws the narrow one narrower, and the voice isn't sent them (`_MARK_SPACES`), so
    a line sounds as it did. Texts written before this keep the marks as they were.
  - **In Thai a verb of saying takes ว่า before the quotation** (ถามแม่ว่า “...”; `with_that`). None
    of the 43 in the six latest Thai episodes had it, which reads as notes for a script. The prompt
    asks for it, and for ถาม before a question where the model wrote พูด. Right after a
    quotation nothing introduced, the verb belongs to that one (“ทำไมล่ะคะ” พลอยถาม “...”), so nothing is
    added: there it would hand one character the other's words.
  - **Each language's marks are named in the request** (`QUOTATION_MARKS`), not "the usual pair", which got « »
    in Thai. Thai's « » become “ ” in code.
  - `assign` gives each new character a voice and a pitch no one else in the story has, from the
    language's voices for their gender (the four slots, as chosen in the app): first an unused
    voice at the pitch their age asks for (child +8%, adult 0, elder -8%), then the same voices
    a step higher or lower (`PITCH_STEPS`), and once all are used the least used. The narrator's
    voice and pitch are taken from the start. A pitch step doesn't make two adults of one gender
    sound like different people; another voice does, so a language with one voice of a gender
    (Russian's man, Thai's) runs out sooner, and a Multilingual voice chosen in a slot is the way
    to add one.
  - **The voice for each kind of character is chosen in the app** (15 November 2026, Read &
    Listen's voices, Story characters). The kinds are a man, woman, boy, girl, older man and older
    woman (`cast.CAST_TYPES`, a gender and an age), each with a voice and a pitch from -30% to +35%,
    kept per language in the `cast` setting (`PATCH /api/settings`; null puts a kind back). A kind
    with none chosen has what `assign` would give it (`cast.presets`), which `GET /api/settings`
    sends, so the app shows what's used. `assign` tries a kind's chosen voice and pitch first, and
    a second character of the same kind gets the next combination nobody has, as before. The
    screens are `ReadCast` (the six kinds, a sample on each, a scene, Reset to defaults) and
    `ReadCastKind` (the voices of the kind's gender, and a pitch in steps of 2% that is saved and
    played once the taps settle). A change applies to characters given a voice afterwards, never to
    one already in a story.
  - **Audition** (`ReadCastAudition`, opened from a kind's screen): one line played in each voice of
    the kind's gender (or only the Multilingual ones) at one pitch, to compare voices without saving
    each. Tapping a voice plays and checks it, the pitch buttons replay it, and "Use" saves the
    checked voice and pitch for the kind. It uses `/api/cast/sample` and the same cached samples as
    the kind's screen, so the server needed nothing new.
  - **Hearing a choice**: `POST /api/cast/sample` speaks a line (`cast_samples.sample_line`; in Thai a
    man's has ครับ) in a voice at a pitch, and `POST /api/cast/scene` reads a short scene, the
    narrator, then a girl, then a woman, in the voices a story would give them now, as one
    recording in several voices. The scene is the first real use of that request, so it is also
    the quickest way to find out whether Azure takes it. Both are counted as recordings in
    `/api/costs`. The app keeps each answer in the cache folder under the voices and pitches in it.
    Not built: showing the scene's text in the app (it's the server's, in `cast_samples.SCENES`).
  - **A character's voice is kept for good** (`stories.voices`, set when the episode is saved,
    before its audio): the stored voice name and pitch, not the slot, so changing the voices
    chosen in the app, or `assign`'s rules, never changes how a character in the story sounds. A
    later episode's request lists the characters who have a voice (name, gender, age) and asks
    only for new ones; a name told again, or in another case, is not given a second voice. A new
    story has its own cast, and a story that was running before this has none until its next
    episode lists its speakers. Not built: renaming or merging characters, or changing one's voice.
  - **One recording per line still.** A line with a character's quotation is cut into the narrator's
    parts and the characters' (`cast.line_parts`, which always join back to the spoken text, so the
    word timings match) and sent as one SSML document with a `<voice>` element for each
    (`franki_speech.ssml_parts`, `SpeechClient.speak_parts`). The pitch is `<prosody pitch>` inside
    it. Unchecked against a live key, like the rest of the Azure calls: if Azure refuses
    several voices in one request, or the SDK's word boundaries stop at the first, look there
    first. If Azure refuses it, the line is recorded whole in the narrator's voice rather than left
    silent (logged). A line with no character in it is spoken as before.
  - In Thai a quotation is checked against its speaker's gender as a dialogue's lines are
    (`gender.quote_gender_problems`), and a draft that fails it is never kept.
- **Thai's lines are checked against it in code** (`gender.gender_problems`): a man's line with
  ค่ะ, คะ or ดิฉัน, or a woman's with ครับ or ผม, goes back to the model with the line named, like the
  vocabulary check. ฉัน alone isn't checked (men say it too), and ผม counts only as a whole word,
  since it also means "hair". A man's line with both ฉัน and ครับ goes back to be rewritten with
  ผม (`gender.polite_i_problems`, 28 November 2026, the owner), but isn't a reason to drop a draft.
  A line with ค่ะ after ไหม, หรือเปล่า, เหรอ, นะ, สิ or ล่ะ, or before a question mark, goes back to
  be rewritten with คะ the same way (`gender.kha_problems`, 2 December 2026, the owner, after an
  audit of the Thai series found นะค่ะ and ไปสิค่ะ). It reads the model's `|` words, so ชนะ ("to
  win") isn't taken for นะ, and lists particles only, not question words, since ไม่มีอะไรค่ะ is a
  statement. A missing classifier (แหวนนั้น for แหวนวงนั้น) was considered and not checked: noun
  plus นี้ or นั้น with no classifier is ordinary spoken Thai (ร้านนี้), so a check would flag
  correct lines. So that ครับ ending one sentence and ผม starting the next count as two known words, the segmenter
  always splits ครับผม ("yes, sir" to newmm) into them (`coverage._TWO_WORDS`). A draft that fails is never kept, however good its coverage: if every attempt
  fails, the text is stored as dropped. The other languages mark gender in verb endings and
  adjectives, which code can't check reliably, so they rest on the prompt.
- **Voices**: four slots per language (`male`, `male2`, `female`, `female2`), defaults in
  `languages.py`. Thai's man's and woman's defaults can be set with `AZURE_VOICE_MALE` and
  `AZURE_VOICE_FEMALE` in `server/.env`. A language with no second voice of a gender (no second
  man in Thai, Russian, Greek, Polish or Norwegian; no second woman in Greek) reads two speakers
  of that gender in the same voice until one is chosen. Azure's newer Dragon and MAI voices are
  offered in the picker, but none is a default, as they haven't been tried through this client.
  The people in Situations have voices beyond these four ("Everyone has a voice of their own", above), some of them MAI.
  Azure's Multilingual voices (en-US-AvaMultilingualNeural) are listed under one locale but read
  any language, so `GET /api/voices` adds them after a language's own voices and the settings
  accept them for any language (`franki_speech.is_multilingual`); every other voice still has to
  speak the language. This is how Greek, which has one standard voice of each gender, gets second
  voices. The speech request's `xml:lang` stays the voice's own locale (en-US), and since 13
  November 2026 a Multilingual voice is told the text's language with SSML's `<lang xml:lang>`
  (`franki_speech.ssml`; the language's locale is `Language.locale`, its default voices'), since
  left to itself it guesses the language from the text and a short line, or Japanese in kanji
  alone, can read as another. The Thai pause and pronunciation fixes follow the text's language,
  so a Multilingual voice reading Thai gets them too. The `<lang>` form follows Microsoft's SSML
  docs as known, unchecked against a live key; texts recorded before keep their audio until
  they're re-recorded (a voice change).
  Since 12 November 2026 each slot can be chosen in the app (Read & Listen's settings, from
  `GET /api/voices`, filtered to the slot's gender by `voiceSlots.ts`; `PATCH /api/settings`
  refuses a voice of the other gender), stored in the `voices` setting over those defaults. A
  change re-records the texts waiting to be read, and a text already read keeps its audio. Voices
  chosen for speakers A and B before genders were recorded aren't carried over: nothing said which
  gender they were.
- The same server also speaks a card's word for the app (`POST /api/speech`,
  Settings > Voices in Franki), which keeps the MP3 in the note, so each recording is asked for
  once. The app sends the note's language (`speechLangFor`, th-TH) with it, for a Multilingual
  voice; an app from before that leaves it out, and the voice guesses as it did. With `words`, the
  line's words in order, the answer also says where each is in the recording (`X-Word-Times`, in
  milliseconds), for the words under a pitch line. Its characters
  count under `recordings` in `/api/costs` (Logging). Azure is called through the client shared
  with the MCP (`server/speech`, `franki_speech`, since 12 November 2026), whose docstring says
  which parts of the API were checked; the first real call is the check for the rest.
- In Thai, each space between clauses becomes a 60 ms SSML `<break>` (`THAI_PAUSE` in
  `franki_speech`), since a voice may not pause at a bare space. It applies to the MCP's
  `add_tts_audio` too. A space before a conjunction that opens a clause (แต่, และ, หรือ, เพราะ, ถ้า, แล้ว, เมื่อ) gets no
  break and is dropped, so the voice says it straight on from the clause before (a break there made
  the voice end the clause and sound halting); after `?` or `!` it keeps its break. Audio already
  cached keeps its old pauses until it's re-recorded.
- Each new line's recording has the silence Azure leaves at its end cut down to 0.12 s
  (`trim_trailing_silence`, ffmpeg; `tts.trimmed`), so lines don't play with a long gap between them in any
  language. Only the end is cut, so word times stay right. Where ffmpeg fails the line is kept as
  recorded. Audio already cached keeps its gaps until its text's audio is dropped and re-recorded.
- Each line is spoken once at normal speed and cached as an MP3 on the volume
  (`READER_AUDIO_DIR/<text>/<line>.mp3`). A new text gets its audio before it counts as ready; a line
  with no audio yet is made when it's first asked for, which covers texts written before the Azure
  key was set. An Azure failure leaves that line silent and never blocks the text.
- **The word being spoken is lit as a line plays** (since 13 November 2026). Each line is recorded
  through Azure's Speech SDK (`SpeechClient.speak`), which reports when each word starts and ends;
  the REST API it was recorded with before gives audio only. The timings are kept beside the MP3
  (`<line>.json`), and the server matches Azure's words to the line's own (`timing.py`) each time a
  line is served. In Thai Azure reports a whole run of text between spaces as one word, so until 19
  November 2026 every word in a run lit up at once; now each of Azure's words has its time shared
  out over its letters (not Thai's vowel and tone marks), and a word here takes the share its
  letters account for, so a run lights up a word at a time. It's an estimate within the run, as
  Azure gives no finer time, and since the raw timings are what's cached it applied to every text
  already recorded. Each word goes to the app with its `time`; the
  app reads the player's position every 50 ms while a timed line plays (`useSpokenWords`) and fills
  the word's background (`spoken` in the theme), chosen over fading the rest of the line or a
  karaoke-style "read so far". A word stays lit through the pause after it. It's on unless turned
  off in Read & Listen's settings (Listening, `followWords` in `src/reader/prefs.ts`). Where the SDK can't be
  used (a custom `AZURE_SPEECH_ENDPOINT`, the SDK not loading, Azure unreachable over its
  connection) the line is recorded through REST as before, with no timings, and plays unlit. The
  texts waiting to be read when this came in are re-recorded with timings once
  (`Engine.time_waiting_texts`, on the first top-up, behind the `waiting_texts_timed` flag), as the
  owner chose; texts already read keep their audio and play unlit. A slow recording has its own
  timings (below), since slower speech is longer.
- **Speed is Slow or Normal (15 November 2026).** Before this it was four speeds, 0.7x to 1.0x, which
  the player made by stretching the one recording; that sounded robotic. Slow is now a second
  recording of the line, spoken by Azure at `tts.SLOW_RATE` (0.65, SSML prosody -35%; it was 0.8 until 18 November 2026, and the slow recordings made at 0.8 were dropped once, `Engine.drop_old_slow_audio`), kept beside
  the normal one (`<line>.slow.mp3`, `<line>.slow.json`; `AudioCache`) and made the first time the
  line is played slowly, so a line never played slowly costs nothing extra. It is billed as a
  recording of its own (`audio_chars`). `GET .../lines/{n}/audio?speed=slow` serves it, and
  `GET .../lines/{n}/slow` records it and returns its word times, which the reader fetches before
  a slow line plays so the words light up in time (`Reader.startLine`; the text's own words keep the
  normal recording's times). If recording it fails, the reader plays the normal recording stretched
  to 0.65 as before. Slow is offered per language (`slowLanguages` in `src/reader/prefs.ts`, Settings, Reading and
  listening, Slow speed; every language but Spanish and French to begin with): a language without it
  plays at normal speed everywhere and the player shows no speed control (`speedFor`, `hasSlow`).
  Choosing the other speed while a line plays starts the line again. A speed saved
  below 1 is Slow (`toRate`). Re-recording a text for new voices drops its slow lines too. Situations'
  clips are covered under Situations' voices below. The other screens that play a line (the check) ask for the slow
  recording too. "Play" runs the dialogue line by line; each line has its own
  replay button. Playback continues with the ringer on silent and the screen locked; the player
  keeps the audio session active between lines, or iOS could suspend the app in the gap. A line
  whose audio fails to load is skipped with a note. Thai plays over other audio (a podcast keeps
  going), as the owner chose.
- The app fetches audio itself, with the passphrase in the request's headers.
- The microphone is used only by Record yourself (below, under Repeat line); a take stays on the phone.

## Up Next

Decided 19 November 2026, the owner's request ("an audio queue with what you'd expect from a podcast or
music app"), from a mock: one queue of texts and audio lessons, played through on the shared player.

- **What it holds: texts, audio lessons and podcast episodes** (episodes since 8 December 2026, "Playing
  an episode" below). A
  deck's card audio was left for later (it would be a listening mode of its own). The rules are
  `src/reader/audioQueue.ts` (pure, tested); `src/ui/useAudioQueue.tsx` keeps the queue in the
  documents folder (`audio-queue.json`) and drives the player through `attachQueue`
  (`useReaderPlayer.tsx`), which tells it when a screen hands something over, when an item plays to
  its end, and where playing stopped short.
- **Adding**: touch and hold a shelf text (beside its Remove), a Reread text, a ready lesson, an
  episode on a story's page (one read before, or the one waiting, `episodeItem`) or a Hear again
  cover (beside its Not now) for Play Now, Play Next or Play Later (issue #487, which this queue
  answers: it sits beside Play all, is kept on the phone, and logs as below). The story banner's
  own episode is queued from that story's page, the banner having only buttons. Play Now puts what was playing back at the top of Up Next with
  its place kept, as a podcast app does. Closing the reader on Play all, or leaving a lesson that's
  playing, makes that the one playing. What's added is downloaded under the shelf's download
  setting (Download for offline): a lesson, and a Reread text, kept as a past text (`SavedText.past`,
  the latest `PAST_KEPT`), as playing one in the reader keeps it; shelf texts are kept anyway. A
  queued text that starts playing is kept as the reader keeps one (`useKeepPlaying`).
- **Places**: each item starts again where it stopped (a text's line, a lesson's seconds, kept each
  line and every 15 seconds), and skipping or a screen taking the player over keeps it. Opened from
  Now Playing, a text plays on in the reader from that line (`ReaderSource.resume`) and a lesson's
  screen plays from that second.
- **A text played to its end from Up Next is logged** (the owner's choice): a shelf text as read by
  listening (`listen_only`, nothing looked up), a past text as heard again (`logListen`). One the
  reader already logged, or an episode that ends on a choice (which only the reader can make), isn't.
  Skipped items aren't logged. Never a rating. **It leaves the shelf, and doesn't count as a text
  read** (the owner's choice, 31 December 2026: listening isn't reading): a `listen_only` reading
  doesn't mark the day's reading task done, count in the progress card's texts read or move "Last
  read", and doesn't check off Today's plan's Read item. A video or a podcast episode played to its
  end isn't logged as a reading at all: it checks off the plan's Watch item and marks a video
  watched, and only Finished logs it as read.
- **Controls**: the tabs' player shows whenever something is playing or paused in the queue,
  with Play and the next item; a tap opens Now Playing (the line playing, in the language and in English; previous and next item, previous and next
  line or 15 seconds, Normal or Slow for a text, a sleep timer of 15 to 60 minutes or the end of the
  item (which stops it there with Repeat one or Loop on too), Repeat off, all or one, and Up Next, where rows are dragged, swiped away or cleared with
  Undo). Previous past a lesson's first 3 seconds or a text's first line starts it again. Keep playing
  the shelf (off by default; Up Next and Settings, Reading and listening) goes on with the shelf's next
  unread text in that language once the queue runs out after a shelf text; never the story's
  episode, which can end on a choice. Recently played keeps the last 20.
- **The lock screen's and headphones' next and previous** go to the next or previous item while the
  queue plays (the owner's choice over the Live Activity's buttons alone). expo-audio offers them
  only for its playlist player and turns them off each time a player is shown on the lock screen, so
  the listening-activity module takes the two commands over after each of those
  (`setTrackCommands`, `src/ui/trackCommands.ts`). Unchecked on a device when written: if they don't
  show, look at the order of the main-queue work there first. It needs a new device build.

## Logging

- Per text: date, language, mode, token count, verified coverage, stretch words, words glossed,
  words flagged unknown, rating, audio speed, listen-only or not, time spent.
- **Text difficulty** (15 November 2026, the owner's decision; it replaces the end-of-text rating).
  Words, rating, audio speed and the rest are logged per text as before, but a rating moves nothing:
  an older app that still sends one has it logged and ignored, and the end view no longer asks. The
  coverage target is one of three for each language, **Harder (93% known words)**, **Standard
  (95%)** or **Easier (97%)**, chosen on the language's settings page (`PUT /api/difficulty`),
  applying from the next text written, or stepped one level easier by a poor score on the check after
  reading and one harder by a high score (`difficulty.after_reading`). A text already waiting in a favorite's queue keeps the difficulty it was
  written at; the owner chose that over discarding queued texts (19 October 2026). The Milestone 1
  exit check reads the log. The level is saved as `difficulty_v3`; a floor saved by an older server
  (`difficulty_v2`) is read as Standard or Easier by `store.load_difficulty` (96% or more is Easier).
- A reading posted twice for the same text (a retried request) is counted once.
- Each text also records the model that actually answered (a refusal fallback can change it), its
  tokens and its cost in dollars, dropped texts included, so the real cost per text can be read
  straight from the `texts` table. `GET /api/costs` sums it per language over a number of days,
  and the MCP's `read_and_listen_costs` asks that route (`server/mcp/franki_mcp/reader.py`, with
  `READER_PASSPHRASE` over the compose network), so Claude can answer "what is this costing?".
  Azure's audio is counted as the characters it billed (`audio_chars` on each text, re-recordings
  included, `tts.billed_chars`) and reported as an estimate at a list price per character
  (`tts.AZURE_USD_PER_MILLION_CHARS`), not Azure's bill. Cards recorded in the app
  (`POST /api/speech`) count the same way, under `recordings`, in total only, not by
  language (an older app doesn't say which language a card is in).
- **A call that failed after Claude answered is still counted**, since it was paid for (a refusal, an
  answer cut off at `max_tokens`, one with no text or that can't be read or used). Each feature's
  `...Failed` exception carries the call's `Usage` (`generator.usage_of`), empty when Claude never
  answered, which costs nothing and is recorded nowhere. Where the cost is kept: a dropped text's in
  `texts`, like any other; a failed batch of meanings, vocabulary check words or drill questions as
  a batch row with nothing asked or kept, so no word or point counts as done and it is asked again
  (a drill's failed batch counts toward `BATCHES_PER_DAY`, which is what caps a point whose call
  keeps failing); a failed note-queue batch shared among its words' `cost_usd`, as a good batch's
  is. Explanations and phrases cache answers only, so a failed one goes in
  `call_costs` and counts under `explanations`; memory hints, which nothing else keeps, go there
  too, failed or not, under `mnemonics`.
- **Dropped:** the brief's randomized experiment (exposed versus held-back words, Anki outcome
  comparison, kill criterion). The owner decided on 19 October 2026 not to build it. A random
  holdout is still the only way to show the mode helps vocabulary; the observational comparison
  below is the cheap stand-in, and a holdout can be designed later (the default "topic" mode lets
  the model choose stretch words, so it would need a randomized candidate list).
- **Effective coverage** (15 November 2026, the owner's decision from a review of the learning
  science). Verified coverage counts a word as known when it's studied and not waiting for its
  review, but the owner's recall in Anki (79% of reviews remembered in the last 30 days, against a
  90% desired retention) says some of those words aren't recognized. When a reading is logged the
  server measures it (`recognition.py`, from the text's lines, the current snapshot's checker and the
  words the reader tapped or marked): the text's words, how many were known, and how many of those
  were looked up, as tokens and as distinct words, kept in the `readings` row (NULL before this).
  **Effective coverage** is verified coverage less the known words looked up. It's a floor on the
  misses (a word not recognized and not tapped isn't seen) and a little high where a word was tapped
  for curiosity, so read it as a trend. `GET /api/progress` reports it as `recognition`
  (`texts`, `verified`, `effective`, `known_types`, `looked_up_types`) over the finished readings
  that kept it. Display only: the difficulty adaptation doesn't read it, and the app doesn't show
  it yet.
- **Exposure effect** (15 November 2026). `GET /api/exposure-effect?days=90` (`exposure_effect.py`)
  asks whether a stretch word was remembered better at its next Anki review than similar words that
  weren't stretch words. The exposures are the stretch words of texts read to the end
  (`store.stretch_readings`), the outcomes the collection's review log (`collection.read_reviews`,
  a sync first, read only). A card's review is exposed when its word was a stretch word in a text
  read after the card's previous answer and no later than this one; it's compared with unexposed
  reviews of cards at about the same interval before the review, averaged over the exposed reviews'
  mix of intervals, with a 95% interval, and says `not_enough` below 40 exposed reviews. **It shows
  an association, never proof:** which words became stretch words wasn't random, and what else sets
  them apart (how hard the word is) isn't controlled for. Nothing here grades FSRS or changes a card.

## Build order

1. Coverage checker, with re-segmenting (done)
2. Lexicon snapshot (done; read through AnkiMCP until 11 November 2026, now a sync client of
   Franki's sync server, tested against a real one)
3. Generator (done, tested against a scripted model; its first real call waits on the API key)
4. Reader and login (done; audio controls come with audio)
5. Audio (done; voices and the Azure call unverified until the first real call)
6. Deploy to Fly.io (done; since moved)
7. Move into Franki: the server beside the sync server, then the app's screens (done), then
   retire the ailing repo, its Fly app and the droplet's Anki proxy
8. Mining, practice words after studying, a deck setting per language (done, 12 November 2026)
9. The shelf and ongoing stories, in place of the topics screen (done, 12 November 2026)

- **The prompt ranks sense above coverage** (12 November 2026, after the first Polish text, "A sink,
  a white bird. It's April."): the rules say every line must be something a person would say there,
  with few known words to pick a plain situation, and the self-check reads each line for sense as
  well as vocabulary. Stretch words are optional when the request lets the model choose: if none fits
  a sensible situation with the known words, it uses fewer or none.

- **The vocabulary check suggests the common-words setting** (12 November 2026, the owner's idea, for
  every language but Thai): 20 questions on a language's most common words, from its settings page.
  The server keeps a bank (`vocab_check.py`): `ASKED_PER_BAND` (14) words asked for from each of eight rank bands (1 to 100
  up to 5,001 to 10,000), a fixed sample per language, glossed by Claude once with three wrong choices
  and checked in code (a word it didn't ask for, or a wrong choice that could also be right, is
  dropped). It is written in the background the first time (`GET /api/vocab-check` answers
  "preparing" until then), its cost is in `/api/costs` as `vocab_checks`, and words already in the
  deck are left out when it's served, and so are proper nouns (a capitalized meaning, "Thames") and
  obvious cognates (a word sharing 80% of its letters with its meaning, "legislador" and "legislator";
  `is_giveaway`), since they test nothing. That runs on what's stored, so a bank written earlier is
  cleaned without being written again, and serves every stored word (the extra asked words are slack for
  deck words and giveaways, and the pool a retake draws on). **A retake prefers words not asked before**: the app remembers each language's
  asked words in the Keychain (`rememberSeen`, starting over once all are seen) and `nextItem` takes an unseen word within a band of
  the next one before a seen one. A bank written when fewer were asked for is topped up in the
  background the next time it's served (only the sampled words not yet stored are asked for), while the
  quiz uses what's there. A Russian or Greek word is compared by its Latin spelling
  ("телефон" as "telefon"), with both sides respelled by sound (ph as f, c as k, v as b) and the
  ending left off; it catches "telephone" and "problem" but not looser ones ("president"). **The quiz and its scoring run in the app** (`src/reader/
  vocabCheck.ts`, pure and tested): it starts at the 251 to 500 band, goes up a band after a right
  answer and down after a wrong one or "I don't know", and scores each band with a wrong answer
  taking a third of a right one (a guess among four). It suggests the largest setting at which at
  least 90% of the words it would count as known are likely known, from one curve fitted to all the
  answers (the chance of knowing a word falls with the log of its rank at a fixed slope, so only where
  it crosses 50% is fitted; a wrong answer is partly a guess, a skip is not), and nothing above the
  highest band asked. Each band's own score is still shown, but doesn't decide the suggestion: scoring
  bands one by one (13 November 2026) let one miss in a four-question band outweigh nine right answers
  in the band above it, and suggested 1,000 for a learner who knew about 3,000. The owner accepts it or
  keeps their setting; it never writes a card or changes anything else, except that after a wrong or skipped answer the word can be added to the deck through the note editor (saving is the approval). Each answer is marked right or wrong at once, and the question stays until Next; marking changes no score. The result lists the words missed (wrong or skipped) with their meaning and what was chosen. The 5,001 to 10,000 band was added on 13 November 2026 so 10,000 can be suggested; a bank stored without it is served as it is and topped up in the background with the new band's words. Twenty questions was checked
  by simulation against a learner whose chance of knowing a word falls with its rank: the suggestion
  was within one setting step of the right one 98% of the time (95% at 12 questions, 99% at 40) and
  exactly right 62% of the time (69% at 40), so more questions buy little. Not tried on a real
  learner.

- **Cards get drawings in color, in place of emoji and Tabler icons** (31 December 2026, the owner, from a page of 22 drawn beside what
  cards had: "i think your images are better and can be more targeted to the actual words"). An emoji or an icon is of whatever its
  set has, so a bed stood for both a bed and a bedroom, and ulica (a street in town) and ถนน (a road) were the same picture. A drawing is of the
  one word's meaning, in the style of the pictures in practice (`ink.ts`), and words that mean the same thing share it. It's kept on the note
  as text: shapes joined by `|`, each its colors and its path, for a box 120 wide and high (`src/core/noteIcon.ts` has the
  format; still never markup). On a dark card it has a paper edge, since its ink outline would be lost there (`cutOut`). It's drawn larger than an
  emoji was, 160 on a front and 128 with an answer, since it has more in it. The drawings are written in `drawings/` and `npm run catalog:drawings` turns them
  into `server/speech/franki_speech/drawings.json`, so the MCP writes one by its name (`drawing:horse`, which is also how get_notes
  gives it) and the same drawing is used again for nothing. The owner sees each drawing before it goes on a card.
- **A new word gets one of Franki's drawings, or one drawn for it, and never an emoji or an icon** (31 December 2026, the owner: "i'd like to
  remove Tabler and generate all our own images. honestly even remove emojis in general"; built 1 January 2027). The note queue gives Claude the names of every
  drawing with the words to fill in, and it names the one that is exactly the word's meaning, a verb's or an adjective's included, or says
  "draw" when none is and someone could name it at a glance from a small picture. Those words go to a second call (`card_pictures.py`, on
  Sonnet 5.6, five at a time), since drawing takes long instructions of its own, which most words don't need: the format, the look and six drawings
  that are right (`franki_speech/drawing_guide.py`). The MCP gives Claude the same instructions as its draw-a-picture guide, so a picture looks like the
  rest whichever of them made it. In three trial runs of 26 words in all, a picture took about 1,000 tokens with its thinking, which is about
  one cent. 24 could be read as they came back, and the other two once a shape that couldn't be seen was left out. A drawing that can't be read is asked for once more, and then the word
  goes without one: a picture never fails a word. A refused call is answered by an older model, whose drawings are left out (`may_draw`). The owner sees each
  drawing in the queue and at the top of the editor before the note is saved. A word filled in earlier, and still waiting with an emoji, is shown without it (`fields_now`).
- **A new note's picture is easy to see before it's saved** (31 December 2026, the owner, now that the queue can draw one). It's on
  each row of the note queue, since Approve all saves notes without opening them, and large at the top of the note editor, with the
  word and meaning under it and Remove picture (`NotePicture.tsx`; the owner's pick, over the picture with no words). A row no
  longer says Ready, which its section's heading says.
- **A thing has one picture in every language** (31 December 2026, the owner: "a way to map a single picture to multiple words across
  languages"). A queued word that has a picture takes the one already on a card with the same first meaning, whatever
  its language (`sharedPictures.ts`, looked up on the phone when the word turns ready, with the check for a duplicate), so the
  drawing the owner approved once is the one used again. A word with no picture gets none, and an adjective only takes another adjective's: "orange" the color shares its meaning with the fruit.
  **The servers look before anything is drawn** (1 January 2027, the owner): the note queue reads the cards' pictures after a sync
  (`take_pictures`, `AnkiDeck.pictures`) and draws only what no card has, since the phone would have put the card's picture on the word anyway and the
  new one would be paid for and never seen. With the cards out of reach it draws as before. In a chat, `find_pictures` gives Claude the card's picture or the names of
  Franki's drawings for a list of words, `note:123` as an Icon is the picture on that note (so a few thousand characters of it aren't copied), and add_notes and
  update_notes say so when two notes with one meaning would have different pictures. They only say it, since one English word can be two things. What counts as the same
  thing is worked out twice, here and in `franki_speech/shared_pictures.py`, and both are tested on `server/speech/tests/same_thing.json`. The things in a picture to describe
  work the same way, by the English meaning (`pictureWords.ts`): one drawing of a cat for แมว, γάτα and gato.
- **The note queue fills in notes from a typed word** (`server/reader/.../note_queue.py`,
  `src/reader/noteQueue.ts`; 13 November 2026, the owner's idea: "I'm never gonna fill these fields out
  by hand"). Quick add takes words, one per line (with the owner's own meaning after a spaced dash), and
  the server's `note_queue` table holds them as `waiting`, `ready` or `failed`. A background pass sends
  the due words to Claude a language and ten at a time, never a call per word, and writes the Meaning
  (unless the owner gave one), a Context sentence with the word in `<b>`, its translation, the
  romanization of the sentence and word in Thai, Russian and Greek (`ContextRomanized`,
  `Transliteration`), the Register ("neutral" when plain, as the finished notes have it), PartOfSpeech
  (also the new note's tag), a Notes line, the `Language` every note carries, `GenerateReverse` when the word is one the learner would say and `GenerateAudioCard` when it's one they'd hear (the owner's rule, 21 November 2026: production and listening practice only for a word they'd actually say or hear; Claude answers `say` and `hear` for each word, and the switches can be changed in the editor before saving), and
  what each language's finished notes carry (`EXTRAS` in `note_queue.py`, read off the deck on 16 November
  2026): Thai noun Classifier; German noun Gender, Plural and Genitive, verb VerbClass, Auxiliary and
  KeyForms; French noun Gender; Russian noun Gender (м, ж, с), verb AspectPartner, KeyForms for nouns and
  verbs; Polish noun Gender, KeyForms for nouns and verbs; Greek verb VerbClass (active, deponent) and
  KeyForms; Japanese Hanzi. KeyForms is written a line to a form, each under the name of what it is
  (`pattern:` first, then `genitive:`, `plural:`, `I:`, `you:`, `past:`, `perfect:`), which is what the
  card's Grammar box reads and the MCP holds notes to; Claude answers each form under a key of its own
  and `check` writes the lines. Spanish, Norwegian and English have nothing beyond the common fields. The extras are kept
  only when they pass, and one that doesn't is left out without failing the word. Generate, then verify: a word is kept
  only if it was asked for and its fields pass `check` (one sentence, balanced bold, no other markup,
  no `|`, `*` or em dashes); anything else is `failed` with the reason, never repaired, and a failed word
  is tried again after ten minutes, up to three tries, then waits for the owner's Try again. Which
  words are due is read at each `GET /api/note-queue`, so a server restart picks up where it left off; a row's id
  is never used again once it's removed (`ids.py`, which every table with rows that can be deleted
  uses), so an answer still on its way can't be filled into the next word;
  the app asks every few seconds only while some word is waiting (`useNoteQueue`, one poller for every
  screen showing the queue). **Nothing here writes an Anki note.** The server can't write notes or media
  to Anki, and the approval rule stands: a ready word opens in the note editor with its fields filled
  in, and saving there is the approval, after which the app deletes the word from the queue. The Audio
  field is the one the server doesn't write: the app records it as it does for any note when it's saved
  (`src/core/recording.ts`). The spend is the `note_queue` block of `/api/costs`. A noun's Gender is filled for every language
  that has one, and the Entry is the bare noun (the card shows the article from the Gender, and the app drops
  the article the Gender gives when a ready word opens in the editor). Not done:
  Spanish `Forms` (`fill_forms` writes them), Etymology and Mnemonic, the aspect tags on Russian and
  Polish verbs, a check that
  the sentence uses only known words (it's one sentence, not a text), and a note that says it was
  filled in by Claude in the editor.
- **Quick add is a sheet of its own, for every deck** (`src/ui/QuickAdd.tsx`, the `quick-add` route; 21
  November 2026, mocked first, the owner picked all of it: "do it all"). It opens from a + in the Decks
  header (on the deck last added to), from a deck's long-press menu and ⋯ sheet
  ("Quick add to", that deck), and from the Home Screen's quick actions ("Add words", "Add to" the last
  deck, and "Study" the deck last studied, which opens Review; `src/ui/lastDeck.ts`, `modules/home-shortcuts`, which keeps a tap that launched the app until JS takes it, since
  expo-quick-actions loses that one under the scene lifecycle). Words go in one per Return, or pasted as a
  list. A Read & Listen language's deck, while it's on, queues them as before; any other deck saves a word
  and its meaning as a note of the deck's usual type when Add is tapped (`useQuickAddNotes`, the type the
  note editor would start with, `startModelFor`), and that tap is the approval, since only what the owner
  typed is saved. A word the deck already has says so on its row before Add, by the key `saveNote`
  refuses it by (`duplicateKey`). It isn't added: the row shows the meaning of the note that's there and
  Open note, which opens it in the note editor over Quick add, so the words typed stay on the list.
- **A word typed the way it sounds** (in Latin letters for a language with its own script, romanized
  loosely, or misspelled) is queued as typed, and Claude gives its `spelling` and the other words it could
  be (`alternatives`, at most three; none when the owner gave a meaning, which says which word was meant).
  The ready note opens on the spelling with "You typed ..." under the Entry, or, when there are
  alternatives, asks which word was meant above the fields (`WordChoice.tsx`): another choice queues that
  word in its place, and Neither takes it off the queue. Approve all leaves such a word queued
  (`needsChoice`). Without Claude a word in Latin letters for such a language is refused on its row,
  saying why, except Japanese, where romaji turns into kana as it's typed (`asTyped`).
- **Don't know the word?** (Quick add, with Claude): a meaning typed in English is sent to
  `POST /api/word-lookup` (`word_lookup.py`, Sonnet, one call per lookup, its cost kept as `word_lookup`),
  and a word picked from what comes back is queued like a typed one. **Say it**: the field's microphone,
  when Settings, Speaking is on, puts what was heard in the field, through the same recognizer as
  Answer by speaking (`useSpokenAnswer`).

## Suggested words

Decided 18 November 2026, the owner's idea: when a language deck is about to run out of new cards,
suggest words to add, so the deck keeps going without the owner having to think them up.

- **When:** a Read & Listen language's deck with fewer than three days of new cards left
  (`RUNWAY_DAYS`, `src/reader/newWords.ts`): its never-studied, unsuspended cards (the deck row's
  `unstudied`, its subdecks and frequency tiers included) under three times its own daily new limit
  (the row's `newPerDay`: the preset's, not today's Custom Study limit). Or fewer words left to start
  (the row's `unstarted`, without the numbers, days and months the skill cards bring) than one day's new
  cards: hundreds of reverse and listening cards can still be waiting when the last new word has come. Not for a deck taking no new
  cards, not while vacation mode is on, and not while words for that deck wait in the note queue or are
  held offline, since the queue's own card on Today already says so.
- **A name is never suggested, marked or not** (`_is_unmarked_name`, `word_suggestions.py`). The model
  wraps names in `~tildes~`, but it misses some, and a missed city came through as a plain unknown word,
  lowercased by its lemma, and reached a Norwegian deck as "trondheim". A word capitalized in the middle
  of a sentence is left out in every language but German, which capitalizes all its nouns.
- **Where:** a card on Today ("Español: 2 days of new cards left", or "Español: Running low on new words", `NewWordsCard.tsx`), whose x hides it
  until the next study day (kept in the Keychain), and an "Add new words" row in a finished session's
  Keep going list for that deck, a deck under it or the deck it's in (`useNewWordsStep`). Both open
  Suggested words (`src/ui/reader/SuggestedWords.tsx`, the `read-new-words` route). Mocked first; the
  owner picked a card on Today over a chip in Today's extras, and kept the session row too.
- **The words** (`GET /api/word-suggestions`, `word_suggestions.py`), the first two sources not asking Claude:
  words in texts read to the end that count as unknown, by dictionary form, the most texts first; then
  the language's most common words from just past the `common` setting (Thai, which counts none, from
  the top). Up to 50 of each. Left out: anything in the deck in any form, studied or not; WaniKani's
  words for Japanese (the owner's choice); words in the note queue; and words dismissed with Not
  interested (`POST /api/word-suggestions/dismiss`, the `dismissed_words` table, never suggested again).
- **English has a third source and no common words** (19 November 2026, the owner: the common list
  offered kidnap and refund, and the English deck is for words a well-read native speaker doesn't know).
  Claude writes rare words from the deck's own (`rare_words.py`, Sonnet, `LANGUAGES[..].writes_rare_words`),
  shown as "Rare words from Claude" (`written`). Checked in code: one lowercase word with a meaning, none
  in the deck, queue or dismissals, none already kept, and none on the common-word list. The words that
  pass are kept (`written_words`), so opening the screen asks nothing until fewer than 20 are left, and
  then one call asks for 40, told the words to avoid (kept and dismissed ones). The x teaches it: a
  dismissed word is never suggested again and is listed as one to avoid. A call that fails is said on
  the screen (`written_error`), not dropped. Its cost is kept in `call_costs` (feature "rare_words").
  The prompt asks for words writers use for their precision (apodictic, epigone) and rules out the
  cute ones from "beautiful words" lists (widdershins, sesquipedalian), words more mentioned than used
  (21 November 2026, the owner). This is only the prompt: words already kept stay until shown or dismissed.
  The server's snapshot of the deck can be a day old, so the phone also leaves out what its own copy
  of the deck has (`entryKeys`, an entry with or without its article) and words held for Claude. Only an article
  or a marker ("å", "sich") is taken off, never any first word: "z Polski" in the deck hid "polski", and a course's words
  are matched by the whole entry alone (`courseProgress`).
- **The screen** groups the words by source, each with its meaning when one is known (a text's gloss,
  the vocabulary check's, or the deck's) and its count of texts or its rank. About three days of new
  cards' worth start ticked (`wordsToTick`: three days at the daily limit over the deck's cards per
  note, at most 50, Quick add's limit), texts first. Add sends them to the note queue with no meaning,
  so Claude writes one rather than keeping a line's gloss as the owner's own. Nothing reaches the deck
  until each note is saved in the note editor, one at a time, as for Quick add.
- Other sources were considered and left for later by the owner's choice: Situations' leftover
  words, parts of compounds named in a note's Notes, missing aspect partners, topic and grammar words.

## Ask Claude about a card

The review screen's ⋯ menu has Ask Claude (`src/ui/AskCardSheet.tsx`, `src/core/askCard.ts`). The
learner types a question about the card on screen and `POST /api/ask-card` (`ask_card.py`) answers
it with Haiku; nothing is asked until a question is sent. The card goes as plain text (an
Omnilanguage note's word, meaning, example and mnemonic; any other note type as its template
renders), so a card of any note type can be asked about, and the language is sent only when the
note has one Read & Listen writes in. The conversation is kept per note while Review is open (`useAskChats`, a chat that ends on an
answer), so closing the sheet and reopening it on the same card carries on; Start a new chat clears
it. It is sent again with each follow-up (cut to the latest 12 turns). Answers are text only: they never
grade a card. An answer isn't necessarily a mnemonic (it may be grammar or an example, and often several paragraphs), so it is never added to Notes as it
is. The button "Write a short note" (Omnilanguage notes only) sends the same conversation to the
same endpoint with one more turn (`withNoteRequest`, not kept in the chat) asking for a line or
two worth keeping. The draft, with any markdown taken off (`noteDraft`), is shown in an editable
box, and "Add to Notes" saves what is in it under what's already in the Notes field
(`withNotesAnswer`); tapping it is the approval. The three actions on a chat share one button, **"Add or change card"**,
which opens an iOS menu of the ones that apply (decided 30 November 2026, the owner, from a mock): Add a word, Change this card's
text and Write a short note. A change or a note isn't offered again for an answer it was already applied to.
**"Add a word"** (while signed in) sends the chat with one more hidden turn (`withWordRequest`, not kept in the chat) asking for
`word | meaning`; `wordDraft` reads the reply (null when Claude named no word, and the sheet says so), and the learner edits both
in a box. Add closes the sheet and hands the word to `useAddMinedWord`, as every Add to deck does (the note queue, where Claude
writes the example sentence, and approving the note is the approval), the deck and language from the card as the sense contrast's
Add is. The sheet closes first because the note editor, which opens when the server can't fill a word in, can't open over it.
**"Change this card's text"** (any note type, while signed in)
edits the card itself: it sends the note's fields and the latest 12 turns of the chat to
`POST /api/fix-card` (`chatFixRequest`, `chat`), the same endpoint and checks as Fix with Claude (see
"Fix a flagged card with Claude"), and shows each changed field old above new (`FixProposalView`, shared
with the flag sheet). Apply saves it through `saveNote`; nothing changes before that. "Open in the Claude app instead" opens a
claude.ai/new link with the card and the typed question in the message box, for asking on the
learner's own Claude plan instead of the server's key; it works without Read & Listen. The prefilled
`q` on a plain new chat is documented for desktop only, so on iOS it may open claude.ai in the
browser. The cost is in `call_costs` (feature `ask_card`), not yet in `/api/costs`.

## Look it up

Decided 27 November 2026, the owner, from a mock (#258; `src/reader/lookUp.ts`, `src/ui/LookUp.tsx`,
`src/ui/PageLookUp.tsx`, `src/ui/lookUpCache.ts`). Two ways to find what a word means without making a
card, both through what card sentences already use, so the server gained nothing:

- **On an Anki-template card** (`CardWebView`'s `onLookUp`): a word touched and held on the question
  side (a tap there still turns the card), or tapped on the answer side, is cut from the page under
  the finger (`Intl.Segmenter`, which splits Thai and Japanese too) with the text of its block, and that
  text is glossed (`/api/glosses`) so the word has the sense it has there. The popover is card
  sentences' (`GlossPopover`): meaning, dictionary form, Hear it, Add to deck. Only a card in a deck
  whose language Read & Listen has (`cardLanguage`), while it's on; Omnilanguage cards keep their own.
- **Look up** (Today's magnifier, Decks' menu, and the share sheet's Look it up for a few words): the
  typed text glossed the same way, each word with its dictionary form ("A form of pieszy"), meaning
  (`/api/word-meaning` for one nothing has), where it stands in the deck, a line from the reading that
  uses it (`/api/reading-lines`), Hear it and Add to deck. The name of a form ("genitive plural") isn't
  shown: nothing the server has says it for any word.
- **It rides Read & Listen's switch**, reaching no new place, and a text looked up before is kept on the
  phone (`look-ups.json`, the newest 300) so it shows offline.

## Fix a flagged card with Claude

The flag sheet (`src/ui/AgentFlagSheet.tsx`) has Fix with Claude now beside Flag for later, shown
while Read & Listen is signed in. It flags the card as usual, then `POST /api/fix-card`
(`fix_card.py`) sends the note's fields (HTML as stored), the reason and the owner's note to Sonnet,
once, only on that tap. The server returns `{changes: {field: new html}, explanation}` and writes
nothing: the app checks it again (`src/core/fixCard.ts`: only fields the note has, only ones that
change, and no `[sound:]` or `<img>` reference dropped or added), shows each changed field old above
new, and applies it through `saveNote` only when the owner taps Apply, which also clears the flag
and its tags. Not now keeps the flag for the MCP. Under a proposal, Reply to Claude asks about it or pushes back:
the same request goes again with `chat` set (`followUpThread` in `fixCard.ts`: the flag, each earlier
suggestion as Claude's turn, then the reply), the server's prompt answers the reply in `explanation`,
and the new proposal replaces the old one, always against the card as it is stored. The thread lives
only while the sheet is open. A fix that needs a new recording or image comes
back with no changes and says so. The cost is in `call_costs` (feature `fix_card`), not yet in
`/api/costs`.

## Offline

The brief left offline mode out of milestone 1; it came back because the app is used on the subway.
Every request goes through the app's connection guard (`guardedFetch`, `src/core/connection.ts`):
with no network nothing is tried, and a request that stalls checks the server at once, giving up
in seconds when nothing answers, while a slow answer (a Claude explanation) is left to finish.

- **What the phone keeps:** the server's settings (`saveSettingsCopy`), so an offline launch still
  knows each language's deck for Today's extras and Review's glosses, and card glosses
  (`useCardGlosses`, the newest 3,000 sentences). Each copy is replaced when the server is read again.
- **Words added offline** (a gloss's Add, Quick add) are held on the phone (`src/reader/heldNotes.ts`)
  and sent to the note queue when the server can be reached; Today's queue card counts them. One
  the server refuses stays on the queue screen with its reason.
- **A new note's recording** is held the same way and made when the server answers.
- **The shelf's texts are kept on the phone with their line audio** (`src/reader/downloads.ts`,
  `src/ui/reader/readerDownloads.ts`, under the documents folder), downloaded by `ShelfDownloads` as
  Settings, Reading and listening, Download for offline says: Wi-Fi only by default, any connection, or
  off. It reads the shelves at launch, on coming back to the app and when the connection returns,
  and plans again whenever a screen reads one: the reader's own language (reading it is what opening
  the shelf does, so nothing is written that wasn't asked for), then every other language with
  texts ready, through `GET /api/shelf?language=`, which only reads that shelf: the reader's
  language stays, and nothing is topped up for it. A language with Slow speed on keeps the slow recordings
  too, made by Azure the first time as when played slowly; the rest play the normal recording at
  0.8x offline, as when slow can't be fetched. A text is kept whole or shown as not saved, and its
  copy is deleted once it leaves the shelf, or when the server gives the text differently (a voice
  change recorded it again).
- **Playing a shelf text keeps it** (`useKeepPlaying`, called as a line starts), on any connection
  unless the setting is Off: the text is already streaming over that connection, and the Wi-Fi only
  setting is for downloads nobody asked for. It keeps the same things as the automatic download (the
  text with its check questions, every line's recording, the slow ones where the language has Slow),
  and the lines saved so far play from the phone (`withOffline`'s `audioSource`) before the text is
  whole, so a tunnel mid-download doesn't stop it. A text played from Past texts or Listen again is
  kept the same way, marked `past`: the shelf plan leaves it alone and the shelf shown offline
  leaves it out, and only the latest ten stay (`pastOverflow`). What needs Claude (Explain) can't be kept.
- **Every screen gets the server through `withOffline`** (`src/reader/offlineApi.ts`, in
  `useReader`): a kept text opens from the phone when the server can't be reached, its lines play
  from the files online too, and the shelf shown offline is the kept texts under the heading
  Downloaded, less those read since. Switching language offline shows that language's kept texts;
  the switch is held and sent when the server answers, and until then the shelf stays the kept one,
  so it doesn't jump back to the server's language. Readings, listens and story choices made offline are held
  (`heldReader`) and sent in order by `HeldWork`, a choice before its reading, since the server
  refuses a choice for an episode already read. A reading sent late is dated when it arrives (the
  log has no time of its own) and counted once however often it's sent.
- **Audio lessons are kept when Download is tapped**, asking first on cellular unless the setting is
  Any connection, and deleted when removed or when the server's list no longer has them.
- What needs the server is left out offline: writing a text or the next episode, Past texts, the
  end view's "For the next ones".
