import { Alert, Linking, Platform } from 'react-native';

/** Opens tel:, mailto: and https: links; shows a message instead of failing silently. */
export async function openUrl(url: string): Promise<void> {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('Unable to open link', 'Your device could not open this link.');
  }
}

export const telUrl = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const whatsappUrl = (phone: string, text = ''): string =>
  `https://wa.me/${phone.replace(/[^\d]/g, '')}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const mapsUrl = (query: string): string => {
  const normalized = query.replace(/\+/g, ' ').trim();
  const encoded = encodeURIComponent(normalized);
  if (Platform.OS === 'ios') {
    return `https://maps.apple.com/?daddr=${encoded}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encoded}`;
};
export const isHttpsUrl = (u: string): boolean => /^https:\/\//i.test(u);
