import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  ImageStyle,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radius, spacing } from '../theme';
import { AppText } from './AppText';
import { Icon } from './Icon';

interface Props {
  uri?: string | null;
  /** Optional reliable image URL used if primary uri fails to load (e.g. 404 or connection error) */
  fallbackUri?: string | null;
  /** Accessibility description (the website `alt`). Empty => decorative. */
  alt?: string;
  aspectRatio?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  rounded?: boolean;
  resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
  fallbackText?: string;
  showLoadingText?: boolean;
  showRetry?: boolean;
}

/**
 * High-performance Remote Image component with:
 * - Animated Skeleton Loader with glowing pulse
 * - Fast image prefetching & disk cache
 * - Smooth fade-in transition
 * - Automatic seamless fallbackUri recovery
 * - Instant branded fallback for missing/invalid images
 * - Graceful error state with one-tap retry
 */
export function RemoteImage({
  uri,
  fallbackUri,
  alt = '',
  aspectRatio,
  style,
  imageStyle,
  rounded = true,
  resizeMode = 'cover',
  fallbackText = 'Property Image',
  showLoadingText = true,
  showRetry = true,
}: Props) {
  const flattenedStyle = StyleSheet.flatten(style) as ViewStyle | undefined;
  const effectiveAspectRatio =
    aspectRatio !== undefined
      ? aspectRatio
      : flattenedStyle?.height !== undefined || flattenedStyle?.flex !== undefined
      ? undefined
      : 16 / 9;

  const cleanUri = typeof uri === 'string' ? uri.trim() : '';
  const cleanFallback = typeof fallbackUri === 'string' ? fallbackUri.trim() : '';

  const initialTargetUri = cleanUri || cleanFallback;
  const [activeUri, setActiveUri] = useState<string>(initialTargetUri);
  const [hasSwitchedToFallback, setHasSwitchedToFallback] = useState(false);

  const hasValidUri =
    Boolean(activeUri) &&
    activeUri !== 'null' &&
    activeUri !== 'undefined' &&
    activeUri.length > 5;

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    hasValidUri ? 'loading' : 'error',
  );
  const [retryKey, setRetryKey] = useState(0);

  // Animated shimmer pulse for skeleton loader
  const pulseAnim = useRef(new Animated.Value(0.4)).current;
  // Fade in animation for loaded image
  const imageOpacity = useRef(new Animated.Value(0)).current;

  // Pulse animation loop
  useEffect(() => {
    let pulseLoop: Animated.CompositeAnimation | null = null;

    if (status === 'loading') {
      pulseAnim.setValue(0.4);
      pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.9,
            duration: 850,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0.4,
            duration: 850,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
      pulseLoop.start();
    }

    return () => {
      if (pulseLoop) {
        pulseLoop.stop();
      }
      pulseAnim.stopAnimation();
    };
  }, [status, pulseAnim]);

  // Reset state when primary uri or fallbackUri changes
  useEffect(() => {
    const target = cleanUri || cleanFallback;
    setActiveUri(target);
    setHasSwitchedToFallback(false);

    if (!target || target === 'null' || target === 'undefined' || target.length <= 5) {
      setStatus('error');
      imageOpacity.setValue(0);
      return;
    }

    setStatus('loading');
    imageOpacity.setValue(0);
  }, [cleanUri, cleanFallback, retryKey, imageOpacity]);

  const handleLoadSuccess = () => {
    setStatus('ready');
    Animated.timing(imageOpacity, {
      toValue: 1,
      duration: 250,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  };

  const handleLoadError = () => {
    // If primary failed and fallbackUri exists and hasn't been tried yet, seamlessly try fallback
    if (!hasSwitchedToFallback && cleanFallback && activeUri !== cleanFallback) {
      setHasSwitchedToFallback(true);
      setActiveUri(cleanFallback);
      setStatus('loading');
      imageOpacity.setValue(0);
      return;
    }
    setStatus('error');
  };

  const handleRetry = () => {
    setHasSwitchedToFallback(false);
    setActiveUri(cleanUri || cleanFallback);
    setRetryKey(k => k + 1);
  };

  const decorative = alt.trim() === '';

  return (
    <View
      style={[
        styles.box,
        effectiveAspectRatio ? { aspectRatio: effectiveAspectRatio } : undefined,
        rounded && styles.rounded,
        style,
      ]}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={decorative ? undefined : alt || fallbackText}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}>
      {/* 1. SKELETON LOADER (Visible while image is loading) */}
      {status === 'loading' && (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.skeletonContainer,
            { opacity: pulseAnim },
          ]}
          pointerEvents="none">
          {/* Subtle architectural background pattern */}
          <View style={styles.skeletonShimmer} />
          
          <View style={styles.skeletonContent}>
            <View style={styles.skeletonIconBadge}>
              <Icon name="home" size={24} color="#C4A8A8" strokeWidth={1.8} />
            </View>

            {/* Loading Indicator with Spinner */}
            <View style={styles.loadingPill}>
              <ActivityIndicator size="small" color={colors.primary} />
              {showLoadingText && (
                <AppText variant="caption" style={styles.loadingPillText}>
                  Loading image...
                </AppText>
              )}
            </View>
          </View>
        </Animated.View>
      )}

      {/* 2. REAL IMAGE (Hidden until loaded, then smoothly fades in) */}
      {hasValidUri && status !== 'error' && (
        <Animated.Image
          key={`${activeUri}-${retryKey}`}
          source={{
            uri: activeUri,
            cache: 'force-cache',
          }}
          resizeMode={resizeMode}
          onLoad={handleLoadSuccess}
          onError={handleLoadError}
          progressiveRenderingEnabled={true}
          style={[
            StyleSheet.absoluteFill,
            imageStyle,
            { opacity: imageOpacity },
          ]}
        />
      )}

      {/* 3. GRACEFUL FALLBACK (When URI is missing, invalid, or failed) */}
      {status === 'error' && (
        <View style={[StyleSheet.absoluteFill, styles.fallbackContainer]}>
          {cleanFallback ? (
            <Image
              source={{ uri: cleanFallback }}
              style={[StyleSheet.absoluteFill, imageStyle]}
              resizeMode={resizeMode}
            />
          ) : null}
          {hasValidUri ? (
            <View style={styles.fallbackCenterWrap}>
              {!cleanFallback ? (
                <>
                  <Icon name="image" size={showRetry ? 28 : 20} color={colors.muted} />
                  {showRetry ? (
                    <AppText variant="caption" style={styles.fallbackTitleText} numberOfLines={2}>
                      {fallbackText}
                    </AppText>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : (
            <View style={styles.fallbackCenterWrap}>
              <Icon name="image" size={28} color={colors.muted} />
              <AppText variant="caption" style={styles.fallbackTitleText} numberOfLines={2}>
                {fallbackText}
              </AppText>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    backgroundColor: '#F7F1EE',
    overflow: 'hidden',
    position: 'relative',
  },
  rounded: {
    borderRadius: radius.lg,
  },
  skeletonContainer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#EFE6E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  skeletonShimmer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#F5ECE8',
    opacity: 0.6,
  },
  skeletonContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  skeletonIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FAF5F3',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#730000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  loadingPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.primary,
  },
  fallbackContainer: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FAF4F2',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.sm,
    gap: 4,
  },
  fallbackIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#F3E8E4',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  fallbackCenterWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    gap: 6,
  },
  fallbackTitleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B5454',
    textAlign: 'center',
  },
  fallbackSubText: {
    fontSize: 10,
    color: '#A08888',
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(115, 0, 0, 0.08)',
  },
  retryButtonOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    elevation: 2,
  },
  retryButtonText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
  },
});
