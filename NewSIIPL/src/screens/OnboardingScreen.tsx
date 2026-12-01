import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Icon } from '../components';
import { colors, radius, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

interface OnboardingSlide {
  id: string;
  image: any;
  categoryLine: string;
  motto: string;
}

const SLIDES: OnboardingSlide[] = [
  {
    id: '1',
    image: require('../assets/onboard_villa.jpg'),
    categoryLine: 'Property   |   Construction   |   Investment',
    motto: 'Your Dream. Our Expertise.',
  },
  {
    id: '2',
    image: require('../assets/onboard_sky.jpg'),
    categoryLine: 'Luxury Living   |   Verified Projects   |   Instant Deals',
    motto: 'Building Futures with Trust & Excellence.',
  },
];

export function OnboardingScreen() {
  const nav = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const currentIndexRef = useRef(currentIndex);
  currentIndexRef.current = currentIndex;
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  // Responsive dynamic proportions
  const logoWidth = Math.min(screenWidth * 0.44, 160);
  const logoHeight = logoWidth * (408 / 612);
  const bottomControlsHeight = Math.max(insets.bottom, 16) + 76;

  useEffect(() => {
    flatListRef.current?.scrollToOffset({
      offset: screenWidth * currentIndexRef.current,
      animated: false,
    });
  }, [screenWidth]);

  const onMomentumScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const index = Math.round(x / screenWidth);
    setCurrentIndex(index);
  };

  const handleNext = () => {
    if (currentIndex < SLIDES.length - 1) {
      flatListRef.current?.scrollToIndex({
        index: currentIndex + 1,
        animated: true,
      });
    } else {
      handleGetStarted();
    }
  };

  const handleGetStarted = () => {
    nav.navigate('AuthPortal');
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      {/* Horizontal Swiping Carousel */}
      <FlatList
        ref={flatListRef}
        data={SLIDES}
        keyExtractor={item => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, index) => ({
          length: screenWidth,
          offset: screenWidth * index,
          index,
        })}
        onMomentumScrollEnd={onMomentumScrollEnd}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width: screenWidth, height: screenHeight }]}>
            <Image
              source={item.image}
              style={[styles.bgImage, { width: screenWidth, height: screenHeight }]}
              resizeMode="cover"
            />
            <View style={styles.darkOverlay} />

            {/* Brand Logo at Top / Center with safe notch padding */}
            <View style={[styles.brandContainer, { paddingTop: Math.max(insets.top, 24) + 12 }]}>
              <Image
                source={require('../assets/logo.png')}
                style={{ width: logoWidth, height: logoHeight }}
                resizeMode="contain"
              />
            </View>

            {/* Bottom Content Area with responsive spacing above bottom controls */}
            <View style={[styles.bottomContent, { paddingBottom: bottomControlsHeight }]}>
              {/* Category Line */}
              <AppText variant="caption" color="#CBD5E1" style={styles.categoryLine}>
                {item.categoryLine}
              </AppText>

              {/* Motto */}
              <AppText variant="body" color="#FFFFFF" style={styles.motto}>
                {item.motto}
              </AppText>
            </View>
          </View>
        )}
      />

      {/* Floating Bottom Navigation (Dots + Action Button) positioned safely above system buttons */}
      <View style={[styles.floatingControls, { bottom: Math.max(insets.bottom, 16) + 10 }]}>
        {/* Yellow/Golden Horizontal Pill Indicators matching reference image */}
        <View style={styles.dotsRow}>
          {SLIDES.map((_, i) => (
            <Pressable
              key={i}
              onPress={() => {
                flatListRef.current?.scrollToIndex({ index: i, animated: true });
                setCurrentIndex(i);
              }}
              style={[
                styles.dot,
                currentIndex === i ? styles.dotActive : styles.dotInactive,
              ]}
            />
          ))}
        </View>

        {/* Buttons Row */}
        <View style={styles.actionRow}>
          <Pressable
            style={styles.skipBtn}
            onPress={handleGetStarted}
            accessibilityRole="button"
            accessibilityLabel="Skip intro">
            <AppText variant="caption" color="#CBD5E1" style={styles.skipText}>
              Skip
            </AppText>
          </Pressable>

          <Pressable
            style={styles.nextBtn}
            onPress={handleNext}
            accessibilityRole="button"
            accessibilityLabel={currentIndex === SLIDES.length - 1 ? 'Get Started' : 'Next'}>
            <AppText variant="caption" color="#FFFFFF" style={styles.nextText}>
              {currentIndex === SLIDES.length - 1 ? 'Get Started' : 'Next'}
            </AppText>
            <Icon
              name="chevronRight"
              size={14}
              color="#FFFFFF"
            />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  slide: {
    justifyContent: 'space-between',
  },
  bgImage: {
    ...StyleSheet.absoluteFill,
  },
  darkOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  brandContainer: {
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  bottomContent: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  categoryLine: {
    fontSize: 12,
    letterSpacing: 1.2,
    fontWeight: '700',
    color: '#E2E8F0',
    marginBottom: 8,
    textAlign: 'center',
    textTransform: 'uppercase',
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  motto: {
    fontSize: 15,
    fontStyle: 'italic',
    fontWeight: '600',
    color: '#F8FAFC',
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  floatingControls: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: spacing.xl,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    gap: 8,
  },
  dot: {
    height: 4,
    borderRadius: 2,
  },
  dotActive: {
    width: 42,
    backgroundColor: '#F59E0B',
  },
  dotInactive: {
    width: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  skipBtn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  skipText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0F2038',
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderRadius: radius.pill,
  },
  nextText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
  },
});

