import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { failureText } from '../core/failure';
import { CONFUSION_MISSES, CONFUSION_WORDS, FORM_CLEARED_AFTER } from '../core/forms';
import { practiceStats, type PracticeStats, type WeakFormStat } from '../core/formsStats';
import { ghostWords } from '../core/ghost';
import type { Repo } from '../db/repo';
import type { Language } from '../reader/api';
import { taughtName } from '../tools/formAsk';
import { formLabel } from '../tools/personLabels';
import { languageOfDeck } from '../tools/skills';
import { Form, Unread } from './Ghost';
import { EmptyState, Help, Loading, Meter, Screen, Section, SECTION_GAP, Text } from './kit';
import { CardStack } from './CardPile';
import { SheetScroll } from './SheetScroll';
import { hairline, space, type, useTheme, readable } from './theme';

/** How many forms "Still needs work" lists before "and N more". */
const LISTED_FORMS = 10;

/** Some practice, whose shape stands in for the deck's own while it's read. */
const SAMPLE_STATS: PracticeStats = {
  answers: 240,
  right: 190,
  days: 12,
  weak: [18, 22, 15, 20].map((n) => ({ noteId: '', key: String(n), name: ghostWords(n), answer: ghostWords(8), attempts: 6, misses: 2, rightSince: 0, owed: 2 })),
  mixedUp: [],
  byGroup: [9, 13, 7, 11].map((n) => ({ group: ghostWords(n), answers: 60, right: 48 })),
};

/**
 * What a deck's forms practice has shown so far: totals, the forms still owed right answers, the
 * same wrong answer or other form given again and again, and the right rate by kind of form. Read-only; it
 * changes nothing, least of all when a card is due.
 */
export function FormsHistory({ repo, deck }: { repo: Repo; deck: string }) {
  const [stats, setStats] = useState<PracticeStats>();
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    (async () => {
      const [notes, practice, { dayStartsAtHour }] = await Promise.all([repo.listNotes(), repo.listPractice(), repo.collectionSettings()]);
      if (live) setStats(practiceStats(deck, notes, practice, new Date(), dayStartsAtHour));
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't load your practice history.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, loads]);

  const loading = !stats && !error;
  const language = languageOfDeck(deck)?.language;
  const shown = loading ? SAMPLE_STATS : stats;
  return (
    <Screen title="Practice history">
      {shown?.answers ? (
        <SheetScroll gap={SECTION_GAP} top={<Form loading={loading} gap={0}><Totals stats={shown} /></Form>}>
          <Form loading={loading} gap={SECTION_GAP}><Content stats={shown} language={language} /></Form>
        </SheetScroll>
      ) : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          {!stats ? <Loading error={error} onRetry={() => setLoads((n) => n + 1)} /> : <Empty />}
        </ScrollView>
      )}
    </Screen>
  );
}

function Empty() {
  return (
    <EmptyState icon="chart.bar" title="No practice yet" body="Practice a word's forms or a pattern, and the results show here." />
  );
}

const percent = (right: number, answers: number) => Math.round((right / answers) * 100);

/** Every answer so far and the share right, on the card at the top. */
function Totals({ stats }: { stats: PracticeStats }) {
  return (
    <CardStack>
      <View style={{ flexDirection: 'row', gap: space.l }}>
        <Unread><Total value={String(stats.answers)} label={`answers in ${stats.days === 1 ? '1 day' : `${stats.days} days`}`} /></Unread>
        <Total value={`${percent(stats.right, stats.answers)}%`} label="right" />
      </View>
    </CardStack>
  );
}

function Content({ stats, language }: { stats: PracticeStats; language: Language | undefined }) {
  const c = useTheme();
  const shown = stats.weak.slice(0, LISTED_FORMS);
  const hidden = stats.weak.length - shown.length;
  return (
    <>
      <Section title="Still needs work" footer={<Help>{`Each miss takes ${FORM_CLEARED_AFTER} right answers to clear. The retry right after a miss, on the same day, doesn't count. These come first in practice.`}</Help>}>
        {shown.length
          ? <View><Unread>{shown.map((w, i) => <WeakRow key={`${w.noteId}:${w.key}`} form={w} language={language} first={!i} />)}</Unread></View>
          : <Help>Nothing right now. You've cleared every form you missed.</Help>}
        {hidden > 0 ? <Help>{hidden === 1 ? 'And 1 more form.' : `And ${hidden} more forms.`}</Help> : null}
      </Section>

      <Section title="Mixed up" footer={<Help>{`Shown when you give the same wrong answer ${CONFUSION_MISSES} times across ${CONFUSION_WORDS} or more words. These come up sooner in practice.`}</Help>}>
        {stats.mixedUp.length ? (
          <View>
            {stats.mixedUp.map((m, i) => (
              <Row
                key={`${m.kind}:${m.expected}:${m.given}`}
                first={!i}
                // An answer is quoted as typed; a form is named ("present subjunctive, yo (I) for preterite, yo (I)").
                label={m.kind === 'form' ? `${formLabel(language, m.given)} for ${formLabel(language, m.expected)}` : `“${m.given}” for “${m.expected}”`}
                detail={`${m.misses} times, across ${m.words} words`}
              />
            ))}
          </View>
        ) : null}
      </Section>

      <Section title="By kind of form">
        <View>
          <Unread>
          {stats.byGroup.map((g, i) => {
            const p = percent(g.right, g.answers);
            return (
              <View
                key={g.group}
                accessible
                accessibilityLabel={`${taughtName(language, g.group)}: ${p} percent right, ${g.answers} answers`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}
              >
                <View style={{ flex: 1, gap: space.xs }}>
                  <Text style={{ ...type.headline, color: c.text }}>{taughtName(language, g.group)}</Text>
                  <Meter value={p / 100} color={c.chart} />
                </View>
                <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, minWidth: 48, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{`${p}%`}</Text>
              </View>
            );
          })}
          </Unread>
        </View>
      </Section>
    </>
  );
}

function Total({ value, label }: { value: string; label: string }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Unread><Text style={{ ...type.hero, color: c.text, fontVariant: ['tabular-nums'] }}>{value}</Text></Unread>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text>
    </View>
  );
}

function WeakRow({ form, language, first }: { form: WeakFormStat; language: Language | undefined; first: boolean }) {
  const since = form.rightSince === 0 ? '' : form.rightSince === 1 ? ' Right once since the last miss.' : ` Right ${form.rightSince} times since the last miss.`;
  // A line of the Forms field by its lesson's name; a field of its own (gender, plural) as it is.
  const label = form.key.includes(' · ') ? `${form.name.split('\n')[0]}\n${formLabel(language, form.key)}` : form.name;
  return <Row first={first} label={label} detail={`Missed ${form.misses} of ${form.attempts}.${since}`} trailing={form.answer} />;
}

function Row({ label, detail, trailing, first }: { label: string; detail: string; trailing?: string; first: boolean }) {
  const c = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}. ${detail}${trailing ? ` Answer: ${trailing}` : ''}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}
    >
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.headline, color: c.text }}>{label}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text>
      </View>
      {trailing ? <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, flexShrink: 1 }}>{trailing}</Text> : null}
    </View>
  );
}
