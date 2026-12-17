import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  Alert,
  Animated,
  BackHandler,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type AlertButton,
  type AlertOptions,
} from 'react-native';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export type AlertVariant = 'destructive' | 'success' | 'warning' | 'info';

export interface CustomAlertPayload {
  id?: string;
  title: string;
  message?: string;
  buttons?: AlertButton[];
  options?: AlertOptions;
  variant?: AlertVariant;
  icon?: IconName;
}

type AlertListener = (payload: CustomAlertPayload) => void;

const listenerStack: AlertListener[] = [];
const pendingQueue: CustomAlertPayload[] = [];

export function registerAlertListener(listener: AlertListener): () => void {
  listenerStack.push(listener);
  while (pendingQueue.length > 0) {
    const nextAlert = pendingQueue.shift();
    if (nextAlert) {
      listener(nextAlert);
    }
  }
  return () => {
    const idx = listenerStack.lastIndexOf(listener);
    if (idx !== -1) {
      listenerStack.splice(idx, 1);
    }
  };
}

export function showCustomAlert(payload: CustomAlertPayload): void {
  if (listenerStack.length > 0) {
    const active = listenerStack[listenerStack.length - 1];
    active(payload);
  } else {
    pendingQueue.push(payload);
  }
}

export function hideCustomAlert(): void {
  // Handled via modal dismiss
}

export function resetCustomAlertState(): void {
  pendingQueue.length = 0;
  listenerStack.length = 0;
}

// Auto-detect alert variant based on title, message, and button styles
function detectAlertVariant(
  title?: string,
  message?: string,
  buttons?: AlertButton[],
): AlertVariant {
  const fullText = `${title || ''} ${message || ''}`.toLowerCase();
  const hasDestructive = buttons?.some(
    b => b.style === 'destructive' || /delete|remove|reject|discard|cancel application|withdraw/i.test(b.text || ''),
  );

  if (hasDestructive || /delete|remove|destroy|cannot be undone|erase|terminate|discard/i.test(fullText)) {
    return 'destructive';
  }
  if (/failed|error|unable|cannot|must be|warning|overdue|caution|required|invalid|denied|blocked/i.test(fullText)) {
    return 'warning';
  }
  if (/success|saved|downloaded|verified|cleared|approved|completed|done|invoice generated/i.test(fullText)) {
    return 'success';
  }
  return 'info';
}

// Global Interceptor: Patches React Native's Alert.alert to route through this redesigned modal
if (!(Alert as any).__isCustomAlertPatched) {
  (Alert as any).__isCustomAlertPatched = true;
  const originalAlert = Alert.alert.bind(Alert);

  Alert.alert = ((
    title?: string,
    message?: string,
    buttons?: AlertButton[],
    options?: AlertOptions,
  ) => {
    const rawButtons = buttons && buttons.length > 0 ? buttons : [{ text: 'OK' }];
    const variant = detectAlertVariant(title, message, rawButtons);

    showCustomAlert({
      id: `alert-${Date.now()}-${Math.random()}`,
      title: title || '',
      message: message || '',
      buttons: rawButtons,
      options,
      variant,
    });
  }) as typeof Alert.alert;

  (Alert as any).originalAlert = originalAlert;
}

export interface GlobalAlertModalProps {
  useOverlay?: boolean;
}

export function GlobalAlertModal({ useOverlay = false }: GlobalAlertModalProps = {}): React.JSX.Element | null {
  const [currentAlert, setCurrentAlert] = useState<CustomAlertPayload | null>(null);
  const queueRef = useRef<CustomAlertPayload[]>([]);
  const currentAlertRef = useRef<CustomAlertPayload | null>(null);
  currentAlertRef.current = currentAlert;

  const { width } = useWindowDimensions();

  const backdropAnim = useRef(new Animated.Value(0)).current;
  const cardScaleAnim = useRef(new Animated.Value(0.88)).current;
  const cardOpacityAnim = useRef(new Animated.Value(0)).current;

  const dismissCurrent = useCallback((callback?: () => void) => {
    Animated.parallel([
      Animated.timing(backdropAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: false,
      }),
      Animated.timing(cardOpacityAnim, {
        toValue: 0,
        duration: 120,
        useNativeDriver: false,
      }),
      Animated.timing(cardScaleAnim, {
        toValue: 0.92,
        duration: 120,
        useNativeDriver: false,
      }),
    ]).start(() => {
      setCurrentAlert(null);
      callback?.();

      if (queueRef.current.length > 0) {
        const next = queueRef.current.shift();
        if (next) {
          setTimeout(() => {
            setCurrentAlert(next);
          }, 40);
        }
      }
    });
  }, [backdropAnim, cardOpacityAnim, cardScaleAnim]);

  useEffect(() => {
    const queue = queueRef.current;
    const unsubscribe = registerAlertListener(payload => {
      if (!currentAlertRef.current) {
        setCurrentAlert(payload);
      } else {
        queue.push(payload);
      }
    });
    return () => {
      unsubscribe();
      queue.length = 0;
    };
  }, []);

  useEffect(() => {
    if (currentAlert) {
      backdropAnim.setValue(0);
      cardScaleAnim.setValue(0.88);
      cardOpacityAnim.setValue(0);

      Animated.parallel([
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(cardOpacityAnim, {
          toValue: 1,
          duration: 160,
          useNativeDriver: false,
        }),
        Animated.spring(cardScaleAnim, {
          toValue: 1,
          friction: 8,
          tension: 75,
          useNativeDriver: false,
        }),
      ]).start();
    }
  }, [currentAlert, backdropAnim, cardOpacityAnim, cardScaleAnim]);

  const handleButtonPress = useCallback((btn: AlertButton) => {
    btn.onPress?.();
    dismissCurrent();
  }, [dismissCurrent]);

  const handleBackdropPress = useCallback(() => {
    if (currentAlert?.options?.cancelable !== false) {
      const cancelBtn = currentAlert?.buttons?.find(b => b.style === 'cancel');
      if (cancelBtn) {
        handleButtonPress(cancelBtn);
      } else {
        currentAlert?.options?.onDismiss?.();
        dismissCurrent();
      }
    }
  }, [currentAlert, handleButtonPress, dismissCurrent]);

  useEffect(() => {
    if (!useOverlay || !currentAlert) {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      handleBackdropPress();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [useOverlay, currentAlert, handleBackdropPress]);

  if (!currentAlert) {
    return null;
  }

  const { title, message, buttons = [{ text: 'OK' }] } = currentAlert;
  const variant = currentAlert.variant || detectAlertVariant(title, message, buttons);

  const getVariantConfig = (v: AlertVariant) => {
    switch (v) {
      case 'destructive':
        return {
          iconName: (currentAlert.icon || 'trash') as IconName,
          badgeBg: '#FEE2E2',
          badgeBorder: '#FCA5A5',
          iconColor: '#DC2626',
          actionBtnBg: '#DC2626',
          actionBtnText: '#FFFFFF',
        };
      case 'success':
        return {
          iconName: (currentAlert.icon || 'check') as IconName,
          badgeBg: '#FDF2F2',
          badgeBorder: '#F5C2C4',
          iconColor: '#940106',
          actionBtnBg: '#940106',
          actionBtnText: '#FFFFFF',
        };
      case 'warning':
        return {
          iconName: (currentAlert.icon || 'alert') as IconName,
          badgeBg: '#FEF3C7',
          badgeBorder: '#FCD34D',
          iconColor: '#D97706',
          actionBtnBg: '#B45309',
          actionBtnText: '#FFFFFF',
        };
      case 'info':
      default:
        return {
          iconName: (currentAlert.icon || 'bell') as IconName,
          badgeBg: '#EEF4FA',
          badgeBorder: '#DCE5F0',
          iconColor: '#17365D',
          actionBtnBg: '#17365D',
          actionBtnText: '#FFFFFF',
        };
    }
  };

  const config = getVariantConfig(variant);
  const cardWidth = Math.min(width - 48, 340);

  const content = (
    <View
      style={useOverlay ? styles.overlayRoot : styles.modalRoot}
      pointerEvents={useOverlay ? 'box-none' : 'auto'}>
      <Animated.View
        style={[
          styles.backdrop,
          {
            opacity: backdropAnim,
          },
        ]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleBackdropPress} />
      </Animated.View>

      <Animated.View
        style={[
          styles.card,
          {
            width: cardWidth,
            opacity: cardOpacityAnim,
            transform: [{ scale: cardScaleAnim }],
          },
        ]}>
        {/* Top Badge Icon */}
        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: config.badgeBg,
              borderColor: config.badgeBorder,
            },
          ]}>
          <Icon
            name={config.iconName}
            size={26}
            color={config.iconColor}
            strokeWidth={2.2}
          />
        </View>

        {/* Title */}
        {title ? (
          <AppText variant="h2" style={styles.titleText}>
            {title}
          </AppText>
        ) : null}

        {/* Message */}
        {message ? (
          <AppText variant="caption" style={styles.messageText}>
            {message}
          </AppText>
        ) : null}

        {/* Action Buttons */}
        <View
          style={[
            styles.buttonsContainer,
            buttons.length === 2 ? styles.buttonsRow : styles.buttonsColumn,
          ]}>
          {buttons.map((btn, index) => {
            const isCancel = btn.style === 'cancel';
            const isDestructive = btn.style === 'destructive' || (variant === 'destructive' && !isCancel);

            const btnBgColor = isCancel
              ? '#F1F5F9'
              : isDestructive
                ? '#DC2626'
                : config.actionBtnBg;

            const btnTextColor = isCancel ? '#475569' : '#FFFFFF';
            const btnBorderColor = isCancel ? '#E2E8F0' : 'transparent';

            return (
              <Pressable
                key={`alert-btn-${index}`}
                testID={btn.text || `alert-btn-${index}`}
                accessibilityRole="button"
                accessibilityLabel={btn.text || 'Action'}
                style={({ pressed }) => [
                  styles.button,
                  buttons.length === 2 && styles.buttonFlex,
                  {
                    backgroundColor: btnBgColor,
                    borderColor: btnBorderColor,
                    borderWidth: isCancel ? 1.5 : 0,
                    opacity: pressed ? 0.82 : 1,
                  },
                ]}
                onPress={() => handleButtonPress(btn)}>
                <AppText
                  variant="label"
                  style={[
                    styles.buttonText,
                    {
                      color: btnTextColor,
                      fontWeight: isCancel ? '600' : '700',
                    },
                  ]}>
                  {btn.text || 'OK'}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
    </View>
  );

  if (useOverlay) {
    return content;
  }

  return (
    <Modal
      transparent
      visible={Boolean(currentAlert)}
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleBackdropPress}>
      {content}
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayRoot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999999,
    elevation: 999999,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#DCE5F0',
    shadowColor: '#1A1D20',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 20,
  },
  iconBadge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  titleText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1A1D20',
    textAlign: 'center',
    marginBottom: 6,
    letterSpacing: -0.2,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  buttonsContainer: {
    width: '100%',
  },
  buttonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  buttonsColumn: {
    flexDirection: 'column',
    gap: 8,
  },
  button: {
    height: 46,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  buttonFlex: {
    flex: 1,
  },
  buttonText: {
    fontSize: 15,
  },
});
