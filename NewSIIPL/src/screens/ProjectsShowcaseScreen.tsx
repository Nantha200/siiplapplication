import React from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppText, Button, Card, Icon, Screen, SectionHeader } from '../components';
import { colors, radius, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

// Showcase static projects curated by Santhosh Infinity Infra
const SHOWCASE_ITEMS = [
  {
    id: 'nilaya',
    title: 'Nilaya Luxury Villa',
    category: 'Residential Villa',
    location: 'Bengaluru, Karnataka',
    area: '4,200 sq.ft',
    status: 'Handed Over',
    image: require('../assets/nilaya.jpeg'),
    desc: 'Bespoke contemporary multi-level duplex residence crafted with premium Italian marble and energy-efficient architecture.',
  },
  {
    id: 'residence-grand',
    title: 'The Grand Residence',
    category: 'Modern Duplex',
    location: 'Coimbatore, Tamil Nadu',
    area: '3,850 sq.ft',
    status: 'Completed',
    image: require('../assets/res.jpeg'),
    desc: 'High-end residential structure blending traditional Vastu compliance with luxury exterior textures and smart living spaces.',
  },
  {
    id: 'eco-villa',
    title: 'Serene Haven Villa',
    category: 'Eco Architecture',
    location: 'Whitefield, Bengaluru',
    area: '5,100 sq.ft',
    status: 'Handed Over',
    image: require('../assets/g2.jpeg'),
    desc: 'Lush greenery integrated living with solar ready roof-lines, custom landscaped patio, and double height foyer.',
  },
];

export function ProjectsShowcaseScreen() {
  const nav = useNavigation<Nav>();

  return (
    <Screen padded={false}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Banner */}
        <View style={styles.banner}>
          <AppText variant="h1" color={colors.white}>
            Architectural Portfolio
          </AppText>
          <AppText color={colors.cream} style={styles.bannerSub}>
            Discover signature homes and turnkey developments executed with engineering precision.
          </AppText>
          <View style={styles.bannerAction}>
            <Button
              label="Explore Live Projects"
              variant="secondary"
              onPress={() => nav.navigate('LocationProjects')}
            />
          </View>
        </View>

        {/* Featured Handed-Over Landmark Projects */}
        <SectionHeader
          title="Handed Over Landmarks"
          subtitle="Real residences completed and delivered to proud homeowners."
        />

        {SHOWCASE_ITEMS.map(item => (
          <Card key={item.id} style={styles.card}>
            <View style={styles.imageWrap}>
              <Image source={item.image} style={styles.coverImg} resizeMode="cover" />
              <View style={styles.statusPill}>
                <AppText variant="caption" color={colors.white} style={styles.statusText}>
                  {item.status.toUpperCase()}
                </AppText>
              </View>
            </View>

            <View style={styles.cardContent}>
              <View style={styles.tagRow}>
                <AppText variant="caption" color={colors.gold} style={styles.categoryTag}>
                  {item.category.toUpperCase()}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {item.area}
                </AppText>
              </View>

              <AppText variant="h2" color={colors.primary}>
                {item.title}
              </AppText>

              <View style={styles.locRow}>
                <Icon name="mapPin" size={14} color={colors.muted} />
                <AppText variant="caption" color={colors.body}>
                  {item.location}
                </AppText>
              </View>

              <AppText variant="body" color={colors.body} style={styles.desc}>
                {item.desc}
              </AppText>
            </View>
          </Card>
        ))}

        {/* Direct Action Hub */}
        <Card style={styles.hubCard}>
          <AppText variant="h2" color={colors.primary}>
            Have a Dream Plot in Mind?
          </AppText>
          <AppText variant="body" color={colors.body} style={styles.hubDesc}>
            Let our architects and civil engineers calculate exact material, structural, and elevation requirements.
          </AppText>
          <View style={styles.hubButtons}>
            <Button
              label="Book a Site Visit"
              onPress={() => nav.navigate('SiteVisit')}
              style={styles.btn}
            />
          </View>
        </Card>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.primaryDark,
    padding: spacing.xl,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    borderRadius: radius.xl,
  },
  bannerSub: { marginTop: spacing.sm, marginBottom: spacing.lg },
  bannerAction: { alignSelf: 'flex-start' },
  card: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
    padding: 0,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  imageWrap: {
    height: 200,
    width: '100%',
    backgroundColor: colors.softBg,
    position: 'relative',
  },
  coverImg: { width: '100%', height: '100%' },
  statusPill: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  statusText: { fontSize: 10, fontWeight: '700' },
  cardContent: { padding: spacing.lg },
  tagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  categoryTag: { fontWeight: '700' },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    marginBottom: spacing.sm,
  },
  desc: { marginTop: spacing.xs, lineHeight: 20 },
  hubCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xxl,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hubDesc: { marginTop: spacing.xs, marginBottom: spacing.lg },
  hubButtons: { gap: spacing.md },
  btn: { width: '100%' },
});
