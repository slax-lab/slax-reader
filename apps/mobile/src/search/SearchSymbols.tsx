import React from 'react';
import {StyleSheet, View} from 'react-native';
import {useMobileColors} from '../theme/appearance';

/** Controls own the labels; these small marks are decorative. */
export function SearchChevron({down = false}: {down?: boolean}) {
  const C = useMobileColors();
  return <View accessible={false} style={styles.box}>
    <View style={[styles.chevron, {borderColor: C.searchSecondaryText}, down && {transform: [{translateY: -1.5}, {rotate: '45deg'}]}]}/>
  </View>;
}

export function SearchClose() {
  const C = useMobileColors();
  return <View accessible={false} style={styles.box}>
    <View style={[styles.stroke, {backgroundColor: C.searchSecondaryText, transform: [{rotate: '45deg'}]}]}/>
    <View style={[styles.stroke, {backgroundColor: C.searchSecondaryText, transform: [{rotate: '-45deg'}]}]}/>
  </View>;
}

export function SearchCheck({color}: {color?: string}) {
  const C = useMobileColors();
  return <View accessible={false} style={styles.box}><View style={[styles.check, {borderColor: color ?? C.searchActionText}]}/></View>;
}

const styles = StyleSheet.create({
  box: {width: 18, height: 18, alignItems: 'center', justifyContent: 'center', flexShrink: 0},
  chevron: {width: 6, height: 6, borderBottomWidth: 1.5, borderRightWidth: 1.5, transform: [{rotate: '-45deg'}]},
  stroke: {position: 'absolute', width: 10, height: 1.5, borderRadius: 1},
  check: {width: 5, height: 9, borderBottomWidth: 1.5, borderRightWidth: 1.5, transform: [{rotate: '45deg'}]},
});
