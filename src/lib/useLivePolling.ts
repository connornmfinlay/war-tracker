import * as Network from 'expo-network';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { loadCache, startCacheWriter } from './cache';
import { tick } from './poller';
import { useTracker } from './store';

/**
 * Restores cached data from disk, then polls sources once a second while the app is in the
 * foreground. Polling waits for the cache so translated items and fresh map layers aren't refetched.
 */
export function useLivePolling() {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let ready = false;
    const start = () => {
      if (timer || !ready) return;
      tick();
      timer = setInterval(tick, 1000);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };
    // Track Wi-Fi vs mobile data so the poller can slow down on mobile data.
    const setType = (type?: Network.NetworkStateType) =>
      useTracker.setState({ cellular: type === Network.NetworkStateType.CELLULAR });
    Network.getNetworkStateAsync()
      .then((s) => setType(s.type))
      .catch(() => {});
    const netSub = Network.addNetworkStateListener((s) => setType(s.type));
    const stopWriter = startCacheWriter();
    loadCache()
      .catch(() => {})
      .finally(() => {
        ready = true;
        if (AppState.currentState === 'active') start();
      });
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      sub.remove();
      netSub.remove();
      stopWriter();
      stop();
    };
  }, []);
}
