import React, { useMemo, useRef } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { useWatchlist, type WatchlistItem } from '../api/watchlist';
import { watchlistFly } from '../utils/watchlistFly';

interface WatchlistHeartButtonProps {
  item: WatchlistItem;
  size?: number;
  iconSize?: number;
}

// Tuning
const PARTICLE_COUNT = 18;
const BURST_DURATION = 1100;
const RING_DURATION = 450;
const FLOAT_DURATION = 950;
const CONFETTI_COLORS = ['#E11D48', '#F43F5E', '#FB7185', '#FDA4AF'];

// Mini hearts that float up after adding (x drift in px, start offset 0..1)
const FLOAT_HEARTS = [
  { dx: -16, rise: 62, size: 10, start: 0.02 },
  { dx: 14, rise: 74, size: 8, start: 0.1 },
  { dx: -4, rise: 88, size: 12, start: 0.18 },
  { dx: 20, rise: 56, size: 7, start: 0.26 },
];

interface Particle {
  dx: number;
  peakY: number;
  fall: number;
  rotate: number;
  width: number;
  height: number;
  color: string;
}

function createParticles(): Particle[] {
  return Array.from({ length: PARTICLE_COUNT }, (_, i) => {
    const base = (-160 + (140 * i) / (PARTICLE_COUNT - 1)) * (Math.PI / 180);
    const angle = base + (Math.random() - 0.5) * 0.35;
    const dist = 55 + Math.random() * 60;
    const square = Math.random() < 0.3;
    return {
      dx: Math.cos(angle) * dist * 1.2,
      peakY: Math.sin(angle) * dist,
      fall: 70 + Math.random() * 60,
      rotate: (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 420),
      width: square ? 5 : 7 + Math.random() * 2,
      height: square ? 5 : 3,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    };
  });
}

export function WatchlistHeartButton({
  item,
  size = 38,
  iconSize = 18,
}: WatchlistHeartButtonProps) {
  const { isWatchlisted, toggleWatchlist, ready, error } = useWatchlist();
  const active = isWatchlisted(item.id, item.listingType);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const tiltAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const pulse2Anim = useRef(new Animated.Value(0)).current;
  const burstAnim = useRef(new Animated.Value(0)).current;
  const floatAnim = useRef(new Animated.Value(0)).current;
  const particles = useMemo(createParticles, []);
  const btnRef = useRef<any>(null);

  const handlePress = async () => {
    // Stop in-flight animations so rapid taps restart cleanly
    [scaleAnim, tiltAnim, pulseAnim, pulse2Anim, burstAnim, floatAnim].forEach((a) =>
      a.stopAnimation(),
    );
    scaleAnim.setValue(1);
    tiltAnim.setValue(0);

    if (!active) {
      // Fly a heart from this button to the Watchlist tab
      btnRef.current?.measureInWindow((x: number, y: number, w: number, h: number) => {
        watchlistFly.fly({ x: x + w / 2, y: y + h / 2 });
      });

      // ADD: pop + wiggle + rings + confetti + floating hearts
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 0.65,
          duration: 80,
          useNativeDriver: true,
          easing: Easing.out(Easing.ease),
        }),
        Animated.spring(scaleAnim, {
          toValue: 1.35,
          friction: 3,
          tension: 180,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 5,
          tension: 80,
          useNativeDriver: true,
        }),
      ]).start();

      // Wiggle: left, right, left, settle
      Animated.sequence([
        Animated.timing(tiltAnim, { toValue: -1, duration: 70, useNativeDriver: true }),
        Animated.timing(tiltAnim, { toValue: 1, duration: 110, useNativeDriver: true }),
        Animated.timing(tiltAnim, { toValue: -0.5, duration: 90, useNativeDriver: true }),
        Animated.spring(tiltAnim, {
          toValue: 0,
          friction: 4,
          tension: 120,
          useNativeDriver: true,
        }),
      ]).start();

      pulseAnim.setValue(0);
      Animated.timing(pulseAnim, {
        toValue: 1,
        duration: RING_DURATION,
        useNativeDriver: true,
        easing: Easing.out(Easing.quad),
      }).start();

      // Second ring, slightly delayed and slower
      pulse2Anim.setValue(0);
      Animated.timing(pulse2Anim, {
        toValue: 1,
        duration: RING_DURATION + 150,
        delay: 130,
        useNativeDriver: true,
        easing: Easing.out(Easing.quad),
      }).start();

      burstAnim.setValue(0);
      Animated.timing(burstAnim, {
        toValue: 1,
        duration: BURST_DURATION,
        useNativeDriver: true,
        easing: Easing.linear,
      }).start();

      floatAnim.setValue(0);
      Animated.timing(floatAnim, {
        toValue: 1,
        duration: FLOAT_DURATION,
        useNativeDriver: true,
        easing: Easing.out(Easing.quad),
      }).start();
    } else {
      // REMOVE: gentle shrink and small tilt, no burst
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 0.7,
          duration: 110,
          useNativeDriver: true,
          easing: Easing.out(Easing.ease),
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 5,
          tension: 120,
          useNativeDriver: true,
        }),
      ]).start();
      Animated.sequence([
        Animated.timing(tiltAnim, { toValue: 0.5, duration: 80, useNativeDriver: true }),
        Animated.spring(tiltAnim, {
          toValue: 0,
          friction: 5,
          tension: 120,
          useNativeDriver: true,
        }),
      ]).start();
    }

    try {
      await toggleWatchlist(item);
    } catch (err) {
      Alert.alert(
        'Could not update interested properties',
        err instanceof Error ? err.message : 'Please try again.',
      );
    }
  };

  const ringStyle = (anim: Animated.Value, to: number) => ({
    transform: [
      { scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.9, to] }) },
    ],
    opacity: anim.interpolate({
      inputRange: [0, 0.15, 1],
      outputRange: [0, 0.8, 0],
    }),
  });

  const tilt = tiltAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-18deg', '18deg'],
  });

  const ringBase = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  return (
    <Pressable
      ref={btnRef}
      style={[styles.button, { width: size, height: size, borderRadius: size / 2 }]}
      onPress={handlePress}
      disabled={!ready}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      accessibilityRole="button"
      accessibilityLabel={active ? 'Remove from watchlist' : 'Add to watchlist'}>
      {/* Expanding outline rings */}
      <Animated.View
        pointerEvents="none"
        style={[styles.glowRing, ringBase, ringStyle(pulseAnim, 1.7)]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.glowRing, styles.glowRingSoft, ringBase, ringStyle(pulse2Anim, 2.1)]}
      />

      {/* Confetti burst + floating mini hearts */}
      <View pointerEvents="none" style={styles.confettiLayer}>
        {particles.map((p, i) => {
          const translateX = burstAnim.interpolate({
            inputRange: [0, 0.4, 1],
            outputRange: [0, p.dx * 0.85, p.dx],
          });
          const translateY = burstAnim.interpolate({
            inputRange: [0, 0.15, 0.4, 1],
            outputRange: [0, p.peakY * 0.7, p.peakY, p.peakY + p.fall],
          });
          const rotate = burstAnim.interpolate({
            inputRange: [0, 1],
            outputRange: ['0deg', `${p.rotate}deg`],
          });
          const opacity = burstAnim.interpolate({
            inputRange: [0, 0.04, 0.65, 1],
            outputRange: [0, 1, 1, 0],
          });
          return (
            <Animated.View
              key={`c${i}`}
              style={{
                position: 'absolute',
                width: p.width,
                height: p.height,
                borderRadius: 1,
                backgroundColor: p.color,
                opacity,
                transform: [{ translateX }, { translateY }, { rotate }],
              }}
            />
          );
        })}

        {FLOAT_HEARTS.map((h, i) => {
          const translateY = floatAnim.interpolate({
            inputRange: [0, h.start, 1],
            outputRange: [0, 0, -h.rise],
          });
          const translateX = floatAnim.interpolate({
            inputRange: [0, h.start, (h.start + 1) / 2, 1],
            outputRange: [0, 0, h.dx, h.dx * 0.4],
          });
          const opacity = floatAnim.interpolate({
            inputRange: [0, h.start, h.start + 0.12, 0.75, 1],
            outputRange: [0, 0, 1, 0.9, 0],
          });
          const scale = floatAnim.interpolate({
            inputRange: [0, h.start, h.start + 0.15, 1],
            outputRange: [0.3, 0.3, 1.1, 0.8],
          });
          return (
            <Animated.View
              key={`h${i}`}
              style={{
                position: 'absolute',
                opacity,
                transform: [{ translateX }, { translateY }, { scale }],
              }}>
              <Icon name="heart" size={h.size} color="#FB7185" fill="#FB7185" strokeWidth={0} />
            </Animated.View>
          );
        })}
      </View>

      {/* Heart icon with bounce + wiggle */}
      <Animated.View style={{ transform: [{ scale: scaleAnim }, { rotate: tilt }] }}>
        <Icon
          name="heart"
          size={iconSize}
          color={active ? '#EF4444' : '#64748B'}
          fill={active ? '#EF4444' : 'none'}
          strokeWidth={active ? 0 : 2}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
  },
  glowRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#FB7185',
    backgroundColor: 'transparent',
  },
  glowRingSoft: {
    borderWidth: 1.5,
    borderColor: '#FDA4AF',
  },
  confettiLayer: {
    position: 'absolute',
    width: 0,
    height: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
