import { Platform } from 'react-native';

export const colors = {
  // Core Pro Dark Mode surfaces
  bg: '#0B0F17',
  bgDeep: '#070A10',
  bgElevated: '#111827',
  card: '#161E2E',
  cardHover: '#1B263B',
  cardSubtle: '#121927',
  sheet: '#131B2A',
  sheetHeader: '#182235',
  codeBg: '#0D131F',

  // Borders
  border: 'rgba(148, 163, 184, 0.14)',
  borderStrong: 'rgba(148, 163, 184, 0.24)',
  borderEmerald: 'rgba(16, 185, 129, 0.42)',
  borderCyan: 'rgba(45, 212, 191, 0.45)',
  borderBlue: 'rgba(59, 130, 246, 0.45)',
  borderDanger: 'rgba(239, 68, 68, 0.45)',

  // Accents
  emerald: '#10B981',
  emeraldDim: 'rgba(16, 185, 129, 0.16)',
  emeraldGlow: '#34D399',
  cyan: '#2DD4BF',
  cyanBright: '#38BDF8',
  cyanPill: '#2EE8C8',
  cyanDim: 'rgba(45, 212, 191, 0.16)',
  blue: '#3B82F6',
  blueDim: 'rgba(59, 130, 246, 0.18)',
  purple: '#8B5CF6',
  purpleDim: 'rgba(139, 92, 246, 0.16)',
  amber: '#F59E0B',
  amberDim: 'rgba(245, 158, 11, 0.16)',
  coral: '#FB7185',
  coralDim: 'rgba(251, 113, 133, 0.16)',
  danger: '#EF4444',
  dangerDark: '#8F2D35',
  dangerDim: 'rgba(239, 68, 68, 0.16)',

  // Diff highlights
  diffAddBg: 'rgba(16, 185, 129, 0.18)',
  diffAddText: '#6EE7B7',
  diffDelBg: 'rgba(239, 68, 68, 0.18)',
  diffDelText: '#FCA5A5',
  diffFoldBg: 'rgba(59, 130, 246, 0.08)',

  // Typography
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  textInverse: '#071019',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const monoFont = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});
