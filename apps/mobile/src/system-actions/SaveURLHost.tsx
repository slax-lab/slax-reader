import React, {useEffect, useState, useSyncExternalStore} from 'react';
import type {AppIntentInvocation} from 'expo-app-intents';
import {Platform, ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import {SourceButton, SourceDialog, SourceText} from '../components/SourceUI';
import {mobileTypography as T} from '../theme';
import {useMobileColors} from '../theme/appearance';
import {SaveURLController, type SaveReceipt, type SystemActionOwner} from './controller';
import type {SystemEntryRouter} from './entry-router';

type AppIntentBindingPort = {isAvailable(): boolean; useAppIntents(handler: (pending: AppIntentInvocation[], next: AppIntentInvocation | null) => void | Promise<void>): void};
type Translate = (key: string, args?: Record<string, string>) => string;
function SaveIntentBinding({controller, router, appIntents}: {controller: SaveURLController; router: SystemEntryRouter; appIntents: AppIntentBindingPort}) {
  appIntents.useAppIntents(async pending => {await controller.receive(pending); await router.receive(pending);});
  return null;
}

export function SaveURLHost({controller, router, owner, ready, appIntents, accountLabel, t}: {controller: SaveURLController; router: SystemEntryRouter; owner: SystemActionOwner | null; ready: boolean; appIntents?: AppIntentBindingPort; accountLabel?: string; t: Translate}) {
  const C = useMobileColors();
  const receipts = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const entryIssue = useSyncExternalStore(router.subscribe, router.getSnapshot, router.getSnapshot);
  useEffect(() => {controller.activate(); void controller.receive([]); return () => controller.dispose();}, [controller]);
  const binding = Platform.OS === 'ios' && appIntents?.isAvailable() ? <SaveIntentBinding controller={controller} router={router} appIntents={appIntents}/> : null;
  if (entryIssue) return <>{binding}<SourceDialog visible title={t('system_entry_unavailable_title')} onDismiss={() => undefined} testID="system-entry-unavailable" dismissible={false}>
    <SourceText style={{...T.body, color: C.text, marginBottom: 16}}>{t('system_entry_unavailable_message')}</SourceText>
    <View style={{flexDirection: 'row', justifyContent: 'flex-end'}}><SourceButton label={t('system_save_discard')} onPress={() => void router.discardUnavailable(entryIssue.id)} testID="system-entry-discard"/></View>
  </SourceDialog></>;
  if (Platform.OS !== 'ios' || !ready || !owner) return binding;
  const visible = receipts.filter(item =>
    (item.source === 'share' || binding) &&
    item.status !== 'complete' && item.status !== 'discarded' &&
    (!item.owner || item.owner.userId === owner.userId && item.owner.origin === owner.origin),
  );
  const shares = visible.filter(item => item.source === 'share' && item.status !== 'invalid');
  const other = visible.find(item => item.source !== 'share' || item.status === 'invalid');
  return <>{binding}<ShareSaveDialog key={JSON.stringify([owner.origin, owner.userId, owner.generation])}
    items={shares} receipts={receipts} owner={owner} accountLabel={accountLabel} controller={controller} t={t}
    fallback={other ? <SingleSaveDialog item={other} owner={owner} controller={controller} t={t}/> : null}/>
  </>;
}

function SingleSaveDialog({item, owner, controller, t}: {item: SaveReceipt; owner: SystemActionOwner; controller: SaveURLController; t: Translate}) {
  const C = useMobileColors();
  const unclaimed = !item.owner && item.status !== 'invalid';
  const statusKey = unclaimed ? 'system_save_claim_message'
    : item.status === 'invalid' ? 'system_save_invalid' : item.status === 'failed' ? 'system_save_failed' : 'system_save_pending';
  const claim = () => void controller.claim(item.id, owner);
  const discard = () => void controller.discard(item.id);
  const retry = () => void controller.retry(item.id);
  return <SourceDialog visible title={t('system_save_title')} onDismiss={() => undefined} testID="system-save-review" dismissible={false}>
    <SourceText style={{...T.body, color: C.text, marginBottom: 10}}>{t(statusKey)}</SourceText>
    {item.title ? <SourceText numberOfLines={2} style={{...T.metadata, color: C.mutedText, marginBottom: 12}}>{item.title}</SourceText> : null}
    {item.url ? <SourceText numberOfLines={2} style={{...T.metadata, color: C.mutedText}}>{item.url}</SourceText> : null}
    <View style={{flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8, marginTop: 18}}>
      {unclaimed ? <SourceButton label={t('system_save_claim')} onPress={claim} testID="system-save-claim"/> : item.status === 'failed' ? <SourceButton label={t('system_save_retry')} onPress={retry} testID="system-save-retry"/> : null}
      <SourceButton label={t(item.source === 'share' ? 'system_save_share_discard' : 'system_save_discard')} onPress={discard} tone="surface" testID="system-save-discard"/>
    </View>
  </SourceDialog>;
}

function ShareSaveDialog({items, receipts, owner, accountLabel, controller, fallback, t}: {
  items: SaveReceipt[]; receipts: SaveReceipt[]; owner: SystemActionOwner; accountLabel?: string;
  controller: SaveURLController; fallback: React.ReactNode; t: Translate;
}) {
  const {height} = useWindowDimensions();
  const C = useMobileColors();
  const context = [styles.context, {color: C.text}];
  const [running, setRunning] = useState<{rows: SaveReceipt[]; retrying: boolean} | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionFailed, setActionFailed] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timeout);
  }, [notice]);

  const processing = items.filter(item => item.owner && (item.status === 'pending' || item.status === 'processing'));
  const failed = items.filter(item => item.status === 'failed');
  const saving = Boolean(running) || processing.length > 0;
  const retrying = !saving && failed.length > 0;
  const rows = running?.rows ?? (saving ? processing : retrying ? failed : items.filter(item => !item.owner));
  if (!rows.length) return <>{fallback}{notice ? <View pointerEvents="none" style={styles.notice}>
    <SourceText accessibilityRole="alert" style={[styles.noticeText, {backgroundColor: C.text, color: C.surface}]}>{notice}</SourceText>
  </View> : null}</>;

  const selected = {ids: rows.map(item => item.id), owner};
  const receiptsById = new Map(receipts.map(item => [item.id, item]));
  const nextInBatch = running ? rows.findIndex(row => {
    const receipt = receiptsById.get(row.id);
    return receipt?.owner && (receipt.status === 'processing' || receipt.status === 'pending');
  }) : -1;
  const run = async (discard: boolean) => {
    setActionFailed(false);
    setNotice('');
    if (discard) setDiscarding(true);
    else setRunning({rows, retrying});
    try {
      if (discard) {
        await controller.discard(selected);
        if (controller.getSnapshot().filter(item => selected.ids.includes(item.id) && item.status === 'discarded').length === selected.ids.length) {
          setNotice(t('system_save_share_discarded'));
        }
      } else {
        if (retrying) await controller.retry(selected);
        else await controller.claim(selected.ids, owner);
        const count = controller.getSnapshot().filter(item => selected.ids.includes(item.id) && item.status === 'complete').length;
        if (count === selected.ids.length) {
          setNotice(t(count === 1 ? 'system_save_share_saved_one' : 'system_save_share_saved', {count: String(count)}));
        }
      }
    } catch {
      setActionFailed(true);
    } finally {
      if (discard) setDiscarding(false);
      else setRunning(null);
    }
  };
  const count = String(rows.length);
  const heading = retrying ? 'system_save_share_failed_title' : 'system_save_share_title';
  let caption: string;
  if (!saving) caption = t(rows.length === 1 ? 'system_save_share_one' : 'system_save_share_count', {count});
  else if (!running) caption = t(rows.length === 1 ? 'system_save_share_remaining_one' : 'system_save_share_remaining', {count});
  else if (nextInBatch < 0) caption = t('system_save_share_saving');
  else caption = t('system_save_share_progress', {current: String(nextInBatch + 1), count});
  const discardLabel = retrying ? 'system_save_share_discard_failed' : rows.length > 1 ? 'system_save_share_discard_all' : 'system_save_share_discard';
  const saveLabel = saving ? 'system_save_share_saving' : retrying ? 'system_save_share_retry_failed' : 'system_save_share_confirm';
  return <SourceDialog visible title={t(heading)} onDismiss={() => undefined} testID="system-save-review" dismissible={false} actions={<>
    <SourceButton label={t(discardLabel)} onPress={() => void run(true)} disabled={saving || discarding} tone="surface" testID="system-save-discard"/>
    <SourceButton label={t(saveLabel)} onPress={() => void run(false)} disabled={saving || discarding}
      testID={retrying ? 'system-save-retry' : 'system-save-claim'}/>
  </>}>
    {accountLabel ? <SourceText style={context}>{t('system_save_account', {account: accountLabel})}</SourceText> : null}
    {retrying ? <SourceText style={context}>{t('system_save_share_failed_message')}</SourceText> : null}
    {actionFailed ? <SourceText accessibilityRole="alert" style={context}>{t('system_save_share_action_failed')}</SourceText> : null}
    <SourceText accessibilityLiveRegion="polite" style={context}>{caption}</SourceText>
    <ScrollView testID="share-save-list" style={[styles.list, {backgroundColor: C.background, borderColor: C.border, maxHeight: Math.min(210, height * 0.32)}]} showsVerticalScrollIndicator>
      {rows.map((item, index) => {
        const status = running ? receiptsById.get(item.id)?.status : undefined;
        const rowFailed = status === 'invalid' || (status === 'failed' && !running?.retrying);
        const rowResult = status === 'complete' ? 'system_save_share_row_saved' : rowFailed ? 'system_save_share_row_failed' : null;
        return <View key={item.id} style={[styles.row, index > 0 && [styles.divider, {borderColor: C.border}]]}>
          <SourceText numberOfLines={2} style={item.title ? styles.title : [styles.url, {color: C.secondaryText}]}>{item.title || item.url}</SourceText>
          {rowResult ? <SourceText style={[T.metadata, {color: C.secondaryText}]}>{t(rowResult)}</SourceText> : null}
        </View>;
      })}
    </ScrollView>
  </SourceDialog>;
}

const styles = StyleSheet.create({
  context: {...T.metadata, marginBottom: 8},
  list: {flexShrink: 1, borderWidth: 1, borderRadius: 12},
  row: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 10},
  divider: {borderTopWidth: StyleSheet.hairlineWidth},
  title: {...T.rowTitle, flex: 1},
  url: {...T.metadata, flex: 1},
  notice: {position: 'absolute', left: 24, right: 24, bottom: 72, alignItems: 'center'},
  noticeText: {...T.metadata, borderRadius: 12, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 10},
});
