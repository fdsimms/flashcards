import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import { noteWithExample } from '../../core/grammar';
import { ApiError, type Api, type GrammarChoice, type GrammarList, type GrammarPoint, type GrammarSetting } from '../../reader/api';
import { DEFAULT_MAX_PRACTICE, grammarChoiceOptions, jlptName, seenLine } from '../../reader/grammar';
import { Ghost, Real } from '../Ghost';
import { EmptyState, ErrorNote, HeaderAction, Help, Icon, Screen, SECTION_GAP, Segments, Tag, Tappable, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { haptic } from '../haptics';
import { GrammarCardState } from './GrammarCardState';
import { ReadGrammarLevel } from './ReadGrammarLevel';
import { hairline, space, type, usePaper, useTheme } from '../theme';

/**
 * The current language's grammar points, each practiced (used at least twice in every text), known
 * (allowed, and the least seen worked in), not known (kept out) or not set yet (allowed at most
 * twice a text, and marked in the reader). The stored states are practice, normal, avoid and none.
 * Under each, how often it came up in the texts read, and above them the known points the next
 * texts are asked to work in (docs/read-and-listen/architecture.md, Grammar).
 */


/** Where on the screen a point's choice was changed: its row in Practicing, in Seen least, or in the full list. */
type Where = 'practicing' | 'least' | 'list';

export function ReadGrammar({ api, dayStartsAtHour, onOpenPoint }: { api: Api; dayStartsAtHour: number; onOpenPoint: (id: string) => void }) {
  const c = usePaper();
  const [list, setList] = useState<GrammarList | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A change that failed, shown under the row it was made on: the list is long, and a message at the top would be out of sight.
  const [failed, setFailed] = useState<{ id: string; where: Where; message: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setList(await api.grammar());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load the grammar list.");
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const choose = async (id: string, state: GrammarSetting, where: Where) => {
    const before = list;
    setList((l) => l && { ...l, points: l.points.map((p) => (p.id === id && state !== 'unset' ? { ...p, state } : p)) });
    setFailed(null);
    try {
      setList(await api.setGrammar(id, state));
    } catch (e) {
      setList(before);
      setFailed({ id, where, message: e instanceof ApiError ? e.message : "Couldn't change that. Try again." });
    }
  };
  const failure = (id: string, where: Where) => (failed?.id === id && failed.where === where ? <ErrorNote message={failed.message} /> : null);

  const now = new Date();
  const points = list?.points ?? null;
  const least = (list?.least ?? []).map((id) => points?.find((p) => p.id === id)).filter((p) => p !== undefined);
  // At the limit the server refuses another Practice, so the suggestions don't offer one.
  const practicing = (points ?? []).filter((p) => p.state === 'practice');
  const max = list?.max_practice ?? DEFAULT_MAX_PRACTICE;
  const full = practicing.length >= max;
  return (
    <Screen title="Grammar">
      <SheetScroll gap={SECTION_GAP}>
        <Help>
          {`Practice: used at least twice in every text, at most ${max} at a time. Know it: used freely, and the ones you've seen least are worked into texts. Don't know it: kept out of texts. Not set: at most 2 uses in a text, underlined and explained. Applies to texts written from now on.`}
        </Help>
        {list?.follows_cards ? (
          <Help>
            {"A grammar point with a grammar card follows it: Practice while you're learning the card, Know it once your memory of it holds, and back to Practice if it fades. A point whose card you haven't started is Not set. Only points without a card can be set here."}
          </Help>
        ) : null}
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {points === null && !error ? <GrammarSkeleton /> : null}
        {points && points.length === 0 ? <EmptyState icon="text.book.closed" title="No grammar points yet" body="There are none for this language yet." /> : null}
        {points ? <ReadGrammarLevel api={api} points={points} onList={setList} /> : null}
        {points && points.length > 0 ? (
          <View style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.s }}>
              <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>Practicing</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${practicing.length} of ${max}`}</Text>
            </View>
            {practicing.length === 0 ? (
              <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing is being practiced. A grammar point is practiced while you learn its card.</Text>
            ) : (
              <>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>Used at least twice in every text. A point with a grammar card leaves Practice once its card holds.</Text>
                {practicing.map((p) => (
                  <ShortRow
                    key={p.id}
                    name={p.name}
                    seen={p.seen ? seenLine(p.seen, p.state, now, dayStartsAtHour, true) : null}
                    action={p.has_card ? null : <HeaderAction label="Know it" accessibilityLabel={`Set ${p.name} to Know it`} onPress={() => choose(p.id, 'normal', 'practicing')} />}
                    failure={failure(p.id, 'practicing')}
                  />
                ))}
              </>
            )}
          </View>
        ) : null}
        {least.length > 0 ? (
          <View style={{ gap: space.s }}>
            <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>Seen least of what you know</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>
              {full
                ? 'These are being worked into your next texts. Remove a practiced grammar point above to practice one of these.'
                : 'These are being worked into your next texts.'}
            </Text>
            {least.map((p) => (
              <ShortRow
                key={p.id}
                name={p.name}
                seen={p.seen ? seenLine(p.seen, p.state, now, dayStartsAtHour, true) : null}
                action={full || p.has_card ? null : <HeaderAction label="Practice" accessibilityLabel={`Practice ${p.name}`} onPress={() => choose(p.id, 'practice', 'least')} />}
                failure={failure(p.id, 'least')}
              />
            ))}
          </View>
        ) : null}
        {points && points.length > 0 ? (
          <View>
            <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>All grammar points</Text>
            {points.map((p, i) => (
              <PointRow key={p.id} first={i === 0} point={p} seen={seenLine(p.seen, p.state, now, dayStartsAtHour)} onOpen={() => { haptic.tap(); onOpenPoint(p.id); }}>
                {p.has_card ? (
                  <GrammarCardState state={p.state} card={p.card} />
                ) : (
                  /* A point not set yet has no segment selected. */
                  <Segments<GrammarChoice | 'unset'>
                    style={{ marginTop: space.s }}
                    options={grammarChoiceOptions(p.name, p.state, practicing.length, max)}
                    value={p.state}
                    onChange={(state) => { if (state !== 'unset') choose(p.id, state, 'list'); }}
                  />
                )}
                {failure(p.id, 'list')}
              </PointRow>
            ))}
          </View>
        ) : null}
        <Help>Most texts follow these settings.</Help>
      </SheetScroll>
    </Screen>
  );
}

/** A point on one of the two short lists: its name, how it came up, and the one change offered. */
function ShortRow({ name, seen, action, failure }: { name: string; seen: string | null; action: React.ReactNode; failure?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s, paddingTop: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{name}</Text>
          {seen ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{seen}</Text> : null}
        </View>
        {action}
      </View>
      {failure}
    </View>
  );
}

/** A point on the full list, with what sets it (`children`) under it. */
function PointRow({ first, point: p, seen, onOpen, children }: { first: boolean; point: Pick<GrammarPoint, 'name' | 'note' | 'example' | 'jlpt'>; seen: string | null; onOpen: () => void; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ paddingVertical: space.m, gap: space.xs, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      {/* The name and note open the point's page (docs/grammar.md, step 4). */}
      <Tappable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}. ${noteWithExample(p)}. Opens its page`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
      >
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ ...type.headline, color: c.text }}>{p.name}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{noteWithExample(p)}</Text>
        </View>
        {p.jlpt ? (
          <Tag text={jlptName(p.jlpt)} color={c.accentInk} fill={c.accentFill} accessibilityLabel={`JLPT ${jlptName(p.jlpt)}`} />
        ) : null}
        <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />
      </Tappable>
      {seen ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{seen}</Text> : null}
      {children}
    </View>
  );
}

/** The points being practiced, then the start of the full list. */
function GrammarSkeleton() {
  const c = useTheme();
  const heading = (title: string) => <Real><Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{title}</Text></Real>;
  return (
    <Ghost style={{ gap: SECTION_GAP }}>
      <View style={{ gap: space.s }}>
        {heading('Practicing')}
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{ghostWords(94)}</Text>
        {[18, 26].map((n) => <ShortRow key={n} name={ghostWords(n)} seen={ghostWords(24)} action={<HeaderAction label="Know it" onPress={nothing} />} />)}
      </View>
      <View>
        {heading('All grammar points')}
        {[20, 14, 26, 17, 22].map((n, i) => (
          <PointRow key={n} first={i === 0} point={{ name: ghostWords(n), note: ghostWords(n * 2), example: ghostWords(n) }} seen={ghostWords(32)} onOpen={nothing}>
            <Segments<GrammarChoice | 'unset'> style={{ marginTop: space.s }} options={grammarChoiceOptions('', 'unset', 0, DEFAULT_MAX_PRACTICE)} value="unset" onChange={nothing} />
          </PointRow>
        ))}
      </View>
    </Ghost>
  );
}
