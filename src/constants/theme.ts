import { useColorScheme } from 'react-native';
import { useBreedStore } from '../store/useBreedStore';

export interface AppTheme {
  isDark: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceElevated: string;
    surfaceMuted: string;
    border: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    primary: string;
    primarySoft: string;
    primaryText: string;
    accent: string;
    success: string;
    successSoft: string;
    warning: string;
    warningSoft: string;
    danger: string;
    dangerSoft: string;
    badgeBg: string;
    badgeText: string;
    chipBg: string;
    chipSelectedBg: string;
    chipSelectedText: string;
    skeleton: string;
  };
}

export const LIGHT_THEME: AppTheme = {
  isDark: false,
  colors: {
    background: '#F6F5F1',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    surfaceMuted: '#EDEAE2',
    border: '#E2DDD3',
    textPrimary: '#1A1C1E',
    textSecondary: '#4A4E54',
    textMuted: '#72777E',
    primary: '#B85021',
    primarySoft: '#FBEAE2',
    primaryText: '#FFFFFF',
    accent: '#2D6A4F',
    success: '#1E7E4E',
    successSoft: '#E3F5EC',
    warning: '#9A5B00',
    warningSoft: '#FFF3DB',
    danger: '#B42318',
    dangerSoft: '#FEECEB',
    badgeBg: '#EFECE4',
    badgeText: '#3A3E42',
    chipBg: '#EFECE4',
    chipSelectedBg: '#B85021',
    chipSelectedText: '#FFFFFF',
    skeleton: '#E6E2D8',
  },
};

export const DARK_THEME: AppTheme = {
  isDark: true,
  colors: {
    background: '#111315',
    surface: '#1A1D21',
    surfaceElevated: '#23272D',
    surfaceMuted: '#262A30',
    border: '#2E333B',
    textPrimary: '#F3F4F6',
    textSecondary: '#C2C7CF',
    textMuted: '#8D95A0',
    primary: '#E07A4B',
    primarySoft: '#3A2318',
    primaryText: '#111315',
    accent: '#52B788',
    success: '#4CC38A',
    successSoft: '#163024',
    warning: '#F5B041',
    warningSoft: '#352611',
    danger: '#F97066',
    dangerSoft: '#3A1816',
    badgeBg: '#272B31',
    badgeText: '#D5DAE0',
    chipBg: '#262A30',
    chipSelectedBg: '#E07A4B',
    chipSelectedText: '#111315',
    skeleton: '#2A2F37',
  },
};

export const useAppTheme = (): AppTheme => {
  const systemScheme = useColorScheme();
  const preference = useBreedStore((s) => s.themePreference);
  const isDark =
    preference === 'dark' ? true : preference === 'light' ? false : systemScheme === 'dark';
  return isDark ? DARK_THEME : LIGHT_THEME;
};
