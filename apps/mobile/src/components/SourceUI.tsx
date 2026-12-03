import {useAvatarResource} from './AvatarResources';
import React from 'react';
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Modal, PixelRatio, Platform, Pressable, StyleSheet, Switch, Text, View, useWindowDimensions, type ImageStyle, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import {SheetBody} from './SheetBody';
import {SafeAreaProvider, SafeAreaView, useSafeAreaInsets} from 'react-native-safe-area-context';
import { mobileAssets, type MobileAssetName } from '../../assets';
import { mobileTypography as T } from '../theme';
import {useMobileColors} from '../theme/appearance';
import { sourceTextDimensions } from './source-font-scaling';
import { AppImage } from './AppImage';
import { SourceSheetModal } from './SourceSheetModal';

export function SourceText({style, ...props}: TextProps) {
  const {fontScale} = useWindowDimensions();
  const {text: color} = useMobileColors();
  const dimensions = Platform.OS === 'android'
    ? sourceTextDimensions(StyleSheet.flatten([styles.text, style]) ?? {}, fontScale, props.allowFontScaling !== false, props.maxFontSizeMultiplier)
    : undefined;
  return <Text textBreakStrategy={Platform.OS === 'android' ? 'simple' : undefined}
    android_hyphenationFrequency={Platform.OS === 'android' ? 'none' : undefined}
    {...props} allowFontScaling={Platform.OS === 'android' ? false : props.allowFontScaling}
    style={[styles.text, {color}, style, dimensions]} />;
}
export function SourceIcon({name, size = 24, label, style, testID}: {name: MobileAssetName; size?: number; label?: string; testID?: string; style?: StyleProp<ImageStyle>}) {
  const roundedSize = Platform.OS === 'android' ? PixelRatio.roundToNearestPixel(size) : size;
  // iOS chooses the image rendering mode when the bitmap loads, independently of later tint updates.
  const template = Platform.OS === 'ios' && style && StyleSheet.flatten(style)?.tintColor != null;
  return <Image key={template ? 'template' : 'original'} testID={testID} source={mobileAssets[name]} resizeMode="contain" accessibilityLabel={label} accessible={Boolean(label)} style={[{width: roundedSize, height: roundedSize, flexShrink: 0}, style]} />;
}
export function SourceAvatar({uri, size = 40, label, resourceKey}: {uri?: string; size?: number; label?: string; resourceKey?: string}) {
  const local = useAvatarResource(resourceKey ?? uri ?? '', uri);
  return <SourceAvatarImage key={local ?? ''} uri={local} size={size} label={label} />;
}
function SourceAvatarImage({uri, size, label}: {uri?: string; size: number; label?: string}) {
  const [failed, setFailed] = React.useState(false);
  const roundedSize = Platform.OS === 'android' ? PixelRatio.roundToNearestPixel(size) : size;
  return <AppImage source={uri && !failed ? uri : mobileAssets.global_default_avatar as number} fallback="global_default_avatar" maxPixels={Math.ceil(size * PixelRatio.get()) ** 2} onError={() => setFailed(true)} label={label} fit="cover" style={{width: roundedSize, height: roundedSize, borderRadius: roundedSize / 2}} />;
}
export function SourceButton({label, onPress, disabled, busy, destructive, testID, style, textStyle, tone = 'accent'}: {
  label: string; onPress(): void; disabled?: boolean; busy?: boolean; destructive?: boolean; testID?: string;
  style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle>; tone?: 'accent' | 'surface' | 'rss';
}) {
  const C = useMobileColors();
  const color = tone === 'surface' ? C.surface : tone === 'rss' ? C.rssAccent : C.accent;
  const radius = StyleSheet.flatten(style)?.borderRadius ?? styles.button.borderRadius;
  return <Pressable accessibilityRole="button" accessibilityState={{disabled: Boolean(disabled), busy: Boolean(busy)}} testID={testID} disabled={disabled || busy} onPress={onPress}
    style={({pressed}) => [styles.button, {backgroundColor: disabled ? C.disabledBackground : pressed && tone !== 'accent' ? C.pressedOverlay : color}, style]}>
    {({pressed}) => <>
      {pressed && tone === 'accent' && !disabled && !busy ? <View testID={testID ? `${testID}-pressed-overlay` : undefined} pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, {backgroundColor: C.pressedOverlay, borderRadius: radius}]} /> : null}
      {busy ? <ActivityIndicator size="small" color={destructive ? C.danger : tone === 'surface' ? C.text : C.surface} /> :
        <SourceText style={[T.button, {color: disabled ? C.mutedText : destructive ? C.danger : tone === 'surface' ? C.text : C.surface}, textStyle]}>{label}</SourceText>}
    </>}
  </Pressable>;
}
export function TextAction({label, onPress, disabled, color, testID, style}: {label: string; onPress(): void; disabled?: boolean; color?: string; testID?: string; style?: StyleProp<TextStyle>}) {
  const C = useMobileColors();
  return <Pressable accessibilityRole="button" accessibilityState={{disabled: Boolean(disabled)}} testID={testID} disabled={disabled} onPress={onPress} hitSlop={4} style={({pressed}) => [styles.textAction, {opacity: pressed ? 0.5 : 1}]}>
    <SourceText style={[T.metadata, {color: disabled ? C.mutedText : color ?? C.accent}, style]}>{label}</SourceText>
  </Pressable>;
}
export function Divider({inset = 0}: {inset?: number}) {
  const {divider} = useMobileColors();
  return <View style={{height: PixelRatio.roundToNearestPixel(0.5), backgroundColor: divider, marginHorizontal: inset}} />;
}
export function SourceProgress({value, height = 5, color, testID}: {value?: number; height?: number; color?: string; testID?: string}) {
  const C = useMobileColors();
  const [width, setWidth] = React.useState(0), offset = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (value !== undefined) return;
    const loop = Animated.loop(Animated.timing(offset, {toValue: 1, duration: 1500, useNativeDriver: true})); loop.start();
    return () => {loop.stop(); offset.setValue(0);};
  }, [offset, value]);
  return <View testID={testID} accessibilityRole="progressbar" accessibilityValue={value === undefined ? undefined : {min: 0, max: 100, now: Math.round(value * 100)}} onLayout={event => setWidth(event.nativeEvent.layout.width)} style={{height, backgroundColor: C.syncTrack, overflow: 'hidden', borderRadius: height / 2}}>
    {value === undefined ? <Animated.View style={{height, width: width / 3, backgroundColor: color ?? C.accent, transform: [{translateX: offset.interpolate({inputRange: [0, 1], outputRange: [-width / 3, width]})}]}} /> : <View style={{height, width: `${Math.max(0, Math.min(1, value)) * 100}%`, backgroundColor: color ?? C.accent}} />}
  </View>;
}
export function SourceSwitch({value, onChange, disabled, label}: {value: boolean; onChange(value: boolean): void; disabled?: boolean; label: string}) {
  const C = useMobileColors();
  return <Switch hitSlop={8} accessibilityLabel={label} accessibilityState={{checked: value, disabled: Boolean(disabled)}} value={value} onValueChange={onChange} disabled={disabled}
    trackColor={{false: C.switchOff, true: C.accent}} ios_backgroundColor={C.switchOff} />;
}
export function ScreenSurface({children, style, testID, bottomInset = true, sourceAppBar = false}: {children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string; bottomInset?: boolean; sourceAppBar?: boolean}) {
  const insets = useSafeAreaInsets();
  const C = useMobileColors();
  // These source M3 pages place their body below a 64dp app bar. The native
  // Android stack retains its 56dp toolbar/back button and supplies the inset.
  return <View testID={testID} style={[styles.screen, {backgroundColor: C.background}, sourceAppBar && Platform.OS === 'android' && {paddingTop: 8}, bottomInset && {paddingBottom: insets.bottom}, style]}>{children}</View>;
}
/** Source Compose overlay; route back remains owned by the native navigator. */
export function SourceDialog({visible, onDismiss, onDidDismiss, title, children, actions, testID, compact = false, dismissible = true}: {
  visible: boolean; onDismiss(): void; onDidDismiss?(): void; title?: string; children?: React.ReactNode; actions?: React.ReactNode; testID?: string; compact?: boolean; dismissible?: boolean;
}) {
  const C = useMobileColors();
  // Padding lifts the centered dialog above the keyboard without resizing its content. The Android
  // -32 offset accounts for the translucent system-bar geometry in this modal.
  return <Modal visible={visible} transparent presentationStyle="overFullScreen" animationType="fade" statusBarTranslucent onDismiss={onDidDismiss} onRequestClose={() => { if (dismissible) onDismiss(); }}>
    <SafeAreaProvider>
    <Pressable accessibilityLabel="" accessible={false} onPress={() => { if (dismissible) onDismiss(); }} style={[StyleSheet.absoluteFill, {backgroundColor: C.scrim}]} />
    <SafeAreaView style={{flex: 1}} pointerEvents="box-none">
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={Platform.OS === 'android' ? -32 : 0} style={styles.modal} pointerEvents="box-none">
      <View accessibilityViewIsModal testID={testID} style={[styles.dialog, {backgroundColor: C.surface}, compact && styles.compactDialog]}>
        {title ? <SourceText accessibilityRole="header" style={[T.dialogTitle, styles.dialogTitle]}>{title}</SourceText> : null}
        {children}
        {actions ? <View style={styles.dialogActions}>{actions}</View> : null}
      </View>
    </KeyboardAvoidingView>
    </SafeAreaView>
    </SafeAreaProvider>
  </Modal>;
}
export function SourceSheet({visible, onDismiss, busy, children, style, contentContainerStyle, bottomPadding = 24, handleColor}: {visible: boolean; onDismiss(): void; busy?: boolean; children: React.ReactNode; style?: StyleProp<ViewStyle>; contentContainerStyle?: StyleProp<ViewStyle>; bottomPadding?: number; handleColor?: string}) {
  return <SourceSheetModal visible={visible} onDismiss={onDismiss} dismissible={!busy} maxHeight="92%">
    <SheetBody visible={visible} onDismiss={onDismiss} busy={busy} style={style} contentContainerStyle={contentContainerStyle} bottomPadding={bottomPadding} handleColor={handleColor}>{children}</SheetBody>
  </SourceSheetModal>;
}
const styles = StyleSheet.create({
  text: {...T.body, includeFontPadding: false}, screen: {flex: 1},
  button: {minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 10},
  textAction: {minHeight: 40, paddingHorizontal: 8, justifyContent: 'center', alignItems: 'center'},
  modal: {flex: 1, justifyContent: 'center', padding: 24},
  dialog: {borderRadius: 28, padding: 24, maxHeight: '90%'},
  compactDialog: {borderRadius: 12, paddingHorizontal: 20, paddingVertical: 24, marginHorizontal: -12},
  dialogTitle: {marginBottom: 16}, dialogActions: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8, marginTop: 20},
  sheetModal: {flex: 1, justifyContent: 'flex-end'}, sheet: {maxHeight: '92%', paddingHorizontal: 24, borderTopLeftRadius: 24, borderTopRightRadius: 24},
  sheetHandle: {alignSelf: 'center', backgroundColor: '#79747E', height: 4, width: 32, borderRadius: 2, marginVertical: 22},
});
