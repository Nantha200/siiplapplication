import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { AppText } from './AppText';

interface WelcomePopupProps {
  visible: boolean;
  userName?: string;
  onClose: () => void;
  onSelectRent: () => void;
  onSelectLease: () => void;
}

export function WelcomePopup({
  visible,
  userName,
  onClose,
  onSelectRent,
  onSelectLease,
}: WelcomePopupProps) {
  const { width, height } = useWindowDimensions();
  const popupWidth = Math.min(width - 4, 460, (height - 24) * (1024 / 935));
  const popupHeight = Math.round(popupWidth * (935 / 1024));

  // 1. Entrance / Exit Springs
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const popupScale = useRef(new Animated.Value(0.7)).current;
  const popupTranslateY = useRef(new Animated.Value(40)).current;

  // 2. GOLDEN ORBIT / RING ROTATION & PULSING AURA ANIMATIONS
  const goldenOrbitRotateAnim = useRef(new Animated.Value(0)).current;
  const goldenAuraPulseAnim = useRef(new Animated.Value(0.92)).current;
  const goldenRingShimmerAnim = useRef(new Animated.Value(0)).current;
  const goldenRibbonFloatAnim = useRef(new Animated.Value(0)).current;

  // 3. Twinkling Golden Sparkles
  const sparklePulse1 = useRef(new Animated.Value(1)).current;
  const sparklePulse2 = useRef(new Animated.Value(0.8)).current;
  const sparklePulse3 = useRef(new Animated.Value(1.1)).current;

  // 4. Interactive Touch Feedback
  const rentPressScale = useRef(new Animated.Value(1)).current;
  const leasePressScale = useRef(new Animated.Value(1)).current;
  const closePressScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (visible) {
      // Reset values
      backdropAnim.setValue(0);
      popupScale.setValue(0.7);
      popupTranslateY.setValue(40);
      goldenAuraPulseAnim.setValue(0.92);
      goldenRingShimmerAnim.setValue(0);
      goldenRibbonFloatAnim.setValue(0);

      // Entrance Spring Sequence
      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        Animated.spring(popupScale, {
          toValue: 1,
          friction: 6.5,
          tension: 75,
          useNativeDriver: true,
        }),
        Animated.timing(popupTranslateY, {
          toValue: 0,
          duration: 320,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
      ]).start();

      // Continuous Animation 1: Golden Energy Orbit 360-degree Continuous Rotation
      const ringRotateLoop = Animated.loop(
        Animated.timing(goldenOrbitRotateAnim, {
          toValue: 1,
          duration: 10000,
          useNativeDriver: true,
          easing: Easing.linear,
        })
      );

      // Continuous Animation 2: Golden Halo & Aura Pulse (Glowing radiance behind the popup)
      const auraPulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(goldenAuraPulseAnim, {
            toValue: 1.2,
            duration: 1600,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.ease),
          }),
          Animated.timing(goldenAuraPulseAnim, {
            toValue: 0.92,
            duration: 1600,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.ease),
          }),
        ])
      );

      // Continuous Animation 3: Golden Ribbon & Particle Floating Up/Down
      const ribbonLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(goldenRibbonFloatAnim, {
            toValue: -8,
            duration: 2000,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.sin),
          }),
          Animated.timing(goldenRibbonFloatAnim, {
            toValue: 0,
            duration: 2000,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.sin),
          }),
        ])
      );

      // Continuous Animation 4: Golden Sparkles Twinkling
      const sparkleLoop1 = Animated.loop(
        Animated.sequence([
          Animated.timing(sparklePulse1, { toValue: 1.45, duration: 1100, useNativeDriver: true }),
          Animated.timing(sparklePulse1, { toValue: 0.85, duration: 1100, useNativeDriver: true }),
        ])
      );
      const sparkleLoop2 = Animated.loop(
        Animated.sequence([
          Animated.timing(sparklePulse2, { toValue: 1.4, duration: 1300, useNativeDriver: true }),
          Animated.timing(sparklePulse2, { toValue: 0.75, duration: 1300, useNativeDriver: true }),
        ])
      );
      const sparkleLoop3 = Animated.loop(
        Animated.sequence([
          Animated.timing(sparklePulse3, { toValue: 1.5, duration: 950, useNativeDriver: true }),
          Animated.timing(sparklePulse3, { toValue: 0.8, duration: 950, useNativeDriver: true }),
        ])
      );

      ringRotateLoop.start();
      auraPulseLoop.start();
      ribbonLoop.start();
      sparkleLoop1.start();
      sparkleLoop2.start();
      sparkleLoop3.start();

      return () => {
        ringRotateLoop.stop();
        auraPulseLoop.stop();
        ribbonLoop.stop();
        sparkleLoop1.stop();
        sparkleLoop2.stop();
        sparkleLoop3.stop();
      };
    } else {
      backdropAnim.setValue(0);
    }
  }, [
    visible,
    backdropAnim,
    popupScale,
    popupTranslateY,
    goldenOrbitRotateAnim,
    goldenAuraPulseAnim,
    goldenRingShimmerAnim,
    goldenRibbonFloatAnim,
    sparklePulse1,
    sparklePulse2,
    sparklePulse3,
  ]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(popupScale, {
        toValue: 0.8,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(popupTranslateY, {
        toValue: 30,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onClose();
    });
  };

  const handlePressRent = () => {
    Animated.sequence([
      Animated.timing(rentPressScale, { toValue: 0.92, duration: 80, useNativeDriver: true }),
      Animated.timing(rentPressScale, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start(() => {
      handleClose();
      onSelectRent();
    });
  };

  const handlePressLease = () => {
    Animated.sequence([
      Animated.timing(leasePressScale, { toValue: 0.92, duration: 80, useNativeDriver: true }),
      Animated.timing(leasePressScale, { toValue: 1, duration: 100, useNativeDriver: true }),
    ]).start(() => {
      handleClose();
      onSelectLease();
    });
  };

  const formattedName = userName?.trim();
  const nameFontSize = Math.max(12, Math.min(16, Math.round(popupHeight * 0.038)));
  const nameLineHeight = Math.round(nameFontSize * 1.2);

  // Rotation interpolation for golden orbit light rings
  const ringRotation = goldenOrbitRotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const ringCounterRotation = goldenOrbitRotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
      statusBarTranslucent>
      <Animated.View style={[styles.modalBackdrop, { opacity: backdropAnim }]}>
        {/* Soft semi-transparent backdrop (No solid black) - Clicking outside dismisses */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss popup overlay"
        />

        {/* Master Container */}
        <Animated.View
          style={[
            styles.popupMasterContainer,
            {
              width: popupWidth,
              height: popupHeight,
              transform: [
                { scale: popupScale },
                { translateY: popupTranslateY },
              ],
            },
          ]}>
          {/* =================================================================== */}
          {/* 1. ANIMATED GOLDEN RADIANT GLOW BEHIND THE WHOLE POPUP SCENE */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.behindGoldenAura,
              {
                transform: [{ scale: goldenAuraPulseAnim }],
                opacity: goldenAuraPulseAnim.interpolate({
                  inputRange: [0.92, 1.2],
                  outputRange: [0.45, 0.9],
                }),
              },
            ]}
          />

          {/* =================================================================== */}
          {/* 2. ANIMATED ROTATING GOLDEN ENERGY ORBIT RINGS */}
          {/* Swirling clockwise around the upper building and cards */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.goldenOrbitOuterRing,
              {
                transform: [{ rotate: ringRotation }, { scale: goldenAuraPulseAnim }],
              },
            ]}>
            <View style={styles.orbitLightParticle1} />
            <View style={styles.orbitLightParticle2} />
          </Animated.View>

          {/* Counter-rotating Inner Golden Energy Orbit */}
          <Animated.View
            style={[
              styles.goldenOrbitInnerRing,
              {
                transform: [{ rotate: ringCounterRotation }],
              },
            ]}>
            <View style={styles.orbitLightParticle3} />
            <View style={styles.orbitLightParticle4} />
          </Animated.View>

          {/* =================================================================== */}
          {/* 3. THE EXACT PRISTINE ARTWORK (Transparent PNG, No Black Background) */}
          {/* =================================================================== */}
          <Image
            source={require('../assets/welcome_exact_transparent.png')}
            style={styles.masterArtwork}
            resizeMode="contain"
          />

          {/* =================================================================== */}
          {/* 4. ANIMATED GOLDEN RIBBONS & CONFETTI FLUTTERING OVERLAY */}
          {/* Fluttering ribbons on top-left and top-right */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.goldenRibbonLeft,
              {
                transform: [
                  { translateY: goldenRibbonFloatAnim },
                  {
                    rotate: goldenRibbonFloatAnim.interpolate({
                      inputRange: [-8, 0],
                      outputRange: ['-18deg', '-8deg'],
                    }),
                  },
                ],
              },
            ]}>
            <View style={styles.ribbonShapeGold} />
          </Animated.View>

          <Animated.View
            style={[
              styles.goldenRibbonRight,
              {
                transform: [
                  { translateY: goldenRibbonFloatAnim },
                  {
                    rotate: goldenRibbonFloatAnim.interpolate({
                      inputRange: [-8, 0],
                      outputRange: ['15deg', '25deg'],
                    }),
                  },
                ],
              },
            ]}>
            <View style={styles.ribbonShapeOrange} />
          </Animated.View>

          {/* =================================================================== */}
          {/* 5. TWINKLING GOLDEN PARTICLES & DIAMOND SPARKLES */}
          {/* Positioned along the golden aura rings */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.sparkleDiamond1,
              {
                transform: [{ scale: sparklePulse1 }, { translateY: goldenRibbonFloatAnim }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.sparkleDiamond2,
              {
                transform: [{ scale: sparklePulse2 }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.sparkleDiamond3,
              {
                transform: [{ scale: sparklePulse3 }, { translateY: goldenRibbonFloatAnim }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.sparkleDiamond4,
              {
                transform: [{ scale: sparklePulse1 }],
              },
            ]}
          />

          {/* =================================================================== */}
          {/* 6. DYNAMIC USER NAME OVERLAY (Safe fallback matching font) */}
          {/* =================================================================== */}
          {formattedName ? (
            <View style={styles.dynamicNamePill}>
              <AppText
                variant="h3"
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                maxFontSizeMultiplier={1.1}
                style={[
                  styles.dynamicNameText,
                  { fontSize: nameFontSize, lineHeight: nameLineHeight },
                ]}>
                Hi,{' '}
                <AppText
                  variant="h3"
                  maxFontSizeMultiplier={1.1}
                  style={[
                    styles.dynamicNameHighlight,
                    { fontSize: nameFontSize, lineHeight: nameLineHeight },
                  ]}>
                  {formattedName}!
                </AppText>
              </AppText>
            </View>
          ) : null}

          {/* =================================================================== */}
          {/* 7. INTERACTIVE CLOSE BUTTON HOTSPOT */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.closeBtnOverlayWrap,
              { transform: [{ scale: closePressScale }] },
            ]}>
            <Pressable
              style={styles.closeBtnHitArea}
              onPressIn={() =>
                Animated.timing(closePressScale, {
                  toValue: 0.88,
                  duration: 60,
                  useNativeDriver: true,
                }).start()
              }
              onPressOut={() =>
                Animated.timing(closePressScale, {
                  toValue: 1,
                  duration: 80,
                  useNativeDriver: true,
                }).start()
              }
              onPress={handleClose}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
              accessibilityRole="button"
              accessibilityLabel="Close welcome popup">
              <View style={styles.closeGlowDot} />
            </Pressable>
          </Animated.View>

          {/* =================================================================== */}
          {/* 8. INTERACTIVE RENT CARD HOTSPOT */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.rentCardHotspot,
              { transform: [{ scale: rentPressScale }] },
            ]}>
            <Pressable
              style={styles.fullCardHitArea}
              onPress={handlePressRent}
              accessibilityRole="button"
              accessibilityLabel="Find construction properties for rent">
              <View style={styles.arrowPulseRent} />
            </Pressable>
          </Animated.View>

          {/* =================================================================== */}
          {/* 9. INTERACTIVE LEASE CARD HOTSPOT */}
          {/* =================================================================== */}
          <Animated.View
            style={[
              styles.leaseCardHotspot,
              { transform: [{ scale: leasePressScale }] },
            ]}>
            <Pressable
              style={styles.fullCardHitArea}
              onPress={handlePressLease}
              accessibilityRole="button"
              accessibilityLabel="Explore construction properties for lease">
              <View style={styles.arrowPulseLease} />
            </Pressable>
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)', // Soft translucent backdrop (no solid black)
    justifyContent: 'center',
    alignItems: 'center',
  },
  popupMasterContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // 1. Radiant pulsing golden glow behind the artwork
  behindGoldenAura: {
    position: 'absolute',
    width: '84%',
    height: '84%',
    borderRadius: 70,
    backgroundColor: 'rgba(255, 175, 25, 0.22)',
    shadowColor: '#FFB800',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.95,
    shadowRadius: 55,
  },
  // 2. Swirling Golden Orbit Rings
  goldenOrbitOuterRing: {
    position: 'absolute',
    width: '88%',
    height: '75%',
    top: '10%',
    borderRadius: 80,
    borderWidth: 2.5,
    borderColor: 'rgba(255, 215, 0, 0.55)',
    borderStyle: 'dashed',
    zIndex: 1,
  },
  goldenOrbitInnerRing: {
    position: 'absolute',
    width: '74%',
    height: '62%',
    top: '16%',
    borderRadius: 70,
    borderWidth: 1.8,
    borderColor: 'rgba(255, 170, 0, 0.45)',
    borderStyle: 'dashed',
    zIndex: 1,
  },
  orbitLightParticle1: {
    position: 'absolute',
    top: -6,
    left: '30%',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FFE600',
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 5,
  },
  orbitLightParticle2: {
    position: 'absolute',
    bottom: -6,
    right: '25%',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#FFA500',
    shadowColor: '#FF8C00',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 5,
  },
  orbitLightParticle3: {
    position: 'absolute',
    top: '40%',
    left: -5,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFD700',
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 4,
  },
  orbitLightParticle4: {
    position: 'absolute',
    top: '45%',
    right: -5,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#FF9500',
    shadowColor: '#FF8000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 4,
  },
  // Master Artwork
  masterArtwork: {
    width: '100%',
    height: '100%',
    zIndex: 2,
  },
  // 3. Floating Golden Ribbons
  goldenRibbonLeft: {
    position: 'absolute',
    top: '18%',
    left: '12%',
    zIndex: 10,
  },
  goldenRibbonRight: {
    position: 'absolute',
    top: '18%',
    right: '12%',
    zIndex: 10,
  },
  ribbonShapeGold: {
    width: 18,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FFC72C',
    shadowColor: '#FFA500',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 5,
    elevation: 4,
  },
  ribbonShapeOrange: {
    width: 18,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FF6B00',
    shadowColor: '#FF5A1F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 5,
    elevation: 4,
  },
  // 4. Twinkling Golden Diamonds & Sparkles
  sparkleDiamond1: {
    position: 'absolute',
    top: '34%',
    left: '8%',
    width: 15,
    height: 15,
    borderRadius: 3,
    backgroundColor: '#FFE66D',
    transform: [{ rotate: '45deg' }],
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 5,
    zIndex: 10,
  },
  sparkleDiamond2: {
    position: 'absolute',
    top: '67%',
    left: '6%',
    width: 13,
    height: 13,
    borderRadius: 3,
    backgroundColor: '#FFAA00',
    transform: [{ rotate: '45deg' }],
    shadowColor: '#FF8C00',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 5,
    zIndex: 10,
  },
  sparkleDiamond3: {
    position: 'absolute',
    top: '68%',
    right: '7%',
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: '#FFE66D',
    transform: [{ rotate: '45deg' }],
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 9,
    elevation: 5,
    zIndex: 10,
  },
  sparkleDiamond4: {
    position: 'absolute',
    top: '32%',
    right: '16%',
    width: 11,
    height: 11,
    borderRadius: 2.5,
    backgroundColor: '#FFAA00',
    transform: [{ rotate: '45deg' }],
    shadowColor: '#FF9500',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 7,
    elevation: 5,
    zIndex: 10,
  },
  // Dynamic Name Placement
  dynamicNamePill: {
    position: 'absolute',
    top: '50.3%',
    height: '5.0%',
    alignSelf: 'center',
    minWidth: '46%',
    maxWidth: '70%',
    backgroundColor: '#FBFBFB',
    paddingHorizontal: 14,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
  },
  dynamicNameText: {
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    includeFontPadding: false,
  },
  dynamicNameHighlight: {
    fontWeight: '900',
    color: '#2563EB',
    includeFontPadding: false,
  },
  // Close Button Interactive Zone
  closeBtnOverlayWrap: {
    position: 'absolute',
    top: '39.5%',
    right: '12%',
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
  },
  closeBtnHitArea: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
  },
  closeGlowDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'transparent',
  },
  // Rent Card Hotspot
  rentCardHotspot: {
    position: 'absolute',
    left: '19.5%',
    top: '62%',
    width: '30%',
    height: '26.5%',
    borderRadius: 20,
    zIndex: 20,
    overflow: 'hidden',
  },
  fullCardHitArea: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    padding: 8,
  },
  arrowPulseRent: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 90, 31, 0.12)',
    position: 'absolute',
    bottom: 6,
    right: 8,
  },
  // Lease Card Hotspot
  leaseCardHotspot: {
    position: 'absolute',
    right: '19.5%',
    top: '62%',
    width: '30%',
    height: '26.5%',
    borderRadius: 20,
    zIndex: 20,
    overflow: 'hidden',
  },
  arrowPulseLease: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(2, 132, 199, 0.12)',
    position: 'absolute',
    bottom: 6,
    right: 8,
  },
});
