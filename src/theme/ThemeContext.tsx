import React, { createContext, useContext, useState } from 'react';
import { applyThemeTokens } from './colors';

export interface ThemeColors {
  id: string;
  name: string;
  primary: string;
  primaryDark: string;
  primaryLight: string;
  primaryDeep: string;
  cream: string;
  creamDark: string;
  pageBg: string;
  border: string;
  badgeBg: string;
  badgeBorder: string;
}

export const THEME_PRESETS: ThemeColors[] = [
  {
    id: 'infonest-navy',
    name: 'InfoNest Navy & Teal (Brand)',
    primary: '#17365D',
    primaryDark: '#0F2440',
    primaryLight: '#EEF4FA',
    primaryDeep: '#0A192F',
    cream: '#F4F7FB',
    creamDark: '#DCE5F0',
    pageBg: '#F8FAFC',
    border: '#E2E8F0',
    badgeBg: '#FDF2F2',
    badgeBorder: '#F5C2C4',
  },
  {
    id: 'emerald-luxury',
    name: 'Teal & Emerald (Fresh)',
    primary: '#940106',
    primaryDark: '#940106',
    primaryLight: '#FDF2F2',
    primaryDeep: '#940106',
    cream: '#FDF2F2',
    creamDark: '#FDF2F2',
    pageBg: '#F8FAFC',
    border: '#FDF2F2',
    badgeBg: '#FDF2F2',
    badgeBorder: '#F5C2C4',
  },
  {
    id: 'maroon-red',
    name: 'Maroon Red (Classic)',
    primary: '#730000',
    primaryDark: '#560000',
    primaryLight: '#FDF2F2',
    primaryDeep: '#3F0000',
    cream: '#FAF4F4',
    creamDark: '#F3DCDC',
    pageBg: '#FFFDFB',
    border: '#F0DADA',
    badgeBg: '#FDF2F2',
    badgeBorder: '#F3DCDC',
  },
  {
    id: 'royal-navy',
    name: 'Royal Sapphire (Corporate)',
    primary: '#2563EB',
    primaryDark: '#1D4ED8',
    primaryLight: '#EFF6FF',
    primaryDeep: '#1E40AF',
    cream: '#F0F5FF',
    creamDark: '#DBEAFE',
    pageBg: '#F8FAFC',
    border: '#E2E8F0',
    badgeBg: '#EFF6FF',
    badgeBorder: '#BFDBFE',
  },
  {
    id: 'golden-amber',
    name: 'Golden Amber (Premium)',
    primary: '#D97706',
    primaryDark: '#B45309',
    primaryLight: '#FFFBEB',
    primaryDeep: '#92400E',
    cream: '#FEF9EE',
    creamDark: '#FDE68A',
    pageBg: '#FFFDF7',
    border: '#F3E8D2',
    badgeBg: '#FEF3C7',
    badgeBorder: '#FDE68A',
  },
  {
    id: 'minimal-slate',
    name: 'Architect Slate (Minimal)',
    primary: '#0F172A',
    primaryDark: '#020617',
    primaryLight: '#F1F5F9',
    primaryDeep: '#000000',
    cream: '#F8FAFC',
    creamDark: '#E2E8F0',
    pageBg: '#FFFFFF',
    border: '#E2E8F0',
    badgeBg: '#F1F5F9',
    badgeBorder: '#CBD5E1',
  },
  {
    id: 'purple-royale',
    name: 'Royale Violet (Modern)',
    primary: '#7C3AED',
    primaryDark: '#6D28D9',
    primaryLight: '#F5F3FF',
    primaryDeep: '#5B21B6',
    cream: '#FAF5FF',
    creamDark: '#EDE9FE',
    pageBg: '#FCFAFF',
    border: '#E9D5FF',
    badgeBg: '#F3E8FF',
    badgeBorder: '#DDD6FE',
  },
];

type ThemeContextType = {
  activeTheme: ThemeColors;
  setTheme: (themeId: string) => void;
  themes: ThemeColors[];
};

const ThemeContext = createContext<ThemeContextType>({
  activeTheme: THEME_PRESETS[0],
  setTheme: () => {},
  themes: THEME_PRESETS,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [activeTheme, setActiveTheme] = useState<ThemeColors>(THEME_PRESETS[0]);
  const [, setTick] = useState(0);

  const setTheme = (themeId: string) => {
    const selected = THEME_PRESETS.find(t => t.id === themeId);
    if (selected) {
      applyThemeTokens(selected);
      setActiveTheme(selected);
      setTick(prev => prev + 1);
    }
  };

  return (
    <ThemeContext.Provider value={{ activeTheme, setTheme, themes: THEME_PRESETS }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useThemeContext() {
  return useContext(ThemeContext);
}
