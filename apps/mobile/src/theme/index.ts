import type {MobileAppearancePreference} from '../data/preferences';

/** Mobile palette, including the owner-approved presentation refinements. */
export const mobileColors = {
  background: '#F5F5F3',
  readerBackground: '#FCFCFC',
  surface: '#FFFFFF',
  brandBackdrop: '#FFFFFF',
  text: '#0F1419',
  bodyText: '#333333',
  mutedText: '#999999',
  secondaryText: '#333333CC',
  accent: '#16B998',
  danger: '#F45454',
  validationError: '#E53935',
  warning: '#F3B336',
  link: '#5490C2',
  border: '#0F141914',
  divider: '#33333314',
  buttonBorder: '#6A6E8333',
  pressedOverlay: '#00000014',
  selectedOverlay: '#0F14190F',
  searchSelection: '#16B998',
  searchActionText: '#16B998',
  searchSecondaryText: '#999999',
  scrim: '#00000080',
  disabledBackground: '#E0E0E0',
  switchOff: '#0F141914',
  skeleton: '#F0F0F0',
  skeletonBody: '#F5F5F5',
  syncBackground: '#E8EBED',
  syncTrack: '#0F141914',
  syncActivity: '#1DA1F2',
  syncOffline: '#9E9E9E',
  tagBorder: '#E4D6BA',
  selectionMenu: '#333333',
  selectionMenuPressed: '#424242',
  selectionText: '#F5F5F3',
  markStroke: '#CCB69AFF',
  markHighlight: '#FCF4E8',
  textSelection: '#FEEAC273',
  rssAccent: '#B45837',
  rssSelectedBorder: '#16B998',
  rssIconMuted: '#777777',
  subscriptionGradientStart: '#272220',
  subscriptionGradientEnd: '#4B4441',
  subscriptionText: '#FFDCC1',
} as const;

// Intentionally omit fontFamily: the source ships no UI font files.
export const mobileTypography = {
  loginTitle: { fontSize: 27, lineHeight: 40.5, fontWeight: '600' },
  loginSubtitle: { fontSize: 14, lineHeight: 21, fontWeight: '400' },
  detailTitle: { fontSize: 20, lineHeight: 30, fontWeight: '600' },
  dialogTitle: { fontSize: 18, lineHeight: 25, fontWeight: '600' },
  rowTitle: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  menu: { fontSize: 16, lineHeight: 22.5, fontWeight: '400' },
  button: { fontSize: 16, lineHeight: 22.5, fontWeight: '500' },
  metadata: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  helper: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  continueReading: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  selectionAction: { fontSize: 15, lineHeight: 21, fontWeight: '400' },
  toolbarLabel: { fontSize: 12, lineHeight: 16.5, fontWeight: '400' },
  syncStatus: { fontSize: 11, lineHeight: 15, fontWeight: '400' },
  rssSourceLabel: { fontSize: 10, lineHeight: 14, fontWeight: '400' },
} as const;

/** Logical dp/point values, not asset pixel dimensions. Safe-area insets are runtime values. */
export const mobileLayout = {
  readerInset: 20,
  sourceReaderNavigationHeight: 44,
  readerHeaderBottomPadding: 24,
  readerTitleMaxLines: 3,
  readerDocumentBottomPadding: 150,
  readerFloatingBottomSpacing: 24,
  readerFloatingButtonSize: 50,
  readerFloatingIconSize: 20,
  loginInset: 40,
  loginTopSpacingMaximum: 128,
  loginReferenceWidth: 375,
  loginArtworkAspectRatio: 375 / 314,
  loginButtonHeight: 50,
  loginButtonMaximumWidth: 295,
  loginButtonRadius: 25,
  loginBottomSpacing: 30,
  drawerMaximumWidth: 320,
  drawerInset: 8,
  avatarSize: 40,
  libraryRowStartInset: 24,
  libraryRowEndInset: 18,
  librarySwipeActionHeight: 53,
  menuRowHeight: 46.5,
  menuWidth: 200,
  settingsInset: 12,
  settingsCardRadius: 12,
  cacheChoiceWidth: 50,
  cacheChoiceHeight: 44,
  cacheChoiceRadius: 8,
  cacheChoiceGap: 12,
  toolbarActionSize: 56,
  overviewRadius: 8,
  overviewInset: 12,
  transcriptTopSpacing: 36,
  transcriptRadius: 20,
  iosSharePanelHeight: 180,
  iosSharePanelRadius: 16,
} as const;

export const mobileMotion = {
  sourceRouteDurationAndroid: 100,
  sourceRouteDurationIos: 200,
  toolbarVisibilityDuration: 300,
  transcriptDuration: 300,
  iosSharePresentationDuration: 300,
} as const;

export const mobileTheme = {
  profile: 'mobile-source',
  appearance: 'system',
  colors: mobileColors,
  typography: mobileTypography,
  layout: mobileLayout,
  motion: mobileMotion,
} as const;

export type MobileColor = keyof typeof mobileColors;
export type MobilePalette = Readonly<Record<MobileColor, string>>;

export const mobileNightColors: MobilePalette = {
  ...mobileColors,
  background: '#171917',
  readerBackground: '#171917',
  surface: '#202420',
  brandBackdrop: '#252C27',
  text: '#EEEDE6',
  bodyText: '#D6D5CD',
  mutedText: '#A5AAA2',
  secondaryText: '#B0B5AD',
  danger: '#FF8E88',
  validationError: '#FF8E88',
  warning: '#E9BE79',
  link: '#8DABC1',
  rssAccent: '#E49A82',
  rssIconMuted: '#AAAFA7',
  border: '#303530',
  divider: '#303530',
  buttonBorder: '#647267',
  pressedOverlay: '#EEEDE624',
  selectedOverlay: '#16B99824',
  scrim: '#000000A6',
  disabledBackground: '#303530',
  switchOff: '#535D54',
  skeleton: '#242A25',
  skeletonBody: '#282E29',
  syncBackground: '#252C27',
  syncTrack: '#3C473E',
  syncActivity: '#79B8E6',
  syncOffline: '#A5AAA2',
  tagBorder: '#876C4D',
  selectionMenu: '#303730',
  selectionMenuPressed: '#424C43',
  selectionText: '#EEEDE6',
  markHighlight: '#392E22',
};

export function resolveMobileNightMode(preference: MobileAppearancePreference, scheme: 'light' | 'dark' | null | undefined): boolean {
  return preference === 'dark' || (preference === 'system' && scheme === 'dark');
}

export function mobilePalette(night: boolean): MobilePalette {
  return night ? mobileNightColors : mobileColors;
}
export type MobileTextStyle = keyof typeof mobileTypography;
