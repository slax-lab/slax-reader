import React from 'react'
import {Pressable, ScrollView, StyleSheet, View} from 'react-native'
import {SourceText} from '../../components'
import {mobileColors as C} from '../../theme'
import {defaultReaderAppearance, readerTextSizes, type ReaderAppearance} from '../appearance'
import type {Translate} from '../state/types'
import {ReaderSheet} from './ReaderSheet'

interface ReaderAppearanceSheetProps {
  visible: boolean
  appearance: ReaderAppearance
  t: Translate
  onChange(changes: ReaderAppearance): void
  onDismiss(): void
}

export function ReaderAppearanceSheet({visible, appearance, t, onChange, onDismiss}: ReaderAppearanceSheetProps) {
  return <ReaderSheet visible={visible} onDismiss={onDismiss} testID="reader-appearance">
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <SourceText accessibilityRole="header" style={styles.title}>{t('reader_appearance_title')}</SourceText>
        <Pressable accessibilityRole="button" onPress={onDismiss} style={styles.button}><SourceText>{t('btn_close')}</SourceText></Pressable>
      </View>
      <SourceText style={styles.label}>{t('reader_appearance_size')}</SourceText>
      <View style={styles.choices}>{readerTextSizes.map(size => {
        const checked = size === appearance.size
        return <Pressable key={size} accessibilityRole="radio" accessibilityState={{checked}} onPress={() => onChange({size})}
          style={({pressed}) => [styles.choice, checked && styles.selectedChoice, pressed && styles.pressed]}>
          <SourceText style={[styles.choiceLabel, checked && styles.selectedLabel]}>{t(`reader_appearance_${size}`)}</SourceText>
        </Pressable>
      })}</View>
      <Pressable accessibilityRole="button" onPress={() => onChange(defaultReaderAppearance)} style={styles.button}>
        <SourceText>{t('reader_appearance_reset')}</SourceText>
      </Pressable>
    </ScrollView>
  </ReaderSheet>
}

const styles = StyleSheet.create({
  content: {paddingHorizontal: 20, paddingVertical: 12, gap: 8},
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  title: {fontSize: 16, fontWeight: '600', flexShrink: 1},
  label: {fontSize: 14, fontWeight: '500'},
  choices: {flexDirection: 'row', gap: 8},
  choice: {flex: 1, minHeight: 44, padding: 6, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.border, borderRadius: 8},
  selectedChoice: {borderColor: C.accent},
  pressed: {backgroundColor: C.pressedOverlay},
  choiceLabel: {fontSize: 14, textAlign: 'center'},
  selectedLabel: {fontWeight: '700'},
  button: {minHeight: 44, minWidth: 44, alignSelf: 'flex-start', justifyContent: 'center'},
})
