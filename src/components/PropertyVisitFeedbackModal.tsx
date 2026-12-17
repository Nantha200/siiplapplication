import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Icon } from './Icon';
import { colors, radius, shadow, spacing } from '../theme';
import {
  getPropertyVisitFeedback,
  submitPropertyVisitFeedback,
  type PropertyVisitFeedbackDetail,
} from '../api/propertyVisits';
import { toApiError } from '../api/errors';

interface PropertyVisitFeedbackModalProps {
  visible: boolean;
  onClose: () => void;
  bookingId?: number;
  token?: string;
  propertyTitle?: string;
  onSuccess?: () => void;
}

export function PropertyVisitFeedbackModal({
  visible,
  onClose,
  bookingId,
  token,
  propertyTitle,
  onSuccess,
}: PropertyVisitFeedbackModalProps) {
  const [rating, setRating] = useState<number>(0);
  const [comments, setComments] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDone, setIsDone] = useState<boolean>(false);
  const [visitDetails, setVisitDetails] = useState<PropertyVisitFeedbackDetail | null>(null);
  const [wantsToProceed, setWantsToProceed] = useState<boolean | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [feedbackLinkExpired, setFeedbackLinkExpired] = useState(false);
  const [loadRetryable, setLoadRetryable] = useState(false);
  const submitInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    setRating(0);
    setComments('');
    setWantsToProceed(null);
    setIsDone(false);
    setVisitDetails(null);
    setErrorMsg(null);
    setFeedbackLinkExpired(false);
    setLoadRetryable(false);
    if (!visible || !token) {
      setLoadingDetails(false);
      return () => {
        active = false;
      };
    }

    setLoadingDetails(true);
    getPropertyVisitFeedback(token)
      .then(details => {
        if (active) setVisitDetails(details);
      })
      .catch(error => {
        if (active) {
          const apiError = toApiError(error);
          const invalidLink = apiError.status === 404 || apiError.status === 410;
          setFeedbackLinkExpired(invalidLink);
          setLoadRetryable(apiError.retryable);
          setErrorMsg(invalidLink
            ? 'This feedback link is invalid or has expired. Please ask the property team for a new link.'
            : apiError.message);
        }
      })
      .finally(() => {
        if (active) setLoadingDetails(false);
      });

    return () => {
      active = false;
    };
  }, [retryCount, token, visible]);

  const handleSubmit = async () => {
    if (loadingDetails) return;
    if (token && (!visitDetails || errorMsg)) return;
    if (visitDetails?.alreadySubmitted || visitDetails?.isSubmitted) {
      setErrorMsg('Feedback has already been submitted for this visit.');
      return;
    }
    if (rating < 1 || rating > 5) {
      setErrorMsg('Please select a rating between 1 and 5 stars.');
      return;
    }
    if (wantsToProceed === null) {
      setErrorMsg('Please tell us whether you would like to proceed with this property.');
      return;
    }
    if (submitInFlight.current) return;
    submitInFlight.current = true;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await submitPropertyVisitFeedback({
        bookingId: bookingId,
        token: token,
        rating,
        comments: comments.trim() || undefined,
        wantsToProceed,
      });

      setIsDone(true);
      onSuccess?.();
    } catch (error) {
      setErrorMsg(error instanceof Error
        ? error.message
        : 'Failed to submit feedback. Please try again.');
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (!submitting) {
      setErrorMsg(null);
      onClose();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            Keyboard.dismiss();
            handleClose();
          }}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.keyboardAvoidingWrap}>
          <View style={styles.sheet}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.titleWrap}>
                <Text style={styles.title}>Property Visit Feedback</Text>
                {propertyTitle ? (
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {propertyTitle}
                  </Text>
                ) : null}
              </View>
              <Pressable onPress={handleClose} disabled={submitting} hitSlop={8} style={styles.closeBtn}>
                <Icon name="x" size={18} color={colors.muted} />
              </Pressable>
            </View>

            {isDone ? (
              <View style={styles.successBox}>
                <View style={styles.successIconCircle}>
                  <Icon name="check" size={28} color={colors.success} />
                </View>
                <Text style={styles.successTitle}>Thank You!</Text>
                <Text style={styles.successDesc}>
                  Your feedback helps us continuously improve property inspections.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close feedback confirmation"
                  style={styles.doneButton}
                  onPress={handleClose}>
                  <Text style={styles.doneButtonText}>Done</Text>
                </Pressable>
              </View>
            ) : (
              <ScrollView
                style={styles.bodyScroll}
                contentContainerStyle={styles.bodyScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                bounces={false}>
                {errorMsg ? (
                  <View style={styles.errorBanner}>
                    <Icon name="alert" size={16} color={colors.error} />
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}
                {token && loadRetryable && !feedbackLinkExpired ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Retry loading feedback details"
                    style={styles.retryButton}
                    onPress={() => setRetryCount(count => count + 1)}>
                    <Text style={styles.retryButtonText}>Retry loading link</Text>
                  </Pressable>
                ) : null}
                {loadingDetails ? (
                  <View style={styles.loadingBox}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.loadingText}>Loading visit details…</Text>
                  </View>
                ) : null}
                {visitDetails?.alreadySubmitted || visitDetails?.isSubmitted ? (
                  <View style={styles.errorBanner}>
                    <Icon name="check" size={16} color={colors.success} />
                    <Text style={styles.alreadySubmittedText}>Feedback has already been submitted for this visit.</Text>
                  </View>
                ) : null}

                {/* Star Rating Selector */}
                <Text style={styles.label}>Rate your walkthrough experience</Text>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map(star => {
                    const isFilled = star <= rating;
                    return (
                      <Pressable
                        key={star}
                        accessibilityRole="radio"
                        accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
                        accessibilityState={{ checked: rating === star }}
                        disabled={submitting}
                        style={[styles.starTouch, isFilled && styles.starTouchFilled]}
                        onPress={() => {
                          Keyboard.dismiss();
                          setRating(star);
                        }}>
                        <Icon
                          name="star"
                          size={34}
                          color={isFilled ? '#D97706' : '#CBD5E1'}
                          fill={isFilled ? '#F59E0B' : 'none'}
                          strokeWidth={1.5}
                        />
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.ratingHint}>
                  {rating === 5 && '🌟 Outstanding service!'}
                  {rating === 4 && '👍 Very good walkthrough.'}
                  {rating === 3 && '👌 Satisfactory inspection.'}
                  {rating === 2 && '👎 Needs improvement.'}
                  {rating === 1 && '⚠️ Poor experience.'}
                </Text>

                {/* Feedback text */}
                <Text style={styles.label}>Would you like to proceed with this property?</Text>
                <View style={styles.proceedRow}>
                  {[{ value: true, label: 'Yes' }, { value: false, label: 'No' }].map(option => (
                    <Pressable
                      key={option.label}
                      accessibilityRole="radio"
                      accessibilityLabel={`Proceed with property: ${option.label}`}
                      accessibilityState={{ checked: wantsToProceed === option.value }}
                      disabled={submitting}
                      style={[
                        styles.proceedOption,
                        wantsToProceed === option.value && styles.proceedOptionSelected,
                      ]}
                      onPress={() => {
                        Keyboard.dismiss();
                        setWantsToProceed(option.value);
                      }}>
                      <Text style={[
                        styles.proceedOptionText,
                        wantsToProceed === option.value && styles.proceedOptionTextSelected,
                      ]}>
                        {option.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.label}>Comments (Optional)</Text>
                <TextInput
                  style={styles.textInput}
                  multiline
                  numberOfLines={3}
                  placeholder="Mention cleanliness, coordinator punctuality, or build condition..."
                  placeholderTextColor={colors.muted}
                  accessibilityLabel="Optional feedback comments"
                  editable={!submitting}
                  value={comments}
                  onChangeText={setComments}
                  maxLength={400}
                />

                {/* Submit Button */}
                <Pressable
                  style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
                  accessibilityRole="button"
                  accessibilityLabel="Submit visit feedback"
                  disabled={submitting || loadingDetails || Boolean(token && (!visitDetails || errorMsg)) ||
                    Boolean(visitDetails?.alreadySubmitted || visitDetails?.isSubmitted)}
                  onPress={handleSubmit}>
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitBtnText}>Submit Feedback</Text>
                  )}
                </Pressable>
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  keyboardAvoidingWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    maxHeight: '88%',
  },
  sheet: {
    width: '100%',
    maxWidth: 400,
    maxHeight: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.xl,
    padding: spacing.lg,
    paddingBottom: spacing.sm,
    overflow: 'hidden',
    ...shadow.modal,
  },
  bodyScroll: {
    width: '100%',
  },
  bodyScrollContent: {
    paddingBottom: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    paddingBottom: spacing.sm,
  },
  titleWrap: {
    flex: 1,
    marginRight: spacing.sm,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 12,
    color: colors.muted,
    marginTop: 2,
  },
  closeBtn: {
    padding: spacing.xs,
  },
  body: {
    paddingTop: spacing.xs,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.body,
    marginBottom: spacing.xs,
  },
  starRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginVertical: spacing.sm,
  },
  starTouch: {
    padding: 6,
    borderRadius: 20,
  },
  starTouchFilled: {
    backgroundColor: '#FEF3C7',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
    elevation: 3,
  },
  ratingHint: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    marginBottom: spacing.md,
  },
  textInput: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    padding: spacing.sm,
    fontSize: 14,
    color: colors.ink,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: spacing.lg,
  },
  submitBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitBtnDisabled: {
    opacity: 0.6,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginBottom: spacing.md,
  },
  loadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  loadingText: {
    color: colors.muted,
    fontSize: 12,
  },
  alreadySubmittedText: {
    color: colors.success,
    fontSize: 12,
    flex: 1,
  },
  proceedRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  proceedOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  proceedOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  proceedOptionText: {
    color: colors.body,
    fontWeight: '700',
  },
  proceedOptionTextSelected: {
    color: colors.primary,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    flex: 1,
  },
  successBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  successIconCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: '#FDF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.ink,
    marginBottom: 4,
  },
  successDesc: {
    fontSize: 13,
    color: colors.body,
    textAlign: 'center',
    paddingHorizontal: spacing.md,
  },
  doneButton: {
    marginTop: spacing.lg,
    minHeight: 44,
    minWidth: 120,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  retryButton: {
    alignSelf: 'flex-start',
    paddingVertical: spacing.xs,
    marginBottom: spacing.sm,
  },
  retryButtonText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
});
