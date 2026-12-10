import type {TextInputInstance} from 'react-native'
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { isPossibleFeedUrl } from '@slax-reader/contracts/rss';
import { useMobile } from '../runtime';
import { usePdfImportSession } from '../pdf/usePdfImportSession';
import { mobileColors, mobileTypography as T } from '../theme';
import {useMobileColors} from '../theme/appearance';
import { mobileTestIds as IDs } from '../theme/testIds';
import { SourceButton, SourceDialog, SourceIcon, SourceText, TextAction } from './SourceUI';

const links = /(https?:\/\/)?(www\.)?[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_+.~#?&/=]*)/g;
type Mode = 'url' | 'feed' | 'file';

/**
 * Add Link dialog. Acquisition mode tabs appear only when the caller supplies the corresponding
 * feature gate, so bookmark-title editing keeps using the original single-input appearance.
 */
export function LinkInputDialog({visible, onDismiss, onSubmit, onSubmitFeed, onFeedAdded, feedError, initialTitle, initialMode = 'url', initialUrl, pdfEnabled = false, onPdfSaved, rssEnabled = false,
  rssDisabled = false, pdfDisabled = false, onOpenLabsSettings, onDidDismiss}: {
  visible: boolean; onDismiss(): void; onSubmit(text: string): void; initialTitle?: string; initialMode?: Mode; pdfEnabled?: boolean; onPdfSaved?(bookmarkId: string): void;
  onSubmitFeed?(url: string, name: string): Promise<boolean>; onFeedAdded?(): void; feedError?: string | null; rssEnabled?: boolean;
  initialUrl?: string; rssDisabled?: boolean; pdfDisabled?: boolean; onOpenLabsSettings?(address: string): void; onDidDismiss?(): void;
}) {
  const C = useMobileColors(), night = C !== mobileColors;
  const {t, fixtureOnly, nativeResourceOwner} = useMobile(), edit = initialTitle !== undefined;
  const [text, setText] = useState(initialTitle ?? ''), [error, setError] = useState<{key: string; tone: 'warning' | 'validationError'} | null>(null);
  const [mode, setMode] = useState<Mode>('url'), [name, setName] = useState(''), [dismissed, setDismissed] = useState('');
  const [busy, setBusy] = useState(false), [feedFailed, setFeedFailed] = useState(false);
  const session = useRef(0), submitting = useRef(false), owner = useRef(nativeResourceOwner); owner.current = nativeResourceOwner;
  const input = useRef<TextInputInstance>(null), edited = useRef(false);
  const dismiss = () => {session.current++; submitting.current = false; setBusy(false); onDismiss();};
  const {file, picking, busy: pdfBusy, foreground, error: pdfError, savedId, requestPick, didDismiss, upload} = usePdfImportSession({active: visible, onSaved: id => onPdfSaved?.(id), onFinished: dismiss});
  const submissionBusy = busy || pdfBusy;
  const feedAvailable = !edit && rssEnabled && Boolean(onSubmitFeed), fileAvailable = !edit && pdfEnabled;
  const tabs: Mode[] = ['url', ...(feedAvailable ? ['feed'] as Mode[] : []), ...(fileAvailable ? ['file'] as Mode[] : [])];
  const available = tabs.includes(mode) ? mode : 'url';
  useEffect(() => {if (mode !== available) setMode('url');}, [mode, available]);
  useEffect(() => {
    session.current++; submitting.current = false; setBusy(false); setFeedFailed(false);
    if (!visible) return; setText(initialTitle ?? initialUrl ?? ''); setError(null); edited.current = false; setMode(tabs.includes(initialMode) ? initialMode : 'url'); setName(''); setDismissed('');
    if (initialUrl !== undefined) return;
    let active = true;
    const timer = setTimeout(() => {
      input.current?.focus();
      if (!edit) void (fixtureOnly ? Promise.resolve('') : Clipboard.getStringAsync()).then(value => {
        if (!active || edited.current || !value) return; const matches = value.match(links) ?? [];
        if (matches.length > 1) setError({key: 'add_link_error_multiple_links', tone: 'warning'});
        else if (matches.length === 1) setText(matches[0]!);
      }).catch(() => undefined);
    }, edit ? 100 : 350);
    return () => {session.current++; active = false; clearTimeout(timer);};
  }, [visible, initialTitle, initialMode, initialUrl, edit, fixtureOnly, nativeResourceOwner]);
  const trimmed = text.trim(), httpUrl = /^https?:\/\//.test(trimmed);
  const hint = feedAvailable && available === 'url' && trimmed !== dismissed && isPossibleFeedUrl(trimmed);
  const labsGuidance = rssDisabled && pdfDisabled ? 'add_content_labs_both_disabled' :
    rssDisabled ? 'add_content_labs_rss_disabled' : pdfDisabled ? 'add_content_labs_pdf_disabled' : null;
  function switchMode(next: Mode) {if (!submitting.current && !pdfBusy) {if (next === 'file') input.current?.blur(); setMode(next); setError(null);}}
  async function submit() {
    if (submitting.current || pdfBusy || !visible) return;
    if (available === 'file') {if (file) void upload(); else requestPick(); return;}
    const value = text.trim();
    if (edit && !value) return;
    if (!edit && !httpUrl) {setError({key: 'add_link_error_invalid_url', tone: 'validationError'}); return;}
    if (available === 'feed') {
      if (!onSubmitFeed) return;
      const stamp = session.current, account = nativeResourceOwner;
      const current = () => session.current === stamp && owner.current === account;
      submitting.current = true; edited.current = true; setBusy(true); setFeedFailed(false); setError(null);
      try {
        const ok = await onSubmitFeed(value, name.trim());
        if (!current()) return;
        if (ok) {onFeedAdded?.(); dismiss();} else setFeedFailed(true);
      } catch {if (current()) setFeedFailed(true);}
      finally {if (current()) {submitting.current = false; setBusy(false);}}
      return;
    }
    onSubmit(value); dismiss();
  }
  const shownError = available === 'file' ? (pdfError ? {key: pdfError, color: C.danger} : null) : (error ? {key: error.key, color: C[error.tone]} : null) ?? ((available === 'feed' || available === 'url' && !feedAvailable) && feedFailed ? {key: `rss_error_${feedError ?? 'source_unavailable'}`, color: C.danger} : null);
  const label = available === 'feed' ? t('rss_add') : available === 'file' ? t(pdfBusy ? 'pdf_uploading' : file ? 'pdf_upload' : 'pdf_pick') : t(edit ? 'btn_confirm' : 'add_link_btn_submit');
  const inputStyle = {...styles.input, borderColor: night ? C.buttonBorder : C.border, color: C.bodyText};
  const fileCardStyle = {...styles.fileCard, borderColor: night ? C.buttonBorder : '#0F141933'};
  return <SourceDialog visible={visible && (edit || !picking && foreground)} onDismiss={dismiss} onDidDismiss={() => {didDismiss(); onDidDismiss?.();}} compact testID={edit ? undefined : IDs.AddLinkDialog}>
    <View style={styles.header}><SourceText style={[T.dialogTitle, {fontWeight: '500'}]}>{t(edit ? 'edit_title_dialog_title' : 'add_content_dialog_title')}</SourceText><Pressable testID={edit ? undefined : IDs.AddLinkClose} accessibilityRole="button" accessibilityLabel={t(pdfBusy ? 'rss_cancel' : 'btn_close')} hitSlop={10} onPress={dismiss}><SourceIcon name="ic_xs_dialog_close" style={night ? {tintColor: C.bodyText} : undefined} /></Pressable></View>
    {tabs.length > 1 ? <View accessibilityRole="tablist" style={{...styles.tabs, borderBottomColor: C.divider}}>
      {tabs.map(tab => <Pressable key={tab} accessibilityRole="tab" accessibilityState={{selected: available === tab, disabled: submissionBusy}} disabled={submissionBusy} accessibilityLabel={t(`add_content_tab_${tab}`)} onPress={() => switchMode(tab)}
        style={styles.tab}><View style={[styles.tabIndicator, {borderBottomColor: available === tab ? C.accent : 'transparent'}]}><SourceText style={[styles.tabText, {color: available === tab ? C.text : C.mutedText}, available === tab && styles.tabTextSelected]}>{t(`add_content_tab_${tab}`)}</SourceText></View></Pressable>)}
    </View> : null}
    {available !== 'file' ? <>
      <TextInput selectionColor={C.accent} cursorColor={C.accent} keyboardAppearance={night ? 'dark' : undefined} ref={input} testID={edit ? undefined : IDs.AddLinkInput} accessibilityLabel={t(edit ? 'edit_title_dialog_title' : available === 'feed' ? 'add_content_feed_placeholder' : 'add_link_placeholder')} value={text} editable={!submissionBusy} onChangeText={value => {edited.current = true; setText(value); setError(null); setFeedFailed(false);}} placeholder={edit ? undefined : available === 'feed' ? t('add_content_feed_placeholder') : t('add_link_placeholder')} placeholderTextColor={C.mutedText} autoCapitalize={edit ? 'sentences' : 'none'} autoCorrect={edit} returnKeyType="done" onSubmitEditing={submit} style={inputStyle} />
      {hint ? <View style={styles.hint}>
        <SourceText style={[T.metadata, {color: C.bodyText}]}>{t('add_content_feed_hint')}</SourceText>
        <View style={styles.hintActions}>
          <TextAction testID="add-feed-switch" label={t('add_content_switch_feed')} disabled={submissionBusy} onPress={() => switchMode('feed')} style={{paddingHorizontal: 0}} />
          <TextAction testID="add-feed-keep" label={t('add_content_keep_url')} color={C.secondaryText} disabled={submissionBusy} onPress={() => setDismissed(trimmed)} style={{paddingHorizontal: 0}} />
        </View>
      </View> : null}
      {available === 'feed' ? <TextInput selectionColor={C.accent} cursorColor={C.accent} keyboardAppearance={night ? 'dark' : undefined} value={name} editable={!submissionBusy} onChangeText={value => {setName(value); setFeedFailed(false);}} maxLength={120} accessibilityLabel={t('add_content_feed_name')} placeholder={t('add_content_feed_name')} placeholderTextColor={C.mutedText} autoCapitalize="sentences" style={[inputStyle, styles.nameInput]} /> : null}
    </> : <>
      {savedId ? <View accessibilityLiveRegion="polite" style={[fileCardStyle, {gap: 8}]}><SourceText>{t('pdf_upload_complete')}</SourceText><SourceText style={T.metadata}>{t('pdf_upload_sync_pending')}</SourceText></View> :
        <Pressable testID="add-pdf-pick" accessibilityRole="button" accessibilityLabel={t(file ? 'add_content_file_replace' : 'add_content_file_choose')} disabled={submissionBusy || Boolean(savedId)} onPress={requestPick}
          style={({pressed}) => [fileCardStyle, file && styles.fileCardSelected, {opacity: pressed ? 0.6 : 1}]}>
          {file ? <View style={styles.fileRow}>
            <View style={styles.fileInfo}><SourceText numberOfLines={2} style={[T.body, {color: C.text}]}>{file.name}</SourceText><SourceText style={[T.metadata, {color: C.mutedText}]}>{(file.size / 1024 / 1024).toFixed(2) + ' MiB'}</SourceText></View>
            <SourceText style={[T.metadata, {color: C.accent}]}>{t('add_content_file_replace')}</SourceText>
          </View> : <>
            <SourceText style={[T.body, {color: C.text, fontWeight: '500', textAlign: 'center'}]}>{t('add_content_file_choose')}</SourceText>
            <SourceText style={[T.metadata, {color: C.mutedText, marginTop: 4, textAlign: 'center'}]}>{t('add_content_file_limit')}</SourceText>
          </>}
        </Pressable>}
    </>}
    {!edit && available === 'url' && labsGuidance && onOpenLabsSettings ? <View style={styles.labsGuidance}>
      <SourceText style={[T.metadata, {color: C.secondaryText}]}>{t(labsGuidance)}</SourceText>
      <Pressable testID="add-content-labs-settings" accessibilityRole="link" accessibilityState={{disabled: submissionBusy}} hitSlop={4} style={styles.labsSettingsLink}
        disabled={submissionBusy} onPress={() => {if (!submitting.current && !pdfBusy) onOpenLabsSettings(text);}}>
        <SourceText style={[T.metadata, {color: submissionBusy ? C.mutedText : C.link}]}>{t('add_content_open_settings')}</SourceText>
      </Pressable>
    </View> : null}
    {shownError ? <SourceText testID={IDs.AddLinkError} accessibilityLiveRegion="polite" style={[T.metadata, {color: shownError.color, marginTop: 8}]}>{t(shownError.key)}</SourceText> : null}
    {available !== 'file' || !savedId ? <SourceButton testID={edit ? undefined : IDs.AddLinkConfirm} label={label} busy={submissionBusy} disabled={submissionBusy} onPress={submit} style={{marginTop: 24}} /> : null}
  </SourceDialog>;
}
const styles = StyleSheet.create({
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 25, gap: 12},
  tabs: {height: 40, flexDirection: 'row', marginTop: 16, borderBottomWidth: StyleSheet.hairlineWidth},
  tab: {flex: 1, justifyContent: 'flex-end', alignItems: 'center', marginBottom: -StyleSheet.hairlineWidth},
  tabIndicator: {paddingBottom: 8, borderBottomWidth: 2},
  tabText: {fontSize: 16, lineHeight: 20, textAlign: 'center'},
  tabTextSelected: {fontWeight: '600'},
  input: {borderWidth: 1, borderRadius: 8, minHeight: 50, paddingHorizontal: 12, paddingVertical: 10, marginTop: 25, ...T.body, includeFontPadding: false,
    ...(Platform.OS === 'ios' && {paddingVertical: 0, lineHeight: undefined})},
  nameInput: {marginTop: 10},
  fileCard: {marginTop: 25, borderWidth: 1, borderStyle: 'dashed', borderRadius: 8, minHeight: 96, paddingHorizontal: 16, paddingVertical: 16, justifyContent: 'center', alignItems: 'center'},
  fileCardSelected: {alignItems: 'stretch'},
  fileRow: {flexDirection: 'row', alignItems: 'center', gap: 16},
  fileInfo: {flex: 1, gap: 4},
  hint: {marginTop: 12, gap: 4},
  hintActions: {flexDirection: 'row', flexWrap: 'wrap', gap: 20, marginTop: 2},
  labsGuidance: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, marginTop: 8},
  labsSettingsLink: {minHeight: 40, justifyContent: 'center'},
});
