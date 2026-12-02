import React from 'react';
import {Pressable, StyleSheet, View} from 'react-native';
import {SourceText} from '../components';
import type {MobileContextValue} from '../runtime';
import {useMobileColors} from '../theme/appearance';

export function LibraryDataStatus({upgrade, t, retryStart}: Pick<MobileContextValue, 'upgrade' | 't' | 'retryStart'>) {
  const C = useMobileColors();
  if (upgrade.status !== 'error') {
    return <View testID="library-local-data-loading" accessibilityState={{busy: true}} />;
  }
  return <View testID="library-local-data-recovery" style={styles.recovery}>
    <SourceText style={[styles.title, {color: C.text}]}>{t('data_open_failed_title')}</SourceText>
    <SourceText style={[styles.message, {color: C.secondaryText}]}>{upgrade.error.message}</SourceText>
    <Pressable style={[styles.retry, {backgroundColor: C.accent}]} onPress={() => {void retryStart().catch(() => undefined);}} accessibilityRole="button"><SourceText style={{color: C.surface}}>{t('rss_retry')}</SourceText></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  recovery: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  title: {fontSize: 18, textAlign: 'center'},
  message: {fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 16},
  retry: {marginTop: 20, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24},
});
