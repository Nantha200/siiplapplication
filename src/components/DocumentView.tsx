import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Block, Doc } from '../content/types';
import { colors, radius, spacing } from '../theme';
import { AppText } from './AppText';
import { Card } from './Card';
import { RemoteImage } from './RemoteImage';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const first = (o: Obj, keys: string[]): string => {
  for (const k of keys) {
    const v = str(o[k]);
    if (v) return v;
  }
  return '';
};
const isImageUrl = (v: unknown): v is string => typeof v === 'string' && /^https?:\/\//.test(v);

function Bullets({ items }: { items: string[] }) {
  return (
    <View style={styles.bullets}>
      {items.map((t, i) => (
        <View key={`${i}-${t}`} style={styles.bulletRow}>
          <AppText color={colors.gold} style={styles.dot}>
            {'\u2022'}
          </AppText>
          <AppText color={colors.body} style={styles.flex}>
            {t}
          </AppText>
        </View>
      ))}
    </View>
  );
}

function StatGrid({ items }: { items: Obj[] }) {
  return (
    <View style={styles.statGrid}>
      {items.map((s, i) => (
        <View key={i} style={styles.stat}>
          <View
            style={styles.statInner}
            accessible
            accessibilityLabel={`${str(s.value) || `${str(s.to)}${str(s.suffix)}`} ${str(s.label)}`}>
            <AppText variant="h1" color={colors.primary}>
              {str(s.value) || `${str(s.to)}${str(s.suffix)}`}
            </AppText>
            <AppText variant="caption" color={colors.body} align="center">
              {str(s.label)}
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

function ItemCard({ item }: { item: Obj }) {
  const title = first(item, ['title', 'name', 'label', 'q', 'heading', 'type']);
  const eyebrow = first(item, ['n', 'id', 'tag']);
  const body = first(item, ['desc', 'description', 'text', 'a', 'detail', 'place']);
  const image = [item.image, item.src, item.img].find(isImageUrl);
  const features = Array.isArray(item.features) ? (item.features as unknown[]).filter(x => typeof x === 'string') : [];
  const materials = Array.isArray(item.materials) ? (item.materials as unknown[]).filter(isObj) : [];
  const hasSizes = typeof item.lg === 'string' && typeof item.md === 'string' && typeof item.sm === 'string';
  return (
    <Card style={styles.itemCard}>
      {image ? <RemoteImage uri={image} alt={title} aspectRatio={16 / 10} style={styles.itemImage} /> : null}
      {eyebrow && eyebrow !== title ? (
        <AppText variant="caption" color={colors.gold} style={styles.eyebrow}>
          {eyebrow.toUpperCase()}
        </AppText>
      ) : null}
      {title ? <AppText variant="h3">{title}</AppText> : null}
      {body ? (
        <AppText color={colors.body} style={styles.itemBody}>
          {body}
        </AppText>
      ) : null}
      {hasSizes ? (
        <AppText variant="caption" color={colors.body} style={styles.itemBody}>
          {`Large ${str(item.lg)}  \u00B7  Medium ${str(item.md)}  \u00B7  Small ${str(item.sm)}`}
        </AppText>
      ) : null}
      {features.length ? <Bullets items={features as string[]} /> : null}
      {materials.map((m, i) => (
        <View key={i} style={styles.materialRow}>
          <AppText variant="label">{str(m.type)}</AppText>
          <AppText variant="caption" color={colors.primary}>
            {Array.isArray(m.brands) ? (m.brands as unknown[]).map(str).join(', ') : ''}
          </AppText>
        </View>
      ))}
    </Card>
  );
}

/** Generic renderer for the arrays the website maps into cards/grids/galleries. */
export function DataSection({ value }: { value: unknown }) {
  if (!Array.isArray(value) || value.length === 0) return null;

  if (value.every(isImageUrl)) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {(value as string[]).map(u => (
          <RemoteImage key={u} uri={u} aspectRatio={4 / 3} style={styles.stripImage} />
        ))}
      </ScrollView>
    );
  }
  if (value.every(v => typeof v === 'string')) return <Bullets items={value as string[]} />;

  const objs = value.filter(isObj);
  if (objs.length && objs.every(o => (o.value !== undefined || o.to !== undefined) && o.label !== undefined && !o.title)) {
    return <StatGrid items={objs} />;
  }
  return (
    <View>
      {objs.map((o, i) => (
        <ItemCard key={i} item={o} />
      ))}
    </View>
  );
}

function BlockView({ block, doc }: { block: Block; doc: Doc }) {
  switch (block.t) {
    case 'h1':
      return (
        <AppText variant="h1" color={colors.primary} style={styles.h1} accessibilityRole="header">
          {block.text}
        </AppText>
      );
    case 'h2':
      return (
        <AppText variant="h2" color={colors.primary} style={styles.h2} accessibilityRole="header">
          {block.text}
        </AppText>
      );
    case 'p':
    case 'blockquote':
    case 'figcaption':
      return (
        <AppText color={colors.body} style={styles.p}>
          {block.text}
        </AppText>
      );
    case 'li':
      return block.text.startsWith('\u2714') ? (
        <AppText color={colors.body} style={styles.check}>
          {block.text}
        </AppText>
      ) : (
        <Bullets items={[block.text]} />
      );
    case 'img':
      return <RemoteImage uri={block.src} alt={block.alt} style={styles.img} />;
    case 'list': {
      const items = block.items;
      if (items.every(i => typeof i === 'string')) return <Bullets items={items as string[]} />;
      const texts = items.map(i => (isObj(i) ? str(i.text) : '')).filter(Boolean);
      if (texts.length === items.length) return <Bullets items={texts} />;
      return <DataSection value={items} />;
    }
    case 'data':
      return <DataSection value={doc.data[block.name]} />;
    default:
      return (
        <AppText variant="h3" style={styles.h3} accessibilityRole="header">
          {'text' in block ? block.text : ''}
        </AppText>
      );
  }
}

/** Renders a generated content Doc (services, workflow, legal pages). */
export function DocumentView({ doc }: { doc: Doc }) {
  return (
    <View>
      {doc.blocks.map((b, i) => (
        <BlockView key={i} block={b} doc={doc} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  h1: { marginBottom: spacing.md },
  h2: { marginTop: spacing.xl, marginBottom: spacing.sm },
  h3: { marginTop: spacing.lg, marginBottom: spacing.xs },
  p: { marginBottom: spacing.md },
  check: { marginBottom: spacing.sm },
  img: { marginVertical: spacing.md },
  bullets: { marginBottom: spacing.sm },
  bulletRow: { flexDirection: 'row', marginBottom: spacing.xs },
  dot: { width: 18, lineHeight: 22 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs },
  stat: {
    width: '50%',
    padding: spacing.xs,
  },
  statInner: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  itemCard: { marginBottom: spacing.md },
  itemImage: { marginBottom: spacing.md },
  eyebrow: { marginBottom: spacing.xs, letterSpacing: 1 },
  itemBody: { marginTop: spacing.xs },
  materialRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  strip: { paddingVertical: spacing.sm },
  stripImage: { width: 240, marginRight: spacing.md, borderRadius: radius.md },
});
