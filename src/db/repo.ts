import { isInDeck } from '../core/deckTree';
import type { Language } from '../reader/api';
import { renamedDeck } from '../core/deckNames';
import { parseAnswerButtons, type AnswerButtons } from '../core/answerButtons';
import { DEFAULT_COLLECTION_SETTINGS } from '../core/config';
import { isLinked, withoutPair, type ConfusedPair } from '../core/confusedPairs';
import type { Cram } from '../core/cram';
import type { PracticeRecord } from '../core/forms';
import { settledInLog } from '../core/progress';
import type { GrammarAnswer } from '../core/grammarDrills';
import { DEFAULT_FONT_SETTINGS, type FontSettings } from '../core/fonts';
import { DEFAULT_THAI_TEXT_SIZE, type ThaiTextSize } from '../core/script';
import { DEFAULT_FURIGANA_MODE, type FuriganaMode } from '../core/furigana';
import { parseVoiceSettings, type VoiceSettings } from '../core/voices';
import type { LessonDays, LessonKind } from '../tools/lessonKeys';
import type { Card, DeckParams, DeckSettings, Note, NoteType, ReviewLogEntry, CollectionSettings } from '../core/types';
import type { FrankiTable, RowScope, RowSnapshot } from './rowSnapshot';

export interface Repo {
  /**
   * Writes imported notes and their cards. A card already studied keeps its scheduling and
   * suspension; only a card still New is overwritten. `cards` must hold every card each note
   * generates now: an existing card of one of these notes that isn't in it is retired, and one
   * that is comes back.
   */
  upsertNotesAndCards(notes: Note[], cards: Card[]): Promise<void>;
  /**
   * Takes in a whole Anki collection, which is the record: every card in it gets Anki's
   * scheduling and suspension, studied here or not, and a card that came from Anki (has an
   * `ankiId`) but isn't in it any more is retired. Cards that didn't come from Anki are left alone.
   */
  applyAnkiCollection(notes: Note[], cards: Card[]): Promise<void>;
  listNotes(): Promise<Note[]>;
  /** Removes a note with its cards, their logged answers and its forms practice. */
  deleteNote(id: string): Promise<void>;
  getNote(id: string): Promise<Note | undefined>;
  /** Removes notes with their cards, and cards of other notes, with their logged answers (a deleted deck's, `deckDeletion`). */
  deleteNotesAndCards(noteIds: string[], cardIds: string[]): Promise<void>;
  /** The rows in `scope`, exactly as stored (ids too), for Undo and Redo (src/db/rowSnapshot.ts). */
  snapshotRows(scope: RowScope): Promise<RowSnapshot>;
  /** Puts `rows` in place of the rows in `scope`, in one transaction. */
  restoreRows(scope: RowScope, rows: RowSnapshot): Promise<void>;
  /**
   * Renames a deck and every deck under it ("A" to "C" makes "A::B" "C::B"): in notes, in cards
   * (their own deck and filtered deck), and the deck settings and Anki settings kept by name.
   */
  renameDeck(from: string, to: string): Promise<void>;
  /** Drops the settings and Anki settings kept for a deck and every deck under it, once it's deleted. */
  forgetDeck(deck: string): Promise<void>;
  /** Every card, or the cards of `deck` and all its subdecks. */
  listCards(deck?: string): Promise<Card[]>;
  saveCard(card: Card): Promise<void>;
  /** Saves only whether the card is suspended, buried or flagged (`CardState`), leaving its schedule as stored: `card` may be an older copy. */
  saveCardState(card: Card): Promise<void>;
  /** Logs an answer and returns its id, which `deleteReview` takes to undo it. */
  addReview(entry: ReviewLogEntry): Promise<number>;
  deleteReview(id: number): Promise<void>;
  /** Answers logged here at or after `since`, oldest first (for stats). */
  listReviews(since: Date): Promise<ReviewLogEntry[]>;
  /** The ids of the cards an answer logged here has settled since they were last new (`settledInLog`, src/core/progress.ts). */
  listSettledOnce(): Promise<Set<string>>;
  /**
   * Every answer logged here on a card that has had a reason chosen (`ReviewLogEntry.miss`), oldest
   * first, with that reason if the answer had one: what a card's "Last time" reminder is read from.
   */
  listMissAnswers(): Promise<{ cardId: string; reviewedAt: string; miss?: string }[]>;
  /** Replaces the FSRS settings of the decks given; other decks keep theirs. */
  saveDeckParams(params: Map<string, DeckParams>): Promise<void>;
  listDeckParams(): Promise<Map<string, DeckParams>>;
  /** Replaces the note types given, by name; others are kept. */
  saveNoteTypes(types: NoteType[]): Promise<void>;
  listNoteTypes(): Promise<Map<string, NoteType>>;
  /** Settings made in the app, by deck. An import never touches these. */
  listDeckSettings(): Promise<Map<string, DeckSettings>>;
  saveDeckSettings(deck: string, settings: DeckSettings): Promise<void>;
  /** Which answer buttons Review shows, for every deck. This phone's own: a backup doesn't carry it. */
  answerButtons(): Promise<AnswerButtons>;
  saveAnswerButtons(choice: AnswerButtons): Promise<void>;
  /** The Anki collection's scheduling settings, as last imported or synced; Anki's defaults before that. */
  collectionSettings(): Promise<CollectionSettings>;
  saveCollectionSettings(settings: CollectionSettings): Promise<void>;
  /** Whether a revealed card can be swiped to answer it (right Good, left Again). Off by default; this phone's own. */
  swipeToRate(): Promise<boolean>;
  saveSwipeToRate(on: boolean): Promise<void>;
  /** Review's taps and swipes, as saved (src/core/gestures.ts reads them, `gesturesFrom`); null before any are. */
  gestures(): Promise<string | null>;
  saveGestures(json: string): Promise<void>;
  /** Whether a card's romanization and translation show without a tap. Off by default; this phone's own. */
  showCardHints(): Promise<boolean>;
  saveShowCardHints(on: boolean): Promise<void>;
  /** Whether the answer side shows the word's reading and pronunciation without a tap, the rest of the hints still waiting for one. On unless turned off; this phone's own. */
  showAnswerReading(): Promise<boolean>;
  saveShowAnswerReading(on: boolean): Promise<void>;
  /** Whether a new word's first answer side asks for the learner's own hook (`asksOwnHook`). On unless turned off. */
  askOwnHook(): Promise<boolean>;
  saveAskOwnHook(on: boolean): Promise<void>;
  /** Whether a card that shows the English asks for the word to be said or typed before its answer (src/ui/ReviewAsk.tsx). On unless turned off; this phone's own. */
  answerFirst(): Promise<boolean>;
  saveAnswerFirst(on: boolean): Promise<void>;
  /** The languages Answer before you see it leaves out (src/core/answerFirst.ts). None until turned off; this phone's own. */
  answerFirstOff(): Promise<Language[]>;
  saveAnswerFirstOff(languages: readonly Language[]): Promise<void>;
  /** Whether such a card starts listening by itself, with Answer by speaking on. Off until turned on; this phone's own. */
  listenByItself(): Promise<boolean>;
  saveListenByItself(on: boolean): Promise<void>;
  /** Whether a card's front says how many meanings the answer has (`senseCountLabel`). On unless turned off; this phone's own. */
  showSenseCount(): Promise<boolean>;
  saveShowSenseCount(on: boolean): Promise<void>;
  /** Whether a card asking for a noun underlines its English in the noun's gender color (`genderCue`, cards.ts). Off until turned on, since it gives part of the answer away; this phone's own. */
  showGenderCue(): Promise<boolean>;
  saveShowGenderCue(on: boolean): Promise<void>;
  /** Whether answers can be spoken (src/core/speaking.ts). Off until turned on: speech may go to Apple. */
  answerBySpeaking(): Promise<boolean>;
  saveAnswerBySpeaking(on: boolean): Promise<void>;
  /** How large Thai text is drawn on a card. Large by default; this phone's own. */
  thaiTextSize(): Promise<ThaiTextSize>;
  saveThaiTextSize(size: ThaiTextSize): Promise<void>;
  /** Where a Japanese word's reading is set above its kanji once the answer shows (src/core/furigana.ts). Off by default; this phone's own. */
  furiganaMode(): Promise<FuriganaMode>;
  saveFuriganaMode(mode: FuriganaMode): Promise<void>;
  /** The app's font choice (src/core/fonts.ts). */
  fontSettings(): Promise<FontSettings>;
  saveFontSettings(settings: FontSettings): Promise<void>;
  /** Logs one answered forms practice prompt. Franki's own: never written to Anki. */
  addPractice(record: PracticeRecord): Promise<void>;
  /** Sets a logged prompt right or wrong (by note, form and time): a typed answer the user marked correct, or took back, so no miss is left behind. */
  markPractice(record: PracticeRecord, correct: boolean): Promise<void>;
  /** Forms practice logged at or after `since` (all of it without), oldest first. */
  listPractice(since?: Date): Promise<PracticeRecord[]>;
  /** Grammar drills' answers (src/core/grammarDrills.ts): Franki's own, never sent to Anki. */
  addGrammarAnswer(answer: GrammarAnswer): Promise<void>;
  /** Sets a logged grammar answer right or wrong (by point, drill and time): a typed answer the user marked correct, or took back. */
  markGrammarAnswer(answer: GrammarAnswer, correct: boolean): Promise<void>;
  listGrammarAnswers(): Promise<GrammarAnswer[]>;
  /** Words linked as ones the learner mixes up (src/core/confusedPairs.ts): Franki's own, never sent to Anki. Earliest first. */
  listConfusedPairs(): Promise<ConfusedPair[]>;
  /** Links two notes; one already linked stays as it was. */
  saveConfusedPair(pair: ConfusedPair): Promise<void>;
  /** Takes the link between two notes away. */
  deleteConfusedPair(x: string, y: string): Promise<void>;
  /** Crams (src/core/cram.ts), oldest first: Franki's own, never sent to Anki (their words are tagged notes, which are). */
  listCrams(): Promise<Cram[]>;
  /** Saves a cram, replacing the one with its id. */
  saveCram(cram: Cram): Promise<void>;
  deleteCram(id: string): Promise<void>;
  /** Whether forms practice is answered by picking or typing: the last choice made. This phone's own. */
  formsAnswerMode(): Promise<'pick' | 'type'>;
  saveFormsAnswerMode(mode: 'pick' | 'type'): Promise<void>;
  /** When the owner chose Not yet on each grammar point's Know it suggestion, by point id (ISO). */
  grammarHintsDismissed(): Promise<Record<string, string>>;
  saveGrammarHintsDismissed(dismissed: Record<string, string>): Promise<void>;
  /** The tenses whose conjugation tables have been practiced, as `language|tense` (conjugationTables.ts). */
  formTablesDone(): Promise<string[]>;
  saveFormTableDone(key: string): Promise<void>;
  /** The study days a new table was last practiced or put off, a verb's and a noun's or adjective's (tableHolds.ts). */
  formTableDays(): Promise<LessonDays>;
  saveFormTableDay(kind: LessonKind, day: string): Promise<void>;
  /** The text-to-speech voice and speed chosen for each language. This phone's own: a backup doesn't carry it. */
  voiceSettings(): Promise<VoiceSettings>;
  saveVoiceSettings(settings: VoiceSettings): Promise<void>;
}

/** Simple in-memory repo, used by tests and as a reference implementation. */
export class MemoryRepo implements Repo {
  notes = new Map<string, Note>();
  cards = new Map<string, Card>();
  reviews = new Map<number, ReviewLogEntry>();
  private nextReviewId = 1;
  deckParams = new Map<string, DeckParams>();
  noteTypes = new Map<string, NoteType>();
  deckSettings = new Map<string, DeckSettings>();
  answerButtonsSetting: string | null = null;
  swipeToRateSetting = false;
  showCardHintsSetting = false;
  showAnswerReadingSetting = true;
  askOwnHookSetting = true;
  answerFirstSetting = true;
  answerFirstOffSetting: Language[] = [];
  listenByItselfSetting = false;
  showSenseCountSetting = true;
  showGenderCueSetting = false;
  answerBySpeakingSetting = false;
  thaiTextSizeSetting: ThaiTextSize = DEFAULT_THAI_TEXT_SIZE;
  furiganaSetting: FuriganaMode = DEFAULT_FURIGANA_MODE;
  fontSettingsValue: FontSettings = DEFAULT_FONT_SETTINGS;
  practice: PracticeRecord[] = [];
  grammarAnswers: GrammarAnswer[] = [];
  confusedPairs: ConfusedPair[] = [];
  crams = new Map<string, Cram>();
  formsAnswerModeSetting: 'pick' | 'type' = 'pick';
  grammarHintsDismissedSetting: Record<string, string> = {};
  voiceSettingsValue = '{}';

  async upsertNotesAndCards(notes: Note[], cards: Card[]) {
    for (const n of notes) this.notes.set(n.id, n);
    const incoming = new Set(cards.map((c) => c.id));
    const noteIds = new Set(notes.map((n) => n.id));
    for (const [id, c] of this.cards) {
      if (noteIds.has(c.noteId) && !incoming.has(id)) this.cards.set(id, { ...c, retired: true });
    }
    for (const c of cards) {
      // Same rule as the SQLite repo: re-importing never resets a card already studied here.
      const existing = this.cards.get(c.id);
      if (existing && existing.sched.state !== 0) {
        this.cards.set(c.id, {
          ...existing, retired: false, deck: c.deck, filteredDeck: c.filteredDeck, position: c.position,
          ankiMod: c.ankiMod, filteredDue: c.filteredDue, previewDue: c.previewDue,
          // As the SQLite repo's COALESCE: an import that doesn't carry the Anki id (a TSV) keeps it.
          ankiId: c.ankiId ?? existing.ankiId,
        });
        continue;
      }
      // Suspension, a flag and a bury stay as they are, as in the SQLite repo: no caller here carries one.
      this.cards.set(c.id, existing
        ? { ...c, retired: false, ankiId: c.ankiId ?? existing.ankiId, suspended: existing.suspended, flag: existing.flag, buriedAt: existing.buriedAt }
        : { ...c, retired: false });
    }
  }
  async applyAnkiCollection(notes: Note[], cards: Card[]) {
    for (const n of notes) this.notes.set(n.id, n);
    const incoming = new Set(cards.map((c) => c.id));
    for (const [id, c] of this.cards) {
      if (c.ankiId && !incoming.has(id)) this.cards.set(id, { ...c, retired: true });
    }
    for (const c of cards) this.cards.set(c.id, { ...c, retired: false });
  }
  async listNotes() { return [...this.notes.values()]; }
  async deleteNote(id: string) {
    this.notes.delete(id);
    const cardIds = new Set([...this.cards.values()].filter((c) => c.noteId === id).map((c) => c.id));
    for (const cid of cardIds) this.cards.delete(cid);
    for (const [rid, r] of this.reviews) if (cardIds.has(r.cardId)) this.reviews.delete(rid);
    this.practice = this.practice.filter((p) => p.noteId !== id);
    this.confusedPairs = this.confusedPairs.filter((p) => p.a !== id && p.b !== id);
  }
  async getNote(id: string) { return this.notes.get(id); }
  async deleteNotesAndCards(noteIds: string[], cardIds: string[]) {
    for (const id of noteIds) await this.deleteNote(id);
    const gone = new Set(cardIds);
    for (const id of gone) this.cards.delete(id);
    for (const [rid, r] of this.reviews) if (gone.has(r.cardId)) this.reviews.delete(rid);
  }
  // Rows as the SQLite repo's tables would hold them, apart from their columns' names: a review keeps its id.
  private memoryRows(table: FrankiTable, scope: RowScope): object[] {
    const notes = new Set(scope.noteIds ?? []);
    const decks = new Set(scope.decks ?? []);
    const cardsOf = () => new Set([...this.cards.values()].filter((c) => notes.has(c.noteId)).map((c) => c.id));
    switch (table) {
      case 'notes': return [...this.notes.values()].filter((n) => notes.has(n.id));
      case 'cards': return [...this.cards.values()].filter((c) => notes.has(c.noteId));
      case 'reviews': { const ids = cardsOf(); return [...this.reviews].filter(([, r]) => ids.has(r.cardId)).map(([id, r]) => ({ id, entry: r })); }
      case 'form_practice': return this.practice.filter((p) => notes.has(p.noteId));
      case 'confused_pairs': return this.confusedPairs.filter((p) => notes.has(p.a) || notes.has(p.b));
      case 'deck_params': return [...this.deckParams].filter(([d]) => decks.has(d)).map(([deck, params]) => ({ deck, params }));
      case 'deck_settings': return [...this.deckSettings].filter(([d]) => decks.has(d)).map(([deck, settings]) => ({ deck, settings }));
      // Of the settings, only the collection's are kept by key here, as the SQLite repo keeps them.
      case 'settings': return (scope.settingKeys ?? []).includes('collection_settings') ? [{ key: 'collection_settings', value: this.collectionSettingsValue }] : [];
    }
  }
  async snapshotRows(scope: RowScope) {
    const out: RowSnapshot = {};
    for (const t of scope.tables) out[t] = structuredClone(this.memoryRows(t, scope)) as Record<string, unknown>[];
    return out;
  }
  async restoreRows(scope: RowScope, rows: RowSnapshot) {
    const has = (t: FrankiTable) => scope.tables.includes(t);
    const notes = new Set(scope.noteIds ?? []);
    const decks = new Set(scope.decks ?? []);
    // Reviews first, while their cards still say which notes they're of.
    if (has('reviews')) for (const r of this.memoryRows('reviews', scope) as { id: number }[]) this.reviews.delete(r.id);
    if (has('form_practice')) this.practice = this.practice.filter((p) => !notes.has(p.noteId));
    if (has('confused_pairs')) this.confusedPairs = this.confusedPairs.filter((p) => !notes.has(p.a) && !notes.has(p.b));
    if (has('cards')) for (const [id, c] of this.cards) if (notes.has(c.noteId)) this.cards.delete(id);
    if (has('notes')) for (const id of notes) this.notes.delete(id);
    if (has('deck_params')) for (const d of decks) this.deckParams.delete(d);
    if (has('deck_settings')) for (const d of decks) this.deckSettings.delete(d);
    const put = structuredClone(rows) as RowSnapshot;
    for (const n of (put.notes ?? []) as unknown as Note[]) this.notes.set(n.id, n);
    for (const c of (put.cards ?? []) as unknown as Card[]) this.cards.set(c.id, c);
    for (const r of (put.reviews ?? []) as { id: number; entry: ReviewLogEntry }[]) {
      this.reviews.set(r.id, r.entry);
      this.nextReviewId = Math.max(this.nextReviewId, r.id + 1);
    }
    this.practice.push(...((put.form_practice ?? []) as unknown as PracticeRecord[]));
    this.confusedPairs.push(...((put.confused_pairs ?? []) as unknown as ConfusedPair[]));
    for (const r of (put.deck_params ?? []) as { deck: string; params: DeckParams }[]) this.deckParams.set(r.deck, r.params);
    for (const r of (put.deck_settings ?? []) as { deck: string; settings: DeckSettings }[]) this.deckSettings.set(r.deck, r.settings);
    for (const r of (put.settings ?? []) as { key: string; value: CollectionSettings }[]) if (r.key === 'collection_settings') this.collectionSettingsValue = r.value;
  }
  async renameDeck(from: string, to: string) {
    const rename = (d: string) => renamedDeck(d, from, to) ?? d;
    for (const [id, n] of this.notes) this.notes.set(id, { ...n, deck: rename(n.deck) });
    for (const [id, c] of this.cards) {
      this.cards.set(id, { ...c, deck: c.deck === undefined ? undefined : rename(c.deck), filteredDeck: c.filteredDeck === undefined ? undefined : rename(c.filteredDeck) });
    }
    // The answers too, or the renamed deck would offer today's limit again.
    for (const [id, r] of this.reviews) if (r.deck !== undefined) this.reviews.set(id, { ...r, deck: rename(r.deck) });
    for (const map of [this.deckParams, this.deckSettings] as Map<string, unknown>[]) {
      for (const [d, v] of [...map].filter(([d]) => isInDeck(d, from))) { map.delete(d); map.set(rename(d), v); }
    }
  }
  async forgetDeck(deck: string) {
    for (const map of [this.deckParams, this.deckSettings] as Map<string, unknown>[]) {
      for (const d of [...map.keys()]) if (isInDeck(d, deck)) map.delete(d);
    }
  }
  async listCards(deck?: string) {
    const all = [...this.cards.values()];
    return deck ? all.filter((c) => isInDeck(this.notes.get(c.noteId)?.deck ?? '', deck)) : all;
  }
  async saveCard(card: Card) { this.cards.set(card.id, card); }
  async saveCardState({ id, suspended, buriedAt, flag, ankiMod }: Card) {
    const stored = this.cards.get(id);
    if (stored) this.cards.set(id, { ...stored, suspended, buriedAt, flag, ankiMod });
  }
  async addReview(entry: ReviewLogEntry) {
    const id = this.nextReviewId++;
    this.reviews.set(id, entry);
    return id;
  }
  async deleteReview(id: number) { this.reviews.delete(id); }
  async answerButtons() { return parseAnswerButtons(this.answerButtonsSetting); }
  async saveAnswerButtons(choice: AnswerButtons) { this.answerButtonsSetting = choice; }
  collectionSettingsValue: CollectionSettings = DEFAULT_COLLECTION_SETTINGS;
  async collectionSettings() { return this.collectionSettingsValue; }
  async saveCollectionSettings(settings: CollectionSettings) { this.collectionSettingsValue = settings; }
  async swipeToRate() { return this.swipeToRateSetting; }
  async saveSwipeToRate(on: boolean) { this.swipeToRateSetting = on; }
  gesturesSetting: string | null = null;
  async gestures() { return this.gesturesSetting; }
  async saveGestures(json: string) { this.gesturesSetting = json; }
  async showCardHints() { return this.showCardHintsSetting; }
  async saveShowCardHints(on: boolean) { this.showCardHintsSetting = on; }
  async showAnswerReading() { return this.showAnswerReadingSetting; }
  async saveShowAnswerReading(on: boolean) { this.showAnswerReadingSetting = on; }
  async askOwnHook() { return this.askOwnHookSetting; }
  async saveAskOwnHook(on: boolean) { this.askOwnHookSetting = on; }
  async answerFirst() { return this.answerFirstSetting; }
  async saveAnswerFirst(on: boolean) { this.answerFirstSetting = on; }
  async answerFirstOff() { return [...this.answerFirstOffSetting]; }
  async saveAnswerFirstOff(languages: readonly Language[]) { this.answerFirstOffSetting = [...languages]; }
  async listenByItself() { return this.listenByItselfSetting; }
  async saveListenByItself(on: boolean) { this.listenByItselfSetting = on; }
  async showSenseCount() { return this.showSenseCountSetting; }
  async saveShowSenseCount(on: boolean) { this.showSenseCountSetting = on; }
  async showGenderCue() { return this.showGenderCueSetting; }
  async saveShowGenderCue(on: boolean) { this.showGenderCueSetting = on; }
  async answerBySpeaking() { return this.answerBySpeakingSetting; }
  async saveAnswerBySpeaking(on: boolean) { this.answerBySpeakingSetting = on; }
  async thaiTextSize() { return this.thaiTextSizeSetting; }
  async saveThaiTextSize(size: ThaiTextSize) { this.thaiTextSizeSetting = size; }
  async furiganaMode() { return this.furiganaSetting; }
  async saveFuriganaMode(mode: FuriganaMode) { this.furiganaSetting = mode; }
  async fontSettings() { return this.fontSettingsValue; }
  async saveFontSettings(settings: FontSettings) { this.fontSettingsValue = settings; }
  async addPractice(record: PracticeRecord) { this.practice.push({ ...record }); }
  async markPractice(record: PracticeRecord, correct: boolean) {
    for (const p of this.practice) {
      if (p.noteId === record.noteId && p.key === record.key && p.practicedAt === record.practicedAt) p.correct = correct;
    }
  }
  async listPractice(since?: Date) {
    return this.practice
      .filter((p) => !since || new Date(p.practicedAt) >= since)
      .sort((a, b) => a.practicedAt.localeCompare(b.practicedAt));
  }
  async addGrammarAnswer(answer: GrammarAnswer) { this.grammarAnswers.push({ ...answer }); }
  async markGrammarAnswer(answer: GrammarAnswer, correct: boolean) {
    for (const a of this.grammarAnswers) {
      if (a.pointId === answer.pointId && a.drillId === answer.drillId && a.answeredAt === answer.answeredAt) a.correct = correct;
    }
  }
  async listGrammarAnswers() { return [...this.grammarAnswers].sort((a, b) => a.answeredAt.localeCompare(b.answeredAt)); }
  async listConfusedPairs() { return [...this.confusedPairs].sort((x, y) => x.linkedAt.localeCompare(y.linkedAt)); }
  async saveConfusedPair(pair: ConfusedPair) {
    if (!isLinked(this.confusedPairs, pair.a, pair.b)) this.confusedPairs.push({ ...pair });
  }
  async deleteConfusedPair(x: string, y: string) { this.confusedPairs = withoutPair(this.confusedPairs, x, y); }
  async listCrams() { return [...this.crams.values()].map((c) => structuredClone(c)).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }
  async saveCram(cram: Cram) { this.crams.set(cram.id, structuredClone(cram)); }
  async deleteCram(id: string) { this.crams.delete(id); }
  async formsAnswerMode() { return this.formsAnswerModeSetting; }
  async saveFormsAnswerMode(mode: 'pick' | 'type') { this.formsAnswerModeSetting = mode; }
  formTablesDoneSetting: string[] = [];
  async formTablesDone() { return [...this.formTablesDoneSetting]; }
  async saveFormTableDone(key: string) { if (!this.formTablesDoneSetting.includes(key)) this.formTablesDoneSetting.push(key); }
  formTableDaysSetting: LessonDays = {};
  async formTableDays() { return { ...this.formTableDaysSetting }; }
  async saveFormTableDay(kind: LessonKind, day: string) { this.formTableDaysSetting = { ...this.formTableDaysSetting, [kind]: day }; }
  async grammarHintsDismissed() { return { ...this.grammarHintsDismissedSetting }; }
  async saveGrammarHintsDismissed(dismissed: Record<string, string>) { this.grammarHintsDismissedSetting = { ...dismissed }; }
  // Kept as JSON text, as the SQLite repo keeps it, so a read never hands back the saved object itself.
  async voiceSettings() { return parseVoiceSettings(this.voiceSettingsValue); }
  async saveVoiceSettings(settings: VoiceSettings) { this.voiceSettingsValue = JSON.stringify(settings); }
  async listMissAnswers() {
    const withMiss = new Set([...this.reviews.values()].filter((r) => r.miss).map((r) => r.cardId));
    return [...this.reviews].sort(([a], [b]) => a - b)
      .filter(([, r]) => withMiss.has(r.cardId))
      .map(([, r]) => ({ cardId: r.cardId, reviewedAt: r.reviewedAt, ...(r.miss ? { miss: r.miss } : {}) }));
  }
  async listSettledOnce() {
    return settledInLog(this.reviews.values());
  }
  async listReviews(since: Date) {
    return [...this.reviews.values()]
      .filter((r) => new Date(r.reviewedAt) >= since)
      .sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
  }
  async saveDeckParams(params: Map<string, DeckParams>) {
    for (const [deck, p] of params) this.deckParams.set(deck, p);
  }
  async listDeckParams() { return new Map(this.deckParams); }
  async saveNoteTypes(types: NoteType[]) {
    for (const t of types) this.noteTypes.set(t.name, t);
  }
  async listNoteTypes() { return new Map(this.noteTypes); }
  async listDeckSettings() { return new Map(this.deckSettings); }
  async saveDeckSettings(deck: string, settings: DeckSettings) { this.deckSettings.set(deck, settings); }
}
