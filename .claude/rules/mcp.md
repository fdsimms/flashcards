---
paths:
  - "server/mcp/**"
  - "server/speech/**"
---

# The MCP

Moved out of `CLAUDE.md`, verbatim, so it loads only with the code it governs (see "Rules that
load by path" there). A comment that cites "CLAUDE.md" for one of these sections means this file.

## The MCP (`server/mcp/`)

A Python MCP that gives Claude the collection, run beside the sync server. It's **one more Anki
client of the user's sync server, built on Anki's own `anki` package**, never Franki's TypeScript
and never the server's files, so searches, note adds, scheduling and sync behave exactly as in Anki.

- **Every tool goes through `CollectionManager.read` / `write`** (`collection.py`): one call at a
  time (the `anki` package isn't thread-safe), a sync before reading, a sync after every change. A
  full sync the server asks for is taken as a download, unless the MCP has changes that never
  reached the server: then it refuses with the reason rather than overwrite either side. `write`
  notes that on disk (`unsent`, beside the collection) before the change, so a restart doesn't
  forget it, and `tell_unsynced` (`server.py`) says in the tool's result when the sync after a
  change failed: a tool never has to say it itself.
- **An error the caller can fix raises the SDK's `ToolError`** with what to change; any other
  exception reaches the model as a bare "Error executing tool". Batch tools report each item's
  result or reason rather than failing the whole call.
- **Languages being maintained are read, never set** (`maintained_languages` in `tools.py`; `src/core/maintaining.ts`): the hourly
  skill card job leaves their decks out, `skill_cards`, `get_progress_gates` and `daily_reading_tasks` report them. `study_next` still offers their new
  cards, as it does past a gate, since it follows Anki's queue.
- **Studying follows Anki's queue**: Anki only answers the card at the top of it, so `rate_card`
  checks that first, and the server instructions tell Claude to show the answer and get the user's
  rating before calling it.
- **Sign-in is OAuth for one person** (`auth.py`): registration only for Claude's callback
  addresses and loopback (any port, RFC 8252), a password page, rotating refresh tokens. Tokens,
  codes and client secrets are stored only as hashes (a secret checked by `HashedSecretAuthenticator`,
  which replaces the SDK's), so a copy of `signins.sqlite` signs nobody in.
- **Tests run against a real `anki.syncserver`** with Anki itself as the other device
  (`tests/conftest.py`), and Azure faked (`FakeAzure`): `cd server/mcp && python -m pytest -n auto`, after
  `pip install --require-hashes -r requirements.txt`, `pip install -r requirements-dev.txt` and
  `pip install --no-deps ../speech`. CI runs them in their own job.
- **Read & Listen's figures come from its server's API, never its database**
  (`franki_mcp/reader.py`: `read_and_listen_costs` asks `/api/costs` with `READER_PASSPHRASE`).
- **Azure is called through one client shared with Read & Listen** (`server/speech`, the
  `franki_speech` package), so a fix to how Azure is called reaches both. Both images are built from
  `server/` to copy it (`server/.dockerignore` keeps `.env` out of the build). Azure's request
  shapes are unverified against a live key (its docstring says which parts were checked).
  Both test environments install it as a copy, not a link, so after changing `server/speech`
  reinstall it before running either suite (`uv sync --reinstall-package franki-speech` in
  `server/reader`, `pip install --force-reinstall --no-deps ../speech` in the MCP's venv), or the
  tests run the old code and pass or fail for the wrong reason.
- **Omnilanguage's house style is one module** (`omnilanguage.py`): the rules `add_notes` and
  `update_notes` hold a note to (tidied where a fix needs no judgment, refused with what to change
  otherwise), the ones `lint_notes` reports and fixes, and the prose `note_guide` returns. A rule
  goes there once. One written only into a tool description is checked by nobody, which is how ten
  languages came to write a Meaning four ways. An update is checked only for the fields it writes,
  so an old note can be corrected a field at a time. `tests/test_omnilanguage.py` holds every
  example the guide shows to its own rules.
- **Thai romanization is defined once, in `server/speech/franki_speech/thai_romanization.py`**: the
  scheme the guide prints, the letters check, and the tone checks (marks against the Pronunciation's
  tone letters). Read & Listen's note queue puts the same scheme in its prompt and refuses a draft that
  breaks it, so a word added in the app can't be saved toneless. A rule about Thai romanization goes
  there, not into either server.
- **Skill cards come from the app's own definitions** (`skills.py`): the notes it adds are read from
  `skill_catalog.json`, which `src/tools/skillCatalog.ts` writes (`npm run catalog:skills`), and
  `tests/tools/skillCatalog.test.ts` fails when the file is stale, so the server has no second copy of
  a card's text. Sentence frames' cards are built on the server from the frames in use, the learner's
  included, with the catalog's `frameCards` templates, and `tests/fixtures/skill-frame-vectors.json`
  (written by the same command, run by both suites) holds them to the app's `skillDrafts`. A deck's settings are one config value shared with the app (`frankiSkillCards`,
  `src/anki/skillSettings.ts`); the hourly job only adds where `on` and `auto` are both set.
- **Sentence frames come from the app's own definitions too** (`frames.py`): the app's frames, themes and kinds of word are read from
  `frames_catalog.json` (`src/tools/framesCatalog.ts`, `npm run catalog:frames`; `tests/tools/framesCatalog.test.ts` fails when it is
  stale). The learner's own frames are one config value shared with the app (`frankiFrames`, `src/anki/userFrames.ts`); `frames.py`
  holds them to the same rules as the app (`src/tools/userFrames.ts`) before it writes, and the app drops what fails them when it reads.
  A word the learner said is odd in a frame has an `odd::<frame id>` tag on its note (`oddTag`, src/tools/frames.ts), which `odd_sentences` lists: no tool adds one, and one comes off only when the user agrees.
  A frame's `inflect` (participle, past, gerund, comparative, superlative, plural) is how the English words the slot, and a pattern's `form` (Japanese only) is
  which form of a verb goes in it, read from the note's Forms field; both are in the catalog, so the server has no list of its own.
  A pattern can name a grammar point (`point`, with `later`), the app's or one the learner adds: the point's cards (`grammar`,
  src/tools/grammarCards.ts) are built on the server from the frames in use with the catalog's `grammarCards` templates
  (`grammar_groups`, held to `skillDrafts` by the same vectors), and a frame whose point has a card gets no frames card
  (`frame_groups` skips it, after counting its title as taken, as the app does). The points and each language's `form` labels
  are in frames_catalog.json (`points`, `formLabels`), and `test_frames.py` holds the labels to the forms tables.
  A language given verb tables in `forms.py` (`TABLES`) gets its lines in the app's `FORM_LABELS` too, or a pattern can't ask for them.
  A verb's irregular forms are marked in its Forms field (`<span class="irregular">`, `irregular.py`), learned by analogy from
  UniMorph's file rather than listed by hand (Japanese excepted), so the app's verb cards know which forms to ask; `fill_forms`
  marks what it fills, and `mark_irregular_forms` marks fields filled before. Polish, Russian and Greek nouns are marked
  the same way (`NOUN_MARKS`, `noun_irregular`), for the app's noun cards. The mark is HTML so an older app reads past it.
  The daily fill (`auto_fill_loop`) runs for the languages `fill_languages` reads from `frankiFormsAutoFill`: true or false for
  all of them, or each language's own choice first. The app writes a language's (`src/anki/formsFill.ts`): the switch on
  Skill cards, and Start from zero, which turns it on only where nobody has decided, so what was turned off stays off.
  A noun's rarely used plurals (a form written with *, or a noun kaikki.org gives as uncountable or whose table leaves the
  cell empty: `RarePlurals`) are never marked silently: both tools leave them unmarked and list them in `rare_plural_skipped`.
  A form the learner turns down for good is wrapped in `<span class="regular">` (`unmark_irregular_forms`), which the app
  also reads past and nothing marks, so the choice lives in the note and syncs with it rather than in a record of the MCP's.
  A group added to a language's table reaches the verbs already filled (`lacks_groups`: the field must still hold most of its table), added after their lines and never in place of one.
  Adjectives are filled too, for the app's adjective drills (`adjective_tables`; Polish, Russian, Greek and Norwegian): Polish,
  Russian and Greek from kaikki.org's Wiktionary data first, since UniMorph lacks common adjectives and has wrong forms
  (`kaikki_adjective_forms`, comparatives left out; a word kaikki.org can't be reached for is left empty for the next fill,
  since a filled field is never read again, `waits_for_kaikki`), Japanese い and な adjectives by Read & Listen's conjugator (`adjective_lines`).
  Norwegian nouns get their definite and plural lines (`NORWEGIAN_NOUNS`), which the meaning card asks.
  `suggest_frames` also reads the latest crams' jotted words and lesson notes in the language (`lesson_finds`, `from_lessons`), since
  a pattern met in a lesson is the one the learner wants; like the rest of it, it only proposes.
  The frame tools never add a frame's card: Add now does, or `skills.py`'s hourly job for a deck with automatic adding on.
- **Crams are one config value shared with the app** (`frankiCrams`, `src/anki/crams.ts`; `crams.py`): a JSON object from a cram's id
  to the cram. The app keeps every open cram and the newest finished ones there (older ones stay on the phone), and moves the ones it
  kept on the phone into it once. The tools read them and add talking points, questions to ask and phrases by the app's rules
  (`withThemes`, `withQuestion`, `addPhrases`); `take_lesson_notes` writes what the lesson mode screen does during the call (jotted words, lines said by the app's line ids, `cram_lines` mirroring `cramLines`, questions asked) plus `lessonNotes`; practice and finishing stay the app's. A sync replaces the
  whole config with the side changed last, so an addition here can be overwritten by a phone with changes of its own not yet synced;
  each write's result says to let Franki sync first.
- **The weekly review comes from the app's own rules too** (`week.py`): how a miss is named and which can
  be a focus are read from `week_catalog.json` (`src/core/weekCatalog.ts`, `npm run catalog:week`), and the
  cards' count is held to the app's by `tests/fixtures/week-vectors.json`, which both test suites run. The
  focus is a config value shared with the app (`frankiWeekFocus`, `src/anki/weekFocus.ts`): this week's, and in `next`
  one the weekly test chose for a later week, which setting or clearing this week's leaves alone (`withFocus`, `with_focus`).
- **A new Omnilanguage note is recorded when `add_notes` adds it**, as the app records one saved on the
  phone, with the Azure voice saved for its language (`frankiAudioVoices`, a collection config value from
  a language code to `{voice, rate}`). The app writes a language's entry when its Azure voice is chosen
  in Settings > Voices (`src/anki/audioVoices.ts`, the same key), because that choice is stored on the
  phone where the MCP can't read it; `set_audio_voice` writes it too. Each side changes only the
  language it was given. A failed recording never fails the add: it's the result's `audio_error`. A language
  no voice speaks (Toki Pona, `STAND_IN_CODES`) has no Voices row, so its entry is set only through the MCP and
  the phone reads it from there (`STAND_IN_LANGUAGES`, `src/core/recording.ts`; a test keeps the two in step).
- **Audio is leveled by one function, `normalize_loudness`** (`server/speech`), wherever a server records or downloads
  it. The phone can't level, so what it saves as it came (WaniKani's recordings) is leveled in the notes by an hourly job
  (`leveling.py`), which tells them by the phone's file name (`audioFileName`, src/wanikani/production.ts; a test keeps the
  two in step). A plain gain stops at a clip's highest peak, which leaves a single word well short, so such a clip is limited.
- **Content audits are judgment checks, remembered per item** (`audits.py`, one TOML file per audit
  in `audit_definitions/`): what's kept is which version of each check passed which content (a hash
  of what the checks read), not when a run happened, so an item added or changed since, or a check
  whose version went up, is due again and a run can stop after any batch. An audit reads notes (an
  Anki search) or Read & Listen's grammar pages or texts, through the same audit routes as
  `reader.py` (a page's `digest` there says when it was written again). The records live in
  `audits.sqlite` beside the collection, not in it. A note's finding is flagged the way Franki flags a
  card (`flag::` reasons from `agentFlag.ts`, which `test_audits.py` keeps in step), so its fix goes
  through `flagged_cards` and `resolve_flag` like any other; a page's or text's waits in
  `audit_findings`. A rule that needs no judgment belongs in `omnilanguage.py`, not in an audit.
- **FSRS parameters are saved as Anki's deck options save them** (`fsrs.py`, `save_params`: `update_deck_configs`,
  which works every card's memory state out again and reschedules when asked), never with the legacy
  `update_config`, which writes the parameters alone and leaves the cards on states from the old ones; a deck's
  frequency tiers take them the same way. Anki and the app schedule a tier's cards with the tier preset's own copy, so
  every path that changes the deck's weights or moves it to another preset must reach the tiers: the MCP's own saves and
  `set_deck_preset` do at once, and the daily loop's `sync_tier_params` catches a change made in Anki or the app. The app's Optimize asks `POST /franki/fsrs` (the only route the app
  calls), accepted with the app's sync key, the SHA-1 of `ANKI_USER:ANKI_PASSWORD`, so no other secret is kept.
- **The monthly FSRS check never changes a preset** (`fsrs.py`, `auto_optimize`, looked for daily by `auto_optimize_loop`): a
  preset with Anki's suggested 1,000 reviews is optimized once a month, and weights that fit better (a lower log loss) wait
  in one config value (`frankiFsrsOptimize`, `src/anki/fsrsAuto.ts`) until the learner applies them in the app or keeps the
  current ones. `save_params` keeps the weights it replaced there as the preset's last change, which `revert` goes back to.
  Only the server writes that value (a sync replaces a config value whole), so the app asks the route to `dismiss` and `revert`.
- **Videos and podcasts are marked through Read & Listen's server** (`media.py`, from `/api/marks`, `/api/media` and the
  follows routes): `mark_videos_watched` and `mark_episodes_played` write `media_marks`, which is never a reading, so a
  mark can't reach the reading log, the level or FSRS (`tests/reader/noGrading.test.ts` holds for the app; the server
  tests assert `readings` stays empty). A video or an episode watched to its end in Watch is left alone and reported
  as `finished_in_watch`. A show is one that's followed, by title or feed address, and any other address is refused
  (`resolve_show`): what a tool passes on to be fetched is never an address its caller made up, except in a tool marked
  `openWorldHint=True`. The followed list holds only the video ids the phone listed when it last opened a playlist
  (`seen`), so a playlist's titles and release dates are known only for the ones prepared (a date is sent by the app since 19 December 2026). Preparing, transcribing and turning
  Preparing automatically on all cost money or need the phone's captions, so they have no tool here.
- **A routine with steps and "never" rules is a skill** (`agent_skills.py`), served as a `skill://franki/<name>/SKILL.md` resource and by `get_franki_skill`
  for a client that doesn't list resources. `tests/test_agent_skills.py` fails when a skill names a tool the server lacks. The one-line rule
  stays in `INSTRUCTIONS`; the skill holds the steps.
- **`INSTRUCTIONS` stays under 4,096 characters**, where Claude Code cuts a server's instructions and a
  tool's description, with nothing on screen to say so: what applies to every tool goes there, and a tool's own
  rules go in its description. `tests/test_strict.py` checks both.
- **An argument a tool doesn't take is refused by name** (`strict.py`): the SDK drops one it doesn't know, so a
  misspelled option ran as if it weren't there. An object inside an argument is a `StrictModel`, never a
  `BaseModel`, and a tool that takes plain dictionaries checks them with `stray`.
- **A tool that can show what it would write takes `dry_run`, on by default**, and its result says `dry_run`
  too: one name, so nobody has to remember which tool writes unless told not to. Code that calls such a tool's
  function itself passes `dry_run=False` (`add_notes` does, to record what it adds). `lint_notes` is the
  exception, since its `fix` has a third choice, only reporting.
- **Its packages are pinned with hashes**: `requirements.in` names the direct ones, and
  `requirements.txt` is made from it with `pip-compile` (its header gives the command), every package
  pinned and hashed, which the image installs with `--require-hashes`. Dependabot proposes updates. Keep
  `anki` in `requirements.in` at the version the sync server runs (`ANKI_VERSION`;
  `tests/test_anki_version.py` checks both files).
- **A merge to `main` that touches `server/` deploys itself**: the rule is in `CLAUDE.md`, since it
  holds for every server.
