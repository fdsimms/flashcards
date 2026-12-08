import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { noteWithExample } from '../../core/grammar';
import { ApiError, type Api, type GrammarChoice, type GrammarList, type GrammarSetting } from '../../reader/api';
import { DEFAULT_MAX_PRACTICE, grammarChoiceOptions, jlptName, seenLine } from '../../reader/grammar';
import { Card, EmptyState, ErrorNote, HeaderAction, Help, Icon, Loading, Screen, Segments, Tag, Tappable, Text } from '../kit';
import { haptic } from '../haptics';
import { GrammarCardChoice } from './GrammarCardChoice';
import { ReadGrammarLevel } from './ReadGrammarLevel';
import { hairline, space, type, useTheme, readable } from '../theme';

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
  const c = useTheme();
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
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}>
        <Help>
          {`Practice: used at least twice in every text, at most ${max} at a time. Know it: used freely, and the ones you've seen least are worked into texts. Don't know it: kept out of texts. Not set: at most 2 uses in a text, underlined and explained. Applies to texts written from now on.`}
        </Help>
        {list?.follows_cards ? (
          <Help>
            {"A grammar point with a grammar card follows it: Practice while you're learning the card, Know it once your memory of it holds, and back to Practice if it fades. A point whose card you haven't started is Not set. Only points without a card can be set here."}
          </Help>
        ) : null}
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {points === null && !error ? <Loading /> : null}
        {points && points.length === 0 ? <EmptyState icon="text.book.closed" title="No grammar points yet" body="There are none for this language yet." /> : null}
        {points ? <ReadGrammarLevel api={api} points={points} onList={setList} /> : null}
        {points && points.length > 0 ? (
          <Card style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.s }}>
              <Text style={{ ...type.headline, color: c.text }}>Practicing</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${practicing.length} of ${max}`}</Text>
            </View>
            {practicing.length === 0 ? (
              <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing is being practiced. A grammar point is practiced while you learn its card.</Text>
            ) : (
              <>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>Used at least twice in every text. A point with a grammar card leaves Practice once its card holds.</Text>
                {practicing.map((p) => (
                  <View key={p.id} style={{ gap: space.s, paddingTop: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                      <View style={{ flex: 1, gap: space.xs }}>
                        <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{p.name}</Text>
                        {p.seen ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{seenLine(p.seen, p.state, now, dayStartsAtHour, true)}</Text> : null}
                      </View>
                      {p.has_card ? null : <HeaderAction label="Know it" accessibilityLabel={`Set ${p.name} to Know it`} onPress={() => choose(p.id, 'normal', 'practicing')} />}
                    </View>
                    {failure(p.id, 'practicing')}
                  </View>
                ))}
              </>
            )}
          </Card>
        ) : null}
        {least.length > 0 ? (
          <Card style={{ gap: space.s }}>
            <Text style={{ ...type.headline, color: c.text }}>Seen least of what you know</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>
              {full
                ? 'These are being worked into your next texts. Remove a practiced grammar point above to practice one of these.'
                : 'These are being worked into your next texts.'}
            </Text>
            {least.map((p) => (
              <View key={p.id} style={{ gap: space.s, paddingTop: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                  <View style={{ flex: 1, gap: space.xs }}>
                    <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{p.name}</Text>
                    {p.seen ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{seenLine(p.seen, p.state, now, dayStartsAtHour, true)}</Text> : null}
                  </View>
                  {full || p.has_card ? null : <HeaderAction label="Practice" accessibilityLabel={`Practice ${p.name}`} onPress={() => choose(p.id, 'practice', 'least')} />}
                </View>
                {failure(p.id, 'least')}
              </View>
            ))}
          </Card>
        ) : null}
        {points && points.length > 0 ? (
          <Card style={{ paddingVertical: 0, gap: 0 }}>
            {points.map((p, i) => {
              const seen = seenLine(p.seen, p.state, now, dayStartsAtHour);
              return (
                <View key={p.id} style={{ paddingVertical: space.m, gap: space.xs, borderTopWidth: i === 0 ? 0 : hairline, borderTopColor: c.border }}>
                  {/* The name and note open the point's page (docs/grammar.md, step 4). */}
                  <Tappable
                    onPress={() => { haptic.tap(); onOpenPoint(p.id); }}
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
                  {p.has_card ? (
                    <GrammarCardChoice name={p.name} state={p.state} onChange={(state) => choose(p.id, state, 'list')} />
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
                </View>
              );
            })}
          </Card>
        ) : null}
        <Help>Most texts follow these settings.</Help>
      </ScrollView>
    </Screen>
  );
}
