import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { View } from 'react-native';
import { haptic } from './haptics';
import { HoverPressable } from './hover';
import { Divider, Icon, Tappable, Text } from './kit';
import { OnPaper } from './look';
import { SHEET_PAD } from './TableSheet';
import { pileEdges, radius, smooth, space, type, useTheme, type ToolColor } from './theme';

const TILE = { width: 38, height: 44 };
/** How far the card under a tool's tile sticks out below it. */
const TILE_STEP = 3;
/** The cards under Cram's, and how far each sticks out. */
const UNDER = { layers: 2, step: 4 };

/** Cram, on a card of its own over the tools: it's about the decks' own words, in any language. Lies on the table. */
export function CramCard({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  return (
    <View style={{ paddingHorizontal: space.l, paddingTop: space.xs, paddingBottom: UNDER.layers * UNDER.step + space.l }}>
      <Tappable
        onPress={() => { haptic.tap(); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={`Cram. ${CRAM_DETAIL}`}
        scaleTo={0.98}
        style={{ borderRadius: radius.card, ...smooth, borderWidth: 1, borderColor: c.cards?.edge, backgroundColor: c.surface, ...(c.cards ? pileEdges(c.cards, UNDER.layers, 0, UNDER.step) : null) }}
      >
        <OnPaper><CramFace /></OnPaper>
      </Tappable>
    </View>
  );
}

const CRAM_DETAIL = "Plan and practice for a day you'll speak the language, e.g. a lesson or a trip.";

function CramFace() {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l, paddingHorizontal: space.l, paddingVertical: space.l }}>
      <Icon name="calendar" size={26} color={c.text} />
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.sheetTitle, color: c.text }}>Cram</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{CRAM_DETAIL}</Text>
      </View>
      <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />
    </View>
  );
}

/** A tool's symbol, in its color, on a small card. */
function ToolTile({ icon, color }: { icon: SFSymbol; color: ToolColor }) {
  const c = useTheme();
  return (
    <View style={{ paddingBottom: TILE_STEP }}>
      <View style={{ ...TILE, borderRadius: radius.s, ...smooth, borderWidth: 1, borderColor: c.cards?.edge ?? c.border, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', ...(c.cards ? pileEdges(c.cards, 1, 0, TILE_STEP) : null) }}>
        <Icon name={icon} size={20} color={c.toolInks[color]} />
      </View>
    </View>
  );
}

/** A Practice tool in a list on the sheet, reaching its edges so a press fills the row. Lies on paper, outside a `SheetBody`. */
export function ToolRow({ icon, color, title, detail, first, disabled, onPress }: {
  icon: SFSymbol;
  color: ToolColor;
  title: string;
  detail: string;
  first?: boolean;
  /** Dimmed and not tappable; the detail says why. */
  disabled?: boolean;
  onPress: () => void;
}) {
  const c = useTheme();
  return (
    <HoverPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityLabel={`${title}. ${detail}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m + 2, minHeight: 68, paddingVertical: space.s + 1, paddingHorizontal: SHEET_PAD, backgroundColor: pressed ? c.fill : 'transparent' })}
    >
      {first ? null : <Divider inset={SHEET_PAD} end={SHEET_PAD} />}
      <View style={{ opacity: disabled ? 0.45 : 1 }}><ToolTile icon={icon} color={color} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        {/* Only the name dims when disabled: the detail says why, so it stays readable. */}
        <Text style={{ ...type.headline, color: disabled ? c.textTertiary : c.text }}>{title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text>
      </View>
      {disabled ? null : <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />}
    </HoverPressable>
  );
}
