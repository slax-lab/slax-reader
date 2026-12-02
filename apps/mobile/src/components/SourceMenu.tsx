import React from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import {SafeAreaProvider, useSafeAreaFrame, useSafeAreaInsets} from 'react-native-safe-area-context';
import type { MobileAssetName } from '../../assets';
import { mobileColors, mobileLayout as L, mobileTypography as T } from '../theme';
import {useMobileColors} from '../theme/appearance';
import { SourceIcon, SourceText } from './SourceUI';
import {useReducedMotion} from '../motion/useReducedMotion';

export interface SourceMenuItem {label: string; icon?: MobileAssetName; nightTint?: boolean; selected?: boolean; color?: string; disabled?: boolean; onPress(): void}
export function SourceMenu({visible, onDismiss, items, anchor, width = L.menuWidth, labelStyle, animatedFromTop = false}: {visible: boolean; onDismiss(): void; items: SourceMenuItem[]; anchor: {x: number; y: number}; width?: number; labelStyle?: StyleProp<TextStyle>; animatedFromTop?: boolean}) {
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = React.useState(visible), [shown, setShown] = React.useState(false), motion = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (visible && !mounted) {setMounted(true); return;}
    if (!mounted || visible && !shown) return;
    let active = true;
    const animation = Animated.timing(motion, {toValue: visible ? 1 : 0, duration: reducedMotion ? 0 : visible ? 200 : 150, useNativeDriver: true});
    animation.start(({finished}) => {if (active && finished && !visible) {setShown(false); setMounted(false);}});
    return () => {active = false; animation.stop();};
  }, [visible, mounted, shown, motion, reducedMotion]);
  if (!mounted && !visible) return null;
  return <Modal transparent presentationStyle="overFullScreen" visible={mounted || visible} animationType="none" statusBarTranslucent onShow={() => setShown(true)} onRequestClose={onDismiss}>
    <SafeAreaProvider><MenuSurface onDismiss={onDismiss} items={items} anchor={anchor} width={width} motion={motion} labelStyle={labelStyle} animatedFromTop={animatedFromTop} reducedMotion={reducedMotion}/></SafeAreaProvider>
  </Modal>;
}
function MenuSurface({onDismiss, items, anchor, width, motion, labelStyle, animatedFromTop, reducedMotion}: {onDismiss(): void; items: SourceMenuItem[]; anchor: {x: number; y: number}; width: number; motion: Animated.Value; labelStyle?: StyleProp<TextStyle>; animatedFromTop: boolean; reducedMotion: boolean}) {
  const frame = useSafeAreaFrame(), insets = useSafeAreaInsets();
  const C = useMobileColors();
  const [measuredHeight, setMeasuredHeight] = React.useState(0);
  const availableHeight = Math.max(0, frame.height - insets.top - insets.bottom - 24);
  const menuWidth = Math.min(width, Math.max(0, frame.width - insets.left - insets.right - 16));
  const verticalPadding = animatedFromTop ? 8 : 18;
  const height = Math.min(measuredHeight || items.length * L.menuRowHeight + verticalPadding * 2, availableHeight);
  return <>
    <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onDismiss} />
    <Animated.View accessibilityViewIsModal onLayout={event => setMeasuredHeight(event.nativeEvent.layout.height)} style={[styles.menu, {backgroundColor: C.background, borderColor: C.surface, paddingVertical: verticalPadding, width: menuWidth, maxHeight: availableHeight, opacity: motion, transformOrigin: animatedFromTop ? 'top center' : 'center', transform: reducedMotion ? [] : [{scale: motion.interpolate({inputRange: [0, 1], outputRange: [animatedFromTop ? 0.96 : 0.92, 1]})}, ...(animatedFromTop ? [{translateY: motion.interpolate({inputRange: [0, 1], outputRange: [-6, 0]})}] : [])], left: Math.max(insets.left + 8, Math.min(anchor.x, frame.width - insets.right - menuWidth - 8)), top: Math.max(insets.top + 8, Math.min(anchor.y, frame.height - insets.bottom - height - 16))}]}>
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" style={{flexGrow: 0}}>
      {items.map((item, index) => <Pressable key={index} accessibilityRole="menuitem" accessibilityState={{disabled: Boolean(item.disabled), selected: Boolean(item.selected)}} disabled={item.disabled} onPress={() => {onDismiss(); item.onPress();}} style={({pressed}) => [styles.item, {backgroundColor: pressed ? C.pressedOverlay : 'transparent', opacity: item.disabled ? 0.4 : 1}]}>
        {item.icon ? <SourceIcon name={item.icon} size={20} style={C !== mobileColors && item.nightTint ? {tintColor: C.text} : undefined} /> : null}
        <SourceText style={[T.menu, labelStyle, {flex: 1, color: item.color ?? C.text}]}>{item.label}</SourceText>
        {item.selected ? <SourceIcon name="ic_xs_tick_gray_outline_icon" size={12} style={C === mobileColors ? undefined : {tintColor: C.text}} /> : null}
      </Pressable>)}
      </ScrollView>
    </Animated.View>
  </>;
}
const styles = StyleSheet.create({menu: {position: 'absolute', borderRadius: 20, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 18, shadowColor: '#000000', shadowOpacity: 0.08, shadowOffset: {width: 0, height: 5}, shadowRadius: 10, elevation: 8}, item: {minHeight: L.menuRowHeight, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12}});
