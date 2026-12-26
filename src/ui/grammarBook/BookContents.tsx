import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { LayoutAnimation, View } from 'react-native';
import type { DrillState } from '../../core/grammarDrills';
import type { GrammarCardStage, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { bookChapters, bookPage, grammarBook, pageRoute, type BookChapter } from '../../tools/grammarBook/book';
import { PLACE_LINES, whereYouAre } from '../../tools/grammarBook/whereYouAre';
import { shownStress } from '../../tools/russian/stress';
import { grammarTag } from '../grammarTag';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Group, Icon, NavRow, PageTitle, Section, SECTION_GAP, Segments, Tag, Text } from '../kit';
import { useReduceMotion } from '../motion';
import { BookShape, useCoverColor } from '../reader/Cover';
import { SheetScroll } from '../SheetScroll';
import { controlFill, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { BookRow } from './BookRow';
import { useBook } from './useBook';

const VIEWS = [{ value: 'topics', label: 'Topics' }, { value: 'goals', label: 'What you want to say' }] as const;
type View_ = (typeof VIEWS)[number]['value'];
type Cards = Readonly<Record<string, GrammarCardStage>>;

/**
 * A language's grammar book (docs/grammar.md, "The grammar book"): its pages in chapters, or by what you want to say,
 * with where the learner is first. All of it is in the app. `choices` are the ones made for its points in Read & Listen,
 * shown on their rows while they're known, with how far each point's grammar card has come (`cards`); `children` goes under the last chapter (Your topics).
 */
export function BookContents({ language, choices, cards, children }: { language: Language; choices?: Readonly<Record<string, DrillState>>; cards?: Cards; children?: React.ReactNode }) {
  const [view, setView] = useState<View_>('topics');
  const { course } = useBook(language);
  return (
    <SheetScroll gap={SECTION_GAP} top={<Front language={language} />}>
      <Segments<View_> options={[...VIEWS]} value={view} onChange={setView} />
      {view === 'topics' ? (
        <>
          <WhereYouAre places={whereYouAre(course)} />
          <Chapters chapters={bookChapters(language)} firstOpen={grammarBook(language)?.firstOpen} choices={choices} cards={cards} />
          {children}
        </>
      ) : <Goals language={language} />}
    </SheetScroll>
  );
}

/** What's on the table over the contents: the book, its name, and the way to look something up in it. */
function Front({ language }: { language: Language }) {
  const c = useTheme();
  const router = useRouter();
  const color = useCoverColor(`grammar ${language}`);
  const { name, speech } = LANGUAGES[language];
  const book = grammarBook(language);
  return (
    <View style={{ gap: space.l }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l }}>
        {/* The title beside it says the same. */}
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <BookShape color={color} style={{ minWidth: 76, minHeight: 100 }}>
            <CoverName speech={speech}>{book?.cover ?? name}</CoverName>
          </BookShape>
        </View>
        <View style={{ flex: 1 }}><PageTitle>{`${name} grammar`}</PageTitle></View>
      </View>
      <HoverPressable
        onPress={() => { haptic.tap(); router.push({ pathname: '/grammar-look-up', params: { language } }); }}
        accessibilityRole="button"
        accessibilityLabel="Look something up in the grammar book"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.m, ...smooth, backgroundColor: controlFill(c), opacity: pressed ? 0.75 : 1 })}
      >
        <Icon name="magnifyingglass" size={16} color={c.textSecondary} />
        <Text style={{ ...type.body, color: c.textSecondary, flex: 1 }}>{book?.lookUp.search ?? 'Search'}</Text>
      </HoverPressable>
    </View>
  );
}

/** Its own component, since the cover's colors are only read under the cover. */
function CoverName({ speech, children }: { speech: string; children: string }) {
  const c = useTheme();
  return <Text accessibilityLanguage={speech} style={{ ...type.headline, color: c.text, padding: space.s + 2 }}>{children}</Text>;
}

/** The points with a card in Review and the next one to come, from the language's course. No badge: the line says it. Nothing without a course. */
function WhereYouAre({ places }: { places: ReturnType<typeof whereYouAre> }) {
  const router = useRouter();
  const rows = places.flatMap((place) => { const page = bookPage(place.point); return page ? [{ ...place, page }] : []; });
  if (!rows.length) return null;
  return (
    <Section title="Where you are">
      <Group>
        {rows.map(({ page, state }, i) => (
          <NavRow key={page.id} first={i === 0} label={page.name} detail={PLACE_LINES[state]} onPress={() => router.push(pageRoute(page.id))} />
        ))}
      </Group>
    </Section>
  );
}

/** The chapters, one open at a time: first the one the book says is looked up most. */
function Chapters({ chapters, firstOpen, choices, cards }: { chapters: readonly BookChapter[]; firstOpen?: string; choices?: Readonly<Record<string, DrillState>>; cards?: Cards }) {
  const c = useTheme();
  const router = useRouter();
  const reduce = useReduceMotion();
  const [open, setOpen] = useState<string | undefined>(firstOpen);
  const toggle = (name: string) => {
    haptic.select();
    if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((now) => (now === name ? undefined : name));
  };
  return (
    <Section title="Chapters">
      <Group>
        {chapters.map((chapter, i) => {
          const isOpen = open === chapter.name;
          const count = chapter.pages.length === 1 ? '1 page' : `${chapter.pages.length} pages`;
          return (
            <View key={chapter.name}>
              <HoverPressable
                onPress={() => toggle(chapter.name)}
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={`${chapter.name}, ${count}`}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP + space.m, paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : 'transparent' })}
              >
                {i === 0 ? null : <Divider inset={space.l} />}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{chapter.name}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{count}</Text>
                </View>
                <Icon name={isOpen ? 'chevron.up' : 'chevron.down'} size={14} color={c.textTertiary} weight="semibold" />
              </HoverPressable>
              {isOpen ? (
                <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, overflow: 'hidden', marginBottom: space.s }}>
                  {chapter.pages.map((page, j) => {
                    const state = choices?.[page.id];
                    // Everyday grammar is let into texts from the start, which isn't knowing it while its card is still being learned.
                    const learning = state === 'normal' && cards?.[page.id] === 'learning';
                    const tag = state && state !== 'unset' && !learning ? grammarTag(c, state) : undefined;
                    return (
                      <BookRow key={page.id} first={j === 0} inset={space.l} accessibilityLabel={[page.name, page.note, tag?.text].filter(Boolean).join('. ')} onPress={() => router.push(pageRoute(page.id))} right={tag ? <Tag {...tag} /> : null}>
                        <Text style={{ ...type.body, color: c.text }}>{page.name}</Text>
                        <Text style={{ ...type.subhead, color: c.textSecondary }}>{page.note}</Text>
                      </BookRow>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </Group>
    </Section>
  );
}

/** The pages by what you want to say, each with a line saying it. */
function Goals({ language }: { language: Language }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <>
      {(grammarBook(language)?.goals ?? []).map((group) => (
        <Section key={group.name} title={group.name}>
          <Group>
            {group.rows.map((row, i) => {
              const name = bookPage(row.page)?.name ?? '';
              return (
                <BookRow key={row.goal} first={i === 0} accessibilityLabel={[row.goal, row.example, row.english, name].filter(Boolean).join('. ')} onPress={() => router.push(pageRoute(row.page))}>
                  <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{row.goal}</Text>
                  <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.accentInk }}>{shownStress(language, row.example)}</Text>
                  {row.english ? <Text style={{ ...type.subhead, color: c.text }}>{row.english}</Text> : null}
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{name}</Text>
                </BookRow>
              );
            })}
          </Group>
        </Section>
      ))}
    </>
  );
}
