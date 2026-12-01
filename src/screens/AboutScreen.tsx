import React, { useRef } from 'react';
import { ScrollViewInstance, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText, Button, Card, SectionHeader } from '../components';
import { ABOUT } from '../content/about';
import { colors, spacing } from '../theme';
import type { RootScreenProps, RootStackParamList, WorkflowStep } from '../types/navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Website step paths are "/Workflow/<step>". */
const stepOf = (path: string): WorkflowStep => path.split('/').pop() as WorkflowStep;

export function AboutScreen({ route }: RootScreenProps<'About'>) {
  const nav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const scroller = useRef<ScrollViewInstance>(null);
  const teamY = useRef(0);
  const scrolled = useRef(false);

  const onTeamLayout = (y: number) => {
    teamY.current = y;
    if (route.params?.section === 'OurTeam' && !scrolled.current) {
      scrolled.current = true;
      scroller.current?.scrollTo({ y, animated: false });
    }
  };

  return (
    <ScrollView
      ref={scroller}
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}>
      <AppText variant="caption" color={colors.gold}>
        ABOUT FOUNDER
      </AppText>
      <AppText variant="h1" color={colors.primary}>
        {ABOUT.founderName}
      </AppText>
      <View style={styles.tags}>
        {ABOUT.founderTags.map(t => (
          <View key={t.label} style={styles.tag}>
            <AppText variant="label" color={colors.primary}>
              {t.label}
            </AppText>
          </View>
        ))}
      </View>
      <AppText color={colors.body}>{ABOUT.founderBio}</AppText>

      <SectionHeader title="Who We Are" subtitle={ABOUT.whoWeAre} />
      {ABOUT.highlights?.map(h => {
        const item = h as { title: string; desc: string };
        return (
          <Card key={item.title} style={styles.card}>
            <AppText variant="h3">{item.title}</AppText>
            <AppText color={colors.body}>{item.desc}</AppText>
          </Card>
        );
      })}
      <AppText variant="h3" color={colors.primary} style={styles.quote}>
        {ABOUT.quote}
      </AppText>

      <SectionHeader title="Vision & Mission" />
      <Card style={styles.card}>
        <AppText variant="h3">Our Vision</AppText>
        <AppText color={colors.body}>{ABOUT.vision}</AppText>
      </Card>
      <Card style={styles.card}>
        <AppText variant="h3">Our Mission</AppText>
        <AppText color={colors.body}>{ABOUT.mission}</AppText>
      </Card>

      <SectionHeader title="How We Work" subtitle={ABOUT.workIntro} />
      {ABOUT.steps.map(s => {
        const step = s as { title: string; desc: string; path: string };
        return (
          <Card
            key={step.title}
            style={styles.card}
            onPress={() => nav.navigate('Workflow', { step: stepOf(step.path) })}
            accessibilityLabel={`${step.title}. ${step.desc}`}>
            <AppText variant="h3">{step.title}</AppText>
            <AppText color={colors.body}>{step.desc}</AppText>
          </Card>
        );
      })}

      <View onLayout={e => onTeamLayout(e.nativeEvent.layout.y)}>
        <SectionHeader title="Our Team" subtitle={ABOUT.teamIntro} />
        {ABOUT.team.map(m => (
          <Card key={m.name} style={styles.card}>
            <AppText variant="h3">{m.name}</AppText>
            <AppText color={colors.gold}>{m.role}</AppText>
          </Card>
        ))}
      </View>

      {ABOUT.awards.length ? (
        <>
          <SectionHeader title="Recognition" />
          {ABOUT.awards.map(a => (
            <Card key={a.title} style={styles.card}>
              <AppText variant="h3">{a.title}</AppText>
              <AppText color={colors.body}>{a.org}</AppText>
            </Card>
          ))}
        </>
      ) : null}

      <SectionHeader title="Book Your Appointment" subtitle={ABOUT.appointmentText} />
      <Button label="Click for Enquiry" onPress={() => nav.navigate('Contact')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.pageBg },
  content: { padding: spacing.lg },
  tags: { flexDirection: 'row', marginVertical: spacing.md },
  tag: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginRight: spacing.sm,
    backgroundColor: colors.white,
  },
  card: { marginBottom: spacing.md },
  quote: { marginVertical: spacing.lg, fontStyle: 'italic' },
});
