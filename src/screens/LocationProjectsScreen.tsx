import React, { useEffect, useState, useMemo } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getProjects, projectDisplay } from '../api/projects';
import { AppText, Card, EmptyView, ErrorView, Icon, LoadingView, RemoteImage, Screen } from '../components';
import { useAsync } from '../hooks/useAsync';
import { colors, radius, spacing } from '../theme';
import type { Project } from '../types/api';
import type { ProjectLocation, RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'LocationProjects'>;

const CITIES: (ProjectLocation | 'All')[] = ['All', 'Bengaluru', 'Coimbatore'];

const LOCAL_PROJECT_IMAGES: Record<string, any> = {
  '1': require('../assets/nilaya.jpeg'),
  '2': require('../assets/res.jpeg'),
  '3': require('../assets/g2.jpeg'),
};

export function LocationProjectsScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const initialLoc = route.params?.location ?? 'All';

  const [selectedCity, setSelectedCity] = useState<ProjectLocation | 'All'>(initialLoc);
  const { data: projects, loading, error, reload } = useAsync<Project[]>(getProjects, []);

  useEffect(() => {
    if (route.params?.location) {
      setSelectedCity(route.params.location);
    }
  }, [route.params?.location]);

  const filtered = useMemo(() => {
    if (!projects) return [];
    if (selectedCity === 'All') return projects;
    return projects.filter(p => {
      const loc = (p.location || p.locationName || p.city || p.address || '').toLowerCase();
      return loc.includes(selectedCity.toLowerCase());
    });
  }, [projects, selectedCity]);

  const navigateToProject = (project: Project) => {
    const layout = String(project.layout || project.layoutType || '').toLowerCase();
    const id = project.id;
    if (layout.includes('2') || layout.includes('prop2')) {
      nav.navigate('ProjectDetailB', { projectId: id });
    } else {
      nav.navigate('ProjectDetailA', { projectId: id });
    }
  };

  return (
    <Screen scroll={false} padded={false}>
      {/* Header bar / Filters */}
      <View style={styles.header}>
        <AppText variant="h2" color={colors.primary}>
          Ongoing & Completed
        </AppText>
        <AppText variant="body" color={colors.muted} style={styles.subTitle}>
          Explore high quality landmark developments across prime locations.
        </AppText>

        <View style={styles.chipRow}>
          {CITIES.map(city => {
            const active = selectedCity === city;
            return (
              <Pressable
                key={city}
                onPress={() => setSelectedCity(city)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}>
                <AppText
                  variant="caption"
                  color={active ? colors.white : colors.body}
                  style={styles.chipText}>
                  {city}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* States */}
      {loading && !projects ? (
        <LoadingView label="Loading projects..." />
      ) : error ? (
        <ErrorView error={error} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <EmptyView
          title="No Projects Found"
          message={`No active projects listed under ${selectedCity}. Please check back soon.`}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={colors.primary} />}
          renderItem={({ item }) => {
            const display = projectDisplay(item);
            const firstImg = item.images?.[0];
            const imgUrl =
              typeof firstImg === 'string'
                ? firstImg
                : firstImg?.imageUrl || firstImg?.url || firstImg?.filePath || '';

            const localSource = LOCAL_PROJECT_IMAGES[String(item.id)];

            return (
              <Card
                style={styles.card}
                onPress={() => navigateToProject(item)}
                accessibilityLabel={`${display.name}, ${display.location}`}>
                <View style={styles.imageWrap}>
                  {localSource ? (
                    <Image
                      source={localSource}
                      style={[styles.coverImage, { height: 200 }]}
                      resizeMode="cover"
                    />
                  ) : (
                    <RemoteImage
                      uri={imgUrl}
                      style={styles.coverImage}
                      aspectRatio={16 / 9}
                    />
                  )}
                  <View style={styles.badge}>
                    <AppText variant="caption" color={colors.white} style={styles.badgeText}>
                      ACTIVE PROJECT
                    </AppText>
                  </View>
                </View>

                <View style={styles.content}>
                  <AppText variant="h3" color={colors.primary} numberOfLines={1}>
                    {display.name}
                  </AppText>

                  {display.developer ? (
                    <AppText variant="caption" color={colors.gold} style={styles.developer}>
                      By {display.developer}
                    </AppText>
                  ) : null}

                  {display.location ? (
                    <View style={styles.infoRow}>
                      <Icon name="mapPin" size={14} color={colors.muted} />
                      <AppText variant="caption" color={colors.body} style={styles.infoText} numberOfLines={1}>
                        {display.location}
                      </AppText>
                    </View>
                  ) : null}

                  {display.survey ? (
                    <View style={styles.infoRow}>
                      <Icon name="shield" size={14} color={colors.muted} />
                      <AppText variant="caption" color={colors.muted} style={styles.infoText}>
                        Survey No: {display.survey}
                      </AppText>
                    </View>
                  ) : null}

                  <View style={styles.actionRow}>
                    <AppText variant="label" color={colors.primaryDark}>
                      View Specifications & Gallery
                    </AppText>
                    <Icon name="chevronRight" size={18} color={colors.primaryDark} />
                  </View>
                </View>
              </Card>
            );
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  subTitle: { marginTop: spacing.xs, marginBottom: spacing.md },
  chipRow: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: { fontWeight: '600' },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  card: {
    padding: 0,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  imageWrap: {
    width: '100%',
    backgroundColor: colors.cream,
    position: 'relative',
  },
  coverImage: { width: '100%' },
  badge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  badgeText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  content: { padding: spacing.md },
  developer: { marginTop: 2, marginBottom: spacing.xs, fontWeight: '600' },
  infoRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 6 },
  infoText: { flex: 1 },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
});
