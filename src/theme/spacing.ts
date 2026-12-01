export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 26, pill: 9999 } as const;
/** Minimum touch target (Apple HIG 44pt / Material 48dp). */
export const MIN_TOUCH = 48;

export function responsivePadding(screenWidth: number): number {
  if (screenWidth < 360) return spacing.md;
  if (screenWidth >= 768) return spacing.xl;
  return spacing.lg;
}
export const shadow = {
  card: {
    shadowColor: '#1A1D20',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  modal: {
    shadowColor: '#1A1D20',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
} as const;

