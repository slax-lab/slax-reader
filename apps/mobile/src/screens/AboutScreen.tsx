import React, { useLayoutEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ScreenSurface, SourceIcon, SourceText } from '../components';
import type { MobileScreenProps } from '../navigation/types';
import { useMobile } from '../runtime';
import { mobileColors, mobileTypography as T } from '../theme';
import { useMobileColors } from '../theme/appearance';

export function AboutScreen({navigation}: MobileScreenProps<'About'>) {
  const C = useMobileColors();
  const {t, config} = useMobile();
  const taps = useRef(0);
  useLayoutEffect(() => navigation.setOptions({title: ''}), [navigation]);
  return <ScreenSurface sourceAppBar><ScrollView contentContainerStyle={styles.content}>
    <View style={styles.logo}>
      {C !== mobileColors && <View style={[styles.logoBackdrop, {backgroundColor: C.brandBackdrop, borderColor: C.border}]} />}
      <SourceIcon name="ic_app_logo" size={64} />
    </View>
    <SourceText style={[T.loginTitle, {marginTop: 20}]}>Slax Reader</SourceText>
    <Pressable testID="about-version" accessibilityRole="button" onPress={() => { if (++taps.current >= 5) { taps.current = 0; navigation.navigate('Debug'); } }} style={{marginTop: 12}}>
      <SourceText style={[T.loginSubtitle, {color: C.mutedText}]}>{t('about_version')} {config.version} ({config.buildNumber})</SourceText>
    </Pressable>
  </ScrollView></ScreenSurface>;
}
const styles = StyleSheet.create({
  content: {alignItems: 'center', paddingHorizontal: 24, paddingBottom: 32},
  logo: {marginTop: 44},
  logoBackdrop: {position: 'absolute', top: -10, right: -10, bottom: -10, left: -10, borderRadius: 20, borderWidth: 1},
});
