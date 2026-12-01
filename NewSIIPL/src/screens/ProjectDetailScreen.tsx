import React, { useEffect, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getProjectById, getProjectImages, projectDisplay } from '../api/projects';
import { AppText, Button, Card, ErrorView, Icon, LoadingView, RemoteImage, Screen } from '../components';
import { colors, radius, spacing } from '../theme';
import type { Project, ProjectMedia } from '../types/api';
import type { RootStackParamList } from '../types/navigation';
import { openUrl, telUrl } from '../utils/links';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'ProjectDetailA'>;

const LOCAL_PROJECT_IMAGES: Record<string, any> = {
  '1': require('../assets/nilaya.jpeg'),
  '2': require('../assets/res.jpeg'),
  '3': require('../assets/g2.jpeg'),
};

export function ProjectDetailScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const projectId = route.params?.projectId;
  const { width: screenWidth } = useWindowDimensions();

  const [project, setProject] = useState<Project | null>(null);
  const [images, setImages] = useState<ProjectMedia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [activeMedia, setActiveMedia] = useState<ProjectMedia | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [proj, imgs] = await Promise.all([
        getProjectById(projectId),
        getProjectImages(projectId).catch(() => []),
      ]);
      setProject(proj ?? null);
      setImages(imgs);
    } catch (e: any) {
      setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  if (loading) {
    return (
      <Screen>
        <LoadingView label="Loading project details..." />
      </Screen>
    );
  }

  if (error || !project) {
    return (
      <Screen>
        <ErrorView
          error={error ?? new Error('Project not found')}
          onRetry={loadData}
        />
      </Screen>
    );
  }

  const display = projectDisplay(project);
  const heroImage = images[0]?.url;

  const localHero = projectId ? LOCAL_PROJECT_IMAGES[String(projectId)] : undefined;

  return (
    <Screen padded={false}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Hero Section */}
        <View style={styles.heroWrap}>
          {localHero ? (
            <Image source={localHero} style={[styles.heroImg, { height: 230 }]} resizeMode="cover" />
          ) : heroImage ? (
            <RemoteImage uri={heroImage} style={styles.heroImg} aspectRatio={16 / 9} />
          ) : (
            <View style={styles.heroPlaceholder} />
          )}
          <View style={styles.heroOverlay}>
            <AppText variant="h1" color={colors.white}>
              {display.name}
            </AppText>
            {display.developer ? (
              <AppText variant="label" color={colors.goldSoft}>
                {`DEVELOPED BY ${display.developer.toUpperCase()}`}
              </AppText>
            ) : null}
          </View>
        </View>

        <View style={styles.body}>
          {/* Quick Info Grid */}
          <Card style={styles.quickCard}>
            <View style={styles.quickRow}>
              <Icon name="mapPin" size={20} color={colors.primary} />
              <View style={styles.quickTextWrap}>
                <AppText variant="caption" color={colors.muted}>
                  Location
                </AppText>
                <AppText variant="body" color={colors.ink}>
                  {display.location || 'Prime Location'}
                </AppText>
              </View>
            </View>

            {display.survey ? (
              <View style={styles.quickRow}>
                <Icon name="shield" size={20} color={colors.primary} />
                <View style={styles.quickTextWrap}>
                  <AppText variant="caption" color={colors.muted}>
                    Survey Details
                  </AppText>
                  <AppText variant="body" color={colors.ink}>
                    Survey No: {display.survey}
                  </AppText>
                </View>
              </View>
            ) : null}

            <View style={styles.quickRow}>
              <Icon name="check" size={20} color={colors.success} />
              <View style={styles.quickTextWrap}>
                <AppText variant="caption" color={colors.muted}>
                  Clear Approvals
                </AppText>
                <AppText variant="body" color={colors.ink}>
                  Fully Verified Legal Documentation
                </AppText>
              </View>
            </View>
          </Card>

          {/* Action CTAs */}
          <View style={styles.ctaRow}>
            <Button
              label="Book Site Visit"
              style={styles.flexBtn}
              onPress={() => nav.navigate('SiteVisit')}
            />
            <Button
              label="Enquire"
              variant="outline"
              style={styles.flexBtn}
              onPress={() => nav.navigate('Enquiry', {
                projectId: project.id,
                propertyTitle: display.name,
                location: display.location,
              })}
            />
          </View>

          {/* Direct Contact Bar */}
          <Card style={styles.contactCard}>
            <AppText variant="h3" color={colors.primary}>
              Direct Developer Contact
            </AppText>
            <AppText variant="caption" color={colors.body} style={styles.contactSub}>
              Reach our authorized project representative directly.
            </AppText>
            <View style={styles.contactActions}>
              {display.phone ? (
                <Button
                  label={`Call ${display.phone}`}
                  variant="secondary"
                  style={styles.contactBtn}
                  onPress={() => openUrl(telUrl(display.phone))}
                />
              ) : null}
              {display.email ? (
                <Button
                  label="Email Developer"
                  variant="outline"
                  style={styles.contactBtn}
                  onPress={() => openUrl(`mailto:${display.email}`)}
                />
              ) : null}
            </View>
          </Card>

          {/* Gallery Showcase */}
          {images.length > 0 ? (
            <View style={styles.galleryWrap}>
              <View style={styles.galleryHeader}>
                <Icon name="image" size={20} color={colors.primary} />
                <AppText variant="h3" color={colors.primary} style={styles.galleryTitle}>
                  Project Gallery & Blueprints
                </AppText>
              </View>
              <View style={styles.galleryGrid}>
                {images.map((img, idx) => (
                  <Pressable
                    key={`project-img-${img.id ?? 'idx'}-${idx}`}
                    style={[
                      styles.galleryItem,
                      { width: (screenWidth - spacing.lg * 2 - spacing.sm * 2) / 3 },
                    ]}
                    onPress={() => setActiveMedia(img)}>
                    <RemoteImage uri={img.url} style={styles.galleryThumb} rounded={false} resizeMode="cover" />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Lightbox Modal */}
          {activeMedia ? (
            <Modal
              visible={true}
              transparent={true}
              animationType="fade"
              onRequestClose={() => setActiveMedia(null)}>
              <Pressable style={styles.modalBg} onPress={() => setActiveMedia(null)}>
                <View style={styles.modalContent}>
                  <RemoteImage
                    uri={activeMedia.url}
                    style={styles.modalImg}
                    aspectRatio={4 / 3}
                  />
                  <AppText variant="caption" color={colors.white} style={styles.modalCaption}>
                    {activeMedia.name || 'Project View'}
                  </AppText>
                </View>
              </Pressable>
            </Modal>
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    width: '100%',
    backgroundColor: colors.primaryDark,
    position: 'relative',
  },
  heroImg: { width: '100%' },
  heroPlaceholder: { height: 200, backgroundColor: colors.primaryDark },
  heroOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  body: { padding: spacing.lg },
  quickCard: { marginBottom: spacing.lg },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  quickTextWrap: { flex: 1 },
  ctaRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  flexBtn: { flex: 1 },
  contactCard: { marginBottom: spacing.xl },
  contactSub: { marginTop: 2, marginBottom: spacing.md },
  contactActions: { gap: spacing.sm },
  contactBtn: { width: '100%' },
  galleryWrap: { marginBottom: spacing.xxl },
  galleryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  galleryTitle: { marginLeft: spacing.xs },
  galleryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  galleryItem: {
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.softBg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  galleryThumb: { width: '100%', height: '100%' },
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  modalContent: { width: '100%', justifyContent: 'center' },
  modalImg: { width: '100%' },
  modalCaption: { textAlign: 'center', marginTop: spacing.md },
});
