// Central palette for the TikTok-style dark theme.
// Reuse these everywhere instead of hard-coding colors.
export const colors = {
  bg: '#000000', // pure black backgrounds
  surface: '#121212', // slightly raised dark surfaces (cards, inputs)
  surfaceAlt: '#1c1c1e', // alternate dark surface
  border: '#262626', // hairline borders on dark
  text: '#ffffff', // primary text
  textMuted: '#888888', // secondary / muted text
  accent: '#FE2C55', // TikTok red — primary actions
  accentDim: '#3a0d18', // muted accent background
  overlay: 'rgba(0,0,0,0.35)', // gradient overlay tint
  like: '#FE2C55',
  star: '#FFD400', // "Rate skills" star
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  pill: 999,
};

// Dark theme object for NavigationContainer.
export const navTheme = {
  dark: true,
  colors: {
    primary: colors.accent,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.border,
    notification: colors.accent,
  },
  // React Navigation v7 expects a `fonts` map in the theme.
  fonts: {
    regular: { fontFamily: 'System', fontWeight: '400' },
    medium: { fontFamily: 'System', fontWeight: '500' },
    bold: { fontFamily: 'System', fontWeight: '700' },
    heavy: { fontFamily: 'System', fontWeight: '900' },
  },
};

export default { colors, spacing, radius, navTheme };
