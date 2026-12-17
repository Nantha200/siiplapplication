import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Card, Icon, Screen } from '../components';
import { LEGAL } from '../content/legal';
import type { Block } from '../content/types';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootScreenProps } from '../types/navigation';

interface LegalSection {
  id: string;
  heading?: string;
  blocks: Block[];
}

function groupBlocksIntoSections(blocks: Block[]): {
  title: string;
  sections: LegalSection[];
} {
  let title = 'Legal & Policies';
  const sections: LegalSection[] = [];
  let current: LegalSection = { id: 'intro', blocks: [] };

  blocks.forEach((block, index) => {
    if (block.t === 'h1') {
      title = block.text;
      return;
    }
    if (block.t === 'data') {
      return;
    }
    if (block.t === 'h2') {
      if (current.heading || current.blocks.length > 0) {
        sections.push(current);
      }
      current = { id: `section-${index}`, heading: block.text, blocks: [] };
      return;
    }
    current.blocks.push(block);
  });

  if (current.heading || current.blocks.length > 0) {
    sections.push(current);
  }

  return { title, sections };
}

function isSubheadingParagraph(text: string): boolean {
  return /^[a-z]\)\s+/i.test(text.trim());
}

export function LegalScreen({ route, navigation }: RootScreenProps<'Legal'>) {
  const insets = useSafeAreaInsets();
  const doc = LEGAL[route.params.doc];

  const { title, sections } = useMemo(
    () => groupBlocksIntoSections(doc?.blocks ?? []),
    [doc],
  );

  return (
    <View style={styles.screenRoot}>
      {/* Deep Navy Header matching Support Desk UI */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top + spacing.xs, 18) },
        ]}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backPill}
            accessibilityRole="button"
            accessibilityLabel="Go back">
            <Icon name="chevronLeft" size={16} color="#FFFFFF" />
            <AppText variant="label" color="#FFFFFF" style={styles.backText}>
              Back
            </AppText>
          </Pressable>

          <View style={styles.headerTitleCol}>
            <AppText variant="caption" color="#8CE0CF" style={styles.eyebrow}>
              LEGAL &amp; POLICIES
            </AppText>
            <AppText
              variant="h2"
              color="#FFFFFF"
              style={styles.headerTitle}
              numberOfLines={1}>
              {title}
            </AppText>
          </View>
        </View>
      </View>

      <Screen
        keyboardAware={false}
        padded={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom, 16) + 28,
          backgroundColor: '#F4F7FB',
        }}>
        {sections.map(section => (
          <Card key={section.id} style={styles.sectionCard}>
            {section.heading ? (
              <View style={styles.sectionHeadingRow}>
                <View style={styles.sectionBar} />
                <AppText variant="h3" color="#0F172A" style={styles.sectionHeading}>
                  {section.heading}
                </AppText>
              </View>
            ) : null}

            <View style={styles.sectionBody}>
              {section.blocks.map((block, idx) => {
                if (block.t === 'p' || block.t === 'blockquote' || block.t === 'figcaption') {
                  const subheading = isSubheadingParagraph(block.text);
                  return (
                    <AppText
                      key={idx}
                      variant={subheading ? 'label' : 'body'}
                      color={subheading ? '#0F172A' : '#334155'}
                      style={subheading ? styles.subheadingText : styles.paragraphText}>
                      {block.text}
                    </AppText>
                  );
                }

                if (block.t === 'li') {
                  return (
                    <View key={idx} style={styles.bulletRow}>
                      <View style={styles.bulletDot} />
                      <AppText variant="body" color="#334155" style={styles.bulletText}>
                        {block.text}
                      </AppText>
                    </View>
                  );
                }

                return null;
              })}
            </View>
          </Card>
        ))}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  header: {
    backgroundColor: '#17365D',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md + 2,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  backText: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 1,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '900',
  },
  sectionCard: {
    marginBottom: 14,
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadow.card,
  },
  sectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionBar: {
    width: 3.5,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#D4A33A',
  },
  sectionHeading: {
    flex: 1,
    fontSize: 16.5,
    fontWeight: '800',
  },
  sectionBody: {
    gap: 10,
  },
  paragraphText: {
    fontSize: 14.5,
    lineHeight: 22,
  },
  subheadingText: {
    fontSize: 14.5,
    fontWeight: '800',
    marginTop: 4,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D4A33A',
    marginTop: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 14.5,
    lineHeight: 22,
  },
});
