import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {AppImage} from '../components/AppImage';
import {SourceAvatar, SourceIcon, SourceText} from '../components/SourceUI';
import type {MobileContextValue} from '../runtime';
import {useMobileColors} from '../theme/appearance';
import {SearchChevron} from './SearchSymbols';
import {searchExcerpt, searchHost, searchTextRuns, type SearchRow} from './presentation';
import type {SearchArticle, SearchSource} from './types';

type Translate = MobileContextValue['t'];
function MatchText({text, query}: {text: string; query: string}) {
  const C = useMobileColors();
  return <>{searchTextRuns(text, query).map((run, index) => run.match ?
    <Text key={index} style={[styles.match, {color: C.bodyText}]}>{run.text}</Text> : run.text)}</>;
}

function FeedMark({uri}: {uri?: string | null}) {
  const C = useMobileColors();
  const [failed, setFailed] = useState(false);
  return <View style={[styles.mark, {backgroundColor: C.selectedOverlay}]}>
    {uri && !failed ? <AppImage source={uri} fit="contain" maxPixels={4096} style={styles.feedImage} onError={() => setFailed(true)}/> :
      <SourceIcon name="ic_rss" size={20}/>}
  </View>;
}

export function SearchSourceRow({row, query, t, onSelect}: {
  row: Extract<SearchRow, {type: 'source'}>; query: string; t: Translate; onSelect(source: SearchSource): void;
}) {
  const C = useMobileColors();
  const {group, kind} = row;
  const source = group.source;
  const subtitle = row.kind === 'rss' ? searchHost(row.group.source?.site_url ?? row.group.source?.feed_url ?? '', t('newsletter_source')) : row.group.source?.description;
  const select = () => {if (source) onSelect({kind, id: source.id, label: group.title, ...(row.kind === 'collection' ? {ownerId: row.group.source?.ownerId} : {})});};
  return <Pressable testID={`search-source-${group.key}`} accessibilityRole="button" disabled={!source}
    accessibilityLabel={`${group.title}${source ? `, ${t('search_within_source')}` : ''}`} onPress={select}
    style={({pressed}) => [styles.source, {borderBottomColor: C.border}, pressed && {backgroundColor: C.pressedOverlay}]}>
    {kind === 'collection' ? group.avatar ? <SourceAvatar resourceKey={group.key} uri={group.avatar} size={34}/> :
      <View style={[styles.mark, {backgroundColor: C.selectedOverlay}]}><SourceText style={[styles.initial, {color: C.bodyText}]}>{group.title.slice(0, 1).toLocaleUpperCase()}</SourceText></View> :
      <FeedMark key={row.kind === 'rss' ? row.group.source?.icon_url : ''} uri={row.kind === 'rss' ? row.group.source?.icon_url : undefined}/>}
    <View style={styles.sourceBody}>
      <SourceText numberOfLines={2} style={[styles.sourceTitle, {color: C.bodyText}]}><MatchText text={group.title} query={query}/></SourceText>
      <SourceText numberOfLines={1} style={[styles.sourceDetail, {color: C.searchSecondaryText}]}>{group.items.length ? t('search_match_count').replace('{count}', String(group.items.length)) : subtitle || t('search_within_source')}</SourceText>
    </View>
    {source ? <SearchChevron/> : null}
  </Pressable>;
}

export function SearchArticleRow({article, nested, query, t, onOpen}: {
  article: SearchArticle; nested: boolean; query: string; t: Translate; onOpen(article: SearchArticle): void;
}) {
  const C = useMobileColors();
  const snippet = searchExcerpt(article.snippet || article.description, query);
  const site = searchHost(article.url, t('newsletter_source')) || article.source;
  const date = /^\d{4}-\d{2}-\d{2}/.exec(article.time)?.[0]?.replace(/-/g, '.');
  return <Pressable testID={`search-result-${article.key}`} accessibilityRole="button" accessibilityLabel={article.title || article.url}
    onPress={() => onOpen(article)} style={({pressed}) => [styles.article, {borderBottomColor: C.border}, nested && styles.nested, pressed && {backgroundColor: C.pressedOverlay}]}>
    <SourceText numberOfLines={2} style={[styles.title, {color: C.bodyText}]}><MatchText text={article.title || article.url} query={query}/></SourceText>
    {snippet ? <SourceText numberOfLines={2} style={[styles.snippet, {color: C.searchSecondaryText}]}><MatchText text={snippet} query={query}/></SourceText> : null}
    {site || date ? <View style={styles.metadata}>
      {site ? <SourceText numberOfLines={1} style={[styles.site, {color: C.searchSecondaryText}]}>{site}</SourceText> : null}
      {date ? <SourceText style={[styles.date, {color: C.searchSecondaryText}]}>{date}</SourceText> : null}
    </View> : null}
  </Pressable>;
}

const styles = StyleSheet.create({
  source: {minHeight: 72, paddingHorizontal: 20, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth},
  mark: {width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexShrink: 0},
  initial: {fontSize: 16, lineHeight: 22, fontWeight: '600'},
  feedImage: {width: 22, height: 22, borderRadius: 4},
  sourceBody: {flex: 1, gap: 2},
  sourceTitle: {fontSize: 16, lineHeight: 23, fontWeight: '500'},
  sourceDetail: {fontSize: 14, lineHeight: 20},
  article: {paddingHorizontal: 20, paddingVertical: 16, gap: 6, borderBottomWidth: StyleSheet.hairlineWidth},
  nested: {paddingLeft: 66},
  title: {fontSize: 17, lineHeight: 25, fontWeight: '500'},
  snippet: {fontSize: 14, lineHeight: 21},
  match: {fontWeight: '600'},
  metadata: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 2},
  site: {flex: 1, fontSize: 14, lineHeight: 20},
  date: {fontSize: 14, lineHeight: 20, flexShrink: 0, marginLeft: 'auto'},
});
