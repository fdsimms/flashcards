import type { StageCounts } from './stats';
import { parseAssignment, parseSubject, type Assignment, type Subject } from './subjects';
import { nextStage, parseSrsSystem, type SrsSystem } from './srs';
import { createPacer, retryDelay, type Pacer } from './pace';
import type { Outcome } from './session';

/**
 * The user's own WaniKani account, over WaniKani's API (revision 20170710), with the token they
 * made on wanikani.com. Reads need any token; sending answers needs one with "reviews:create" and
 * "assignments:start" checked. Nothing from Franki goes with the requests but the answers.
 *
 * Request shapes were checked against @bachmacintosh/wanikani-api-types 1.8.0, not the live API
 * (its docs weren't reachable when this was written).
 */

export const API_BASE = 'https://api.wanikani.com/v2';
const API_REVISION = '20170710';
/** The whole request, the body included: a subjects page is large, and a body that stalls mid-download must fail, not wait forever. */
const REQUEST_TIMEOUT_MS = 30_000;
/** Subject ids per request: well under any URL length limit. */
const IDS_PER_REQUEST = 200;
/**
 * A collection is read at most this many pages, so a runaway `next_url` can't loop forever: 20,000
 * assignments at 500 a page, twice what WaniKani has items. Past it the read fails, rather than
 * quietly using part of the list.
 */
const MAX_PAGES = 40;

/** Why a request failed, in terms a screen can say something about. */
export type WaniKaniProblem =
  /** The token is wrong or was revoked. */
  | 'unauthorized'
  /** The token can read but isn't allowed to send answers or start lessons. */
  | 'forbidden'
  | 'rateLimited'
  /** WaniKani refused this answer (the item isn't up for review any more, say). Sending it again won't help. */
  | 'rejected'
  /** No answer, or a server error: worth trying again later. */
  | 'unavailable';

export class WaniKaniError extends Error {
  constructor(readonly problem: WaniKaniProblem, readonly status?: number) {
    super(problem);
  }
}

export function problemForStatus(status: number): WaniKaniProblem {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 429) return 'rateLimited';
  if (status === 404 || status === 409 || status === 422) return 'rejected';
  return 'unavailable';
}

/** What a problem means to the person, and what to do. */
export function problemText(problem: WaniKaniProblem): string {
  switch (problem) {
    case 'unauthorized': return "WaniKani didn't accept the token. Make a new one on wanikani.com and enter it in Settings, WaniKani.";
    case 'forbidden': return 'This token can only read. Make one on wanikani.com with "reviews:create" and "assignments:start" checked, and enter it in Settings, WaniKani.';
    case 'rateLimited': return 'WaniKani asked Franki to slow down. Try again in a minute.';
    case 'rejected': return "WaniKani didn't take this answer: the item may have been reviewed somewhere else.";
    case 'unavailable': return "Couldn't reach WaniKani. Check your connection, then try again.";
  }
}

export interface WaniKaniUser {
  username: string;
  level: number;
  /** Levels the subscription opens: 3 on a free account. Items above it must not be studied. */
  maxLevel: number;
  onVacation: boolean;
  /** Lessons shown before each quiz (the account's lesson batch size). */
  lessonBatch: number;
}

export function parseUser(body: unknown): WaniKaniUser | null {
  const d = (body as { data?: Record<string, unknown> })?.data;
  if (!d || typeof d.username !== 'string' || typeof d.level !== 'number') return null;
  const sub = d.subscription as { max_level_granted?: unknown } | undefined;
  const batch = (d.preferences as { lessons_batch_size?: unknown } | undefined)?.lessons_batch_size;
  return {
    username: d.username,
    level: d.level,
    maxLevel: typeof sub?.max_level_granted === 'number' ? sub.max_level_granted : 60,
    onVacation: typeof d.current_vacation_started_at === 'string',
    lessonBatch: typeof batch === 'number' && batch >= 1 ? Math.min(Math.floor(batch), 10) : 5,
  };
}

/** How many assignments on a page were started (a lesson done) at or after `sinceMs`. */
export function startedSince(assignments: Assignment[], sinceMs: number): number {
  return assignments.filter((a) => a.startedAt && Date.parse(a.startedAt) >= sinceMs).length;
}

/** The request body for an outcome: a review with its wrong counts, or a lesson's start. */
export function outcomeRequest(o: Outcome): { method: 'POST' | 'PUT'; path: string; body: unknown } {
  if (o.kind === 'start') {
    return { method: 'PUT', path: `/assignments/${o.assignmentId}/start`, body: { assignment: { started_at: o.at } } };
  }
  return {
    method: 'POST', path: '/reviews',
    body: { review: { assignment_id: o.assignmentId, incorrect_meaning_answers: o.wrongMeaning, incorrect_reading_answers: o.wrongReading, created_at: o.at } },
  };
}

/** Filters WaniKani takes as a bare key ("?immediately_available_for_review"), not key=true. */
const BARE_FILTERS = new Set(['immediately_available_for_lessons', 'immediately_available_for_review', 'in_review']);

export function query(params: Record<string, string | number | boolean | number[] | string[] | undefined>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined) continue;
    if (BARE_FILTERS.has(k)) {
      if (v === true) parts.push(k);
      continue;
    }
    parts.push(`${k}=${encodeURIComponent(Array.isArray(v) ? v.join(',') : String(v))}`);
  }
  return parts.length ? `?${parts.join('&')}` : '';
}

/** WaniKani's Apprentice 1 to 4. */
const APPRENTICE_STAGES = [1, 2, 3, 4];

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface WaniKaniApi {
  user(): Promise<WaniKaniUser>;
  /** How many reviews and lessons are up now, and how many items are at Apprentice, without reading the items. */
  counts(maxLevel: number): Promise<{ reviews: number; lessons: number; apprentice: number }>;
  /** How many items are at Apprentice (stages 1 to 4): what the lesson limit is checked against. */
  apprenticeCount(maxLevel: number): Promise<number>;
  /** Items at Guru, Master, Enlightened and Burned (Apprentice is `apprenticeCount`), for the row's stage bar. */
  stageCounts(maxLevel: number): Promise<Omit<StageCounts, 'apprentice'>>;
  /** The kanji in `level`, and how many of them are at Guru or above: what reaching the next level needs. */
  levelKanji(level: number): Promise<{ total: number; passed: number }>;
  /**
   * The reviews that are up now or become available before `before`, as assignments, so the forecast can leave out
   * what the study screen leaves out (handed-off and skipped words), which WaniKani's own summary can't.
   */
  reviewsBefore(maxLevel: number, before: Date): Promise<Assignment[]>;
  /** Lessons done since `since` (the study day's start), here or anywhere else. */
  lessonsStartedSince(since: Date): Promise<number>;
  reviewsAvailable(maxLevel: number): Promise<Assignment[]>;
  lessonsAvailable(maxLevel: number): Promise<Assignment[]>;
  /** Vocabulary at Guru or above: what gets a production card. */
  passedVocabulary(maxLevel: number): Promise<Assignment[]>;
  /** Every item at Guru or above, radicals, kanji and vocabulary alike: what counts as learned for furigana. */
  passed(maxLevel: number): Promise<Assignment[]>;
  /** Every kanji WaniKani teaches, with its readings, at any level: what furigana splits a reading by. */
  kanji(): Promise<Subject[]>;
  subjects(ids: number[]): Promise<Subject[]>;
  srsSystems(): Promise<SrsSystem[]>;
  /** The user's own synonyms for each subject (study materials), by subject id. */
  synonyms(subjectIds: number[]): Promise<Map<number, string[]>>;
  /** Adds `synonym` to the user's own meaning synonyms for a subject (its study material, made if there isn't one). */
  addSynonym(subjectId: number, synonym: string): Promise<void>;
  /** Takes `synonym` off the user's own meaning synonyms for a subject; nothing happens when it isn't there. */
  removeSynonym(subjectId: number, synonym: string): Promise<void>;
  /** Sends a finished review or a lesson's start. */
  send(outcome: Outcome): Promise<void>;
  /** A pronunciation recording, for a production note's Audio field. */
  download(url: string): Promise<Uint8Array>;
  /** The same API for what a person is waiting on (the study screen's load): its requests go ahead of background reads in the pacer's queue. */
  urgent(): WaniKaniApi;
}

/**
 * `fetchFn` has no default: the app's goes through the connection guard (`guardedFetch`, src/ui/connection.ts).
 * Every request to the API is spaced by `pacer` (pace.ts), and one refused for the rate limit is tried once more after the reset.
 */
export function createWaniKaniApi(token: string, fetchFn: Fetch, pacer: Pacer = createPacer(), urgent = false): WaniKaniApi {
  async function request(url: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
    let { response, done } = await attempt(url, init);
    if (response.status === 429) {
      done();
      pacer.hold(retryDelay(response.headers?.get('RateLimit-Reset'), Date.now()));
      ({ response, done } = await attempt(url, init));
    }
    try {
      if (!response.ok) throw new WaniKaniError(problemForStatus(response.status), response.status);
      // Still under the timeout: aborting it also ends a body that stops arriving.
      return await response.json();
    } catch (e) {
      throw e instanceof WaniKaniError ? e : new WaniKaniError('unavailable');
    } finally {
      done();
    }
  }

  /** The response once its headers are in, and `done`, which stops the timeout once the caller has read what it wants of the body. */
  async function attempt(url: string, init: { method?: string; body?: unknown }): Promise<{ response: Response; done: () => void }> {
    // The wait comes before the timeout starts: time spent waiting for a slot isn't WaniKani being slow.
    await pacer.wait(urgent);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const done = () => clearTimeout(timeout);
    let response: Response;
    try {
      response = await fetchFn(url, {
        method: init.method ?? 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          'Wanikani-Revision': API_REVISION,
          Accept: 'application/json',
          ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
        signal: controller.signal,
      });
    } catch {
      done();
      throw new WaniKaniError('unavailable');
    }
    return { response, done };
  }

  const srsSystems = async () => (await collection('/spaced_repetition_systems')).map(parseSrsSystem).filter((s): s is SrsSystem => !!s);

  /**
   * Whether WaniKani already holds this very outcome, so sending it again was refused for that. Read off the
   * assignment: WaniKani keeps no review records, and `GET /reviews` always comes back empty. A lesson is there
   * when it started at the time sent. A review is there when the item is at the stage this answer leads to and
   * comes back one of that stage's intervals after it, down to the hour; a burned one, when it burned since.
   * Another app giving the same result within that hour passes too, and leaves the item the same.
   */
  async function alreadyThere(o: Outcome): Promise<boolean> {
    const body = await request(`${API_BASE}/assignments/${o.assignmentId}`) as {
      data?: { started_at?: unknown; srs_stage?: unknown; available_at?: unknown; burned_at?: unknown };
    };
    const data = body?.data;
    const time = (v: unknown) => (typeof v === 'string' ? Date.parse(v) : NaN);
    const at = Date.parse(o.at);
    if (o.kind === 'start') return Math.abs(time(data?.started_at) - at) < 1000;
    const stage = nextStage(o.srsStage, o.wrongMeaning + o.wrongReading);
    if (data?.srs_stage !== stage) return false;
    if (time(data.burned_at) > at - 1000) return true;
    const available = time(data.available_at);
    // Any system's interval: which one the subject uses would take another request, and the stage already matches.
    return (await srsSystems()).some((system) => {
      const interval = system.intervals[stage];
      if (typeof interval !== 'number') return false;
      const early = at + interval * 1000 - available;
      return early > -1000 && early < 3_600_000;
    });
  }

  /** Every page of a collection. */
  async function collection(path: string): Promise<unknown[]> {
    let url: string | null = `${API_BASE}${path}`;
    const out: unknown[] = [];
    for (let page = 0; url && page < MAX_PAGES; page++) {
      const body = await request(url) as { data?: unknown; pages?: { next_url?: unknown } };
      if (!Array.isArray(body?.data)) throw new WaniKaniError('unavailable');
      out.push(...body.data);
      const next = body.pages?.next_url;
      url = typeof next === 'string' && next.startsWith(API_BASE) ? next : null;
    }
    if (url) throw new WaniKaniError('unavailable');
    return out;
  }

  async function total(path: string): Promise<number> {
    const body = await request(`${API_BASE}${path}`) as { total_count?: unknown };
    if (typeof body?.total_count !== 'number') throw new WaniKaniError('unavailable');
    return body.total_count;
  }

  const levels = (maxLevel: number) => (maxLevel < 60 ? Array.from({ length: maxLevel }, (_, i) => i + 1) : undefined);
  const apprenticeCount = (maxLevel: number) => total(`/assignments${query({ srs_stages: APPRENTICE_STAGES, hidden: false, levels: levels(maxLevel) })}`);
  const assignments = async (params: Parameters<typeof query>[0]) => (await collection(`/assignments${query(params)}`))
    .map(parseAssignment).filter((a): a is Assignment => !!a && !a.hidden);

  /** Reads the word's study material (WaniKani keeps the synonyms there), then writes its synonyms back with `synonym` added or taken off. */
  async function changeSynonym(subjectId: number, synonym: string, remove: boolean): Promise<void> {
    const found = await collection(`/study_materials${query({ subject_ids: [subjectId] })}`);
    const existing = found.map((r) => r as { id?: unknown; data?: { subject_id?: unknown; meaning_synonyms?: unknown } })
      .find((r) => r?.data?.subject_id === subjectId && typeof r.id === 'number');
    const have = Array.isArray(existing?.data?.meaning_synonyms) ? existing!.data!.meaning_synonyms.filter((x): x is string => typeof x === 'string') : [];
    const key = (x: string) => x.trim().toLowerCase();
    const meaning_synonyms = remove ? have.filter((x) => key(x) !== key(synonym)) : have.some((x) => key(x) === key(synonym)) ? have : [...have, synonym];
    // Already as wanted: nothing to write.
    if (meaning_synonyms.length === have.length) return;
    if (existing) await request(`${API_BASE}/study_materials/${existing.id}`, { method: 'PUT', body: { study_material: { meaning_synonyms } } });
    else if (!remove) await request(`${API_BASE}/study_materials`, { method: 'POST', body: { study_material: { subject_id: subjectId, meaning_synonyms } } });
  }

  const api: WaniKaniApi = {
    urgent: () => (urgent ? api : createWaniKaniApi(token, fetchFn, pacer, true)),
    async user() {
      const user = parseUser(await request(`${API_BASE}/user`));
      if (!user) throw new WaniKaniError('unavailable');
      return user;
    },
    async counts(maxLevel) {
      const [reviews, lessons, apprentice] = await Promise.all([
        total(`/assignments${query({ immediately_available_for_review: true, hidden: false, levels: levels(maxLevel) })}`),
        total(`/assignments${query({ immediately_available_for_lessons: true, hidden: false, levels: levels(maxLevel) })}`),
        apprenticeCount(maxLevel),
      ]);
      return { reviews, lessons, apprentice };
    },
    apprenticeCount,
    async stageCounts(maxLevel) {
      const at = (srs_stages: number[]) => total(`/assignments${query({ srs_stages, hidden: false, levels: levels(maxLevel) })}`);
      const [guru, master, enlightened, burned] = await Promise.all([at([5, 6]), at([7]), at([8]), at([9])]);
      return { guru, master, enlightened, burned };
    },
    async levelKanji(level) {
      const [all, passed] = await Promise.all([
        total(`/subjects${query({ types: 'kanji', levels: [level], hidden: false })}`),
        total(`/assignments${query({ subject_types: 'kanji', levels: [level], srs_stages: [5, 6, 7, 8, 9], hidden: false })}`),
      ]);
      return { total: all, passed };
    },
    // A lesson not yet done has no `available_at`, so only started items come back.
    reviewsBefore: (maxLevel, before) => assignments({ available_before: before.toISOString(), hidden: false, levels: levels(maxLevel) }),
    async lessonsStartedSince(since) {
      // Assignments changed since the day began (reviews change them too), counted by when each was started.
      return startedSince(await assignments({ started: true, updated_after: since.toISOString() }), since.getTime());
    },
    reviewsAvailable: (maxLevel) => assignments({ immediately_available_for_review: true, hidden: false, levels: levels(maxLevel) }),
    lessonsAvailable: (maxLevel) => assignments({ immediately_available_for_lessons: true, hidden: false, levels: levels(maxLevel) }),
    // Not filtered by subject_types: the types it documents predate kana_vocabulary, and an unknown
    // value could fail the whole request. Radicals and kanji are dropped here instead.
    passedVocabulary: async (maxLevel) => (await assignments({ srs_stages: [5, 6, 7, 8, 9], hidden: false, levels: levels(maxLevel) }))
      .filter((a) => a.subjectType === 'vocabulary' || a.subjectType === 'kana_vocabulary'),
    passed: (maxLevel) => assignments({ srs_stages: [5, 6, 7, 8, 9], hidden: false, levels: levels(maxLevel) }),
    async kanji() {
      return (await collection(`/subjects${query({ types: 'kanji', hidden: false })}`)).map(parseSubject).filter((s): s is Subject => !!s);
    },
    async subjects(ids) {
      const out: Subject[] = [];
      for (let i = 0; i < ids.length; i += IDS_PER_REQUEST) {
        const page = await collection(`/subjects${query({ ids: ids.slice(i, i + IDS_PER_REQUEST) })}`);
        out.push(...page.map(parseSubject).filter((s): s is Subject => !!s));
      }
      return out;
    },
    srsSystems,
    async synonyms(subjectIds) {
      const out = new Map<number, string[]>();
      for (let i = 0; i < subjectIds.length; i += IDS_PER_REQUEST) {
        for (const r of await collection(`/study_materials${query({ subject_ids: subjectIds.slice(i, i + IDS_PER_REQUEST) })}`)) {
          const d = (r as { data?: { subject_id?: unknown; meaning_synonyms?: unknown } })?.data;
          if (typeof d?.subject_id === 'number' && Array.isArray(d.meaning_synonyms)) {
            out.set(d.subject_id, d.meaning_synonyms.filter((x): x is string => typeof x === 'string'));
          }
        }
      }
      return out;
    },
    addSynonym: (subjectId, synonym) => changeSynonym(subjectId, synonym, false),
    removeSynonym: (subjectId, synonym) => changeSynonym(subjectId, synonym, true),
    async send(outcome) {
      const r = outcomeRequest(outcome);
      try {
        await request(`${API_BASE}${r.path}`, { method: r.method, body: r.body });
      } catch (e) {
        // A refusal is "reviewed elsewhere" only when the answer isn't already there: one that got
        // through while its reply was lost (a timeout, the app suspended) is refused when sent again.
        if (e instanceof WaniKaniError && e.problem === 'rejected' && await alreadyThere(outcome)) return;
        throw e;
      }
    },
    async download(url) {
      let response: Response;
      try {
        response = await fetchFn(url);
      } catch {
        throw new WaniKaniError('unavailable');
      }
      if (!response.ok) throw new WaniKaniError('unavailable', response.status);
      return new Uint8Array(await response.arrayBuffer());
    },
  };
  return api;
}
