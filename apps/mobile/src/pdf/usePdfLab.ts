import {useCallback, useRef, useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {useMobile} from '../runtime';
import {labEnabled, readLabsCache, writeLabsCache} from '../settings/labs-cache';

const initial = {enabled: false, ready: false, busy: false, failed: false, confirmedDisabled: false};

export function usePdfLab() {
  const {api, runtime, nativeResourceOwner, preferences} = useMobile();
  const [state, setState] = useState(initial);
  const request = useRef<AbortController | null>(null);
  const focused = useRef(false);
  const observed = useRef<{api: typeof api; runtime: typeof runtime; owner: string | null} | null>(null);
  const load = useCallback(async (enabled?: boolean) => {
    if (request.current || !focused.current || !nativeResourceOwner || runtime.getNativeResourceOwner() !== nativeResourceOwner) return;
    const controller = new AbortController(); request.current = controller;
    const active = () => focused.current && request.current === controller && !controller.signal.aborted && runtime.getNativeResourceOwner() === nativeResourceOwner;
    setState(value => ({...value, busy: true, failed: false, confirmedDisabled: false}));
    let cached: Awaited<ReturnType<typeof readLabsCache>> = null;
    try {
      if (preferences) cached = await readLabsCache(preferences);
      if (active()) {
        const value = labEnabled(cached, 'pdf');
        if (value !== null) setState({enabled: value, ready: true, busy: true, failed: false, confirmedDisabled: false});
      }
      if (enabled !== undefined) await api.setLab('pdf', enabled, controller.signal);
      const result = await api.rssLabs(controller.signal);
      if (preferences) await writeLabsCache(preferences, result.features);
      if (active()) {
        const feature = result.features.find(feature => feature.key === 'pdf');
        setState({enabled: feature?.enabled === true, ready: true, busy: false, failed: false, confirmedDisabled: feature?.enabled === false});
      }
    } catch {
      if (active()) {
        const value = labEnabled(cached, 'pdf');
        setState(previous => ({enabled: value ?? previous.enabled, ready: value !== null || previous.ready, busy: false, failed: true, confirmedDisabled: false}));
      }
    } finally {if (request.current === controller) request.current = null;}
  }, [api, runtime, nativeResourceOwner, preferences]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    const previous = observed.current;
    if (!previous || previous.api !== api || previous.runtime !== runtime || previous.owner !== nativeResourceOwner) {
      observed.current = {api, runtime, owner: nativeResourceOwner};
      setState(initial);
    }
    void load();
    return () => {focused.current = false; request.current?.abort(); request.current = null;};
  }, [api, runtime, nativeResourceOwner, load, preferences]));
  return {...state, load};
}
