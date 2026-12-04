import {useEffect, useState, type RefObject} from 'react';
import type {WebView} from 'react-native-webview';

function themedDocumentUrl(url: string, night: boolean, agreement: boolean): string {
  const mode = night ? 'dark' : 'light';
  return agreement ? `${url}/app-${mode}` : `${url}?slax-embed-appearance=${mode}`;
}

function appDocumentAppearanceScript(url: string, night: boolean, fixture: boolean): string {
  const {origin, pathname} = new URL(url);
  return `(() => {
    if (window.top !== window) return;
    const path = location.pathname.replace(/\\/$/, '');
    const owned = location.origin === ${JSON.stringify(origin)} && path === ${JSON.stringify(pathname.replace(/\/$/, ''))};
    if (!owned && !(${fixture} && location.href === 'about:blank')) return;
    const root = document.documentElement;
    if (!${fixture} && !root.hasAttribute('data-color-mode-forced')) return;
    const mode = ${JSON.stringify(night ? 'dark' : 'light')};
    if (root.dataset.slaxTheme === mode) return;
    root.classList.remove('light', 'dark', 'eink');
    root.classList.add(mode);
    root.dataset.slaxTheme = mode;
    root.dataset.colorModeForced = mode;
    if (${fixture}) {
      root.style.colorScheme = mode;
      root.style.backgroundColor = 'Canvas';
      root.style.color = 'CanvasText';
    }
    window.dispatchEvent(new Event('slax:app-document-appearance'));
  })(); true;`;
}

/** Use the current appearance for the first request and update the same mounted document afterward. */
export function useAppDocumentAppearance(
  web: RefObject<WebView<unknown> | null>,
  url: string | null,
  night: boolean,
  {agreement = false, fixtureUrl}: {agreement?: boolean; fixtureUrl?: string} = {},
) {
  const [opening, setOpening] = useState(() => ({url, uri: url && themedDocumentUrl(url, night, agreement)}));
  const current = opening.url === url ? opening : {url, uri: url && themedDocumentUrl(url, night, agreement)};
  if (opening !== current) setOpening(current);

  const documentUrl = fixtureUrl ?? current.uri;
  const script = documentUrl && appDocumentAppearanceScript(documentUrl, night, Boolean(fixtureUrl));
  useEffect(() => {
    if (script) web.current?.injectJavaScript(script);
  }, [script, web]);
  return {
    uri: current.uri,
    apply() {
      if (script) web.current?.injectJavaScript(script);
    },
  };
}
