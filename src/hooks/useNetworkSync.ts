import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { resetDatabaseConnection } from '../db/database';
import { syncEngine } from '../services/syncEngine';
import { useBreedStore } from '../store/useBreedStore';

export const runBootstrapAndSync = async (signal?: AbortSignal, onNetwork?: (online: boolean) => void): Promise<void> => {
  const store = useBreedStore.getState();
  store.setStorageError(null);

  try {
    const { breedCount, syncMeta } = await syncEngine.hydrateFromLocalCache();
    if (signal?.aborted) return;

    const netState = await NetInfo.fetch().catch(() => null);
    if (signal?.aborted) return;
    const online = Boolean(netState?.isConnected && netState.isInternetReachable !== false);
    onNetwork?.(online);
    store.setOnline(online);

    if (!online) return;

    if (syncEngine.isSyncNeeded(syncMeta, breedCount)) {
      await syncEngine.syncAll({ signal });
    } else {
      void syncEngine.repairGroups(signal);
      void syncEngine.warmRemainingThumbnails(signal);
    }
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to open local breed database.';
    resetDatabaseConnection();
    store.setStorageError(message);
    store.setHydrated(true);
  }
};

/**
 * Coordinates startup hydration from SQLite with recovery on storage errors,
 * initial sync when stale/empty/interrupted, automatic background sync on
 * network reconnect, and foreground resume checks.
 */
export const useNetworkSync = (): { retryBootstrap: () => void } => {
  const setOnline = useBreedStore((s) => s.setOnline);
  const wasOnlineRef = useRef<boolean | null>(null);
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');
  const controllerRef = useRef<AbortController | null>(null);

  const retryBootstrap = useCallback(() => {
    controllerRef.current?.abort();
    const nextController = new AbortController();
    controllerRef.current = nextController;
    resetDatabaseConnection();
    void runBootstrapAndSync(nextController.signal, (online) => {
      wasOnlineRef.current = online;
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;

    void runBootstrapAndSync(controller.signal, (online) => {
      wasOnlineRef.current = online;
    });

    const unsubscribeNet = NetInfo.addEventListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      const prev = wasOnlineRef.current;
      wasOnlineRef.current = online;
      setOnline(online);

      // Trigger exactly one repair/warm cycle when transitioning from offline -> online
      if (online && prev === false && useBreedStore.getState().hydrated) {
        const currentState = useBreedStore.getState();
        if (currentState.storageError) {
          void runBootstrapAndSync(controllerRef.current?.signal);
          return;
        }
        const count = currentState.breedIds.length;
        if (syncEngine.isSyncNeeded(currentState.syncMeta, count)) {
          void syncEngine.syncAll({ signal: controllerRef.current?.signal });
        } else {
          void syncEngine.repairGroups(controllerRef.current?.signal);
          void syncEngine.warmRemainingThumbnails(controllerRef.current?.signal);
        }
      }
    });

    const appSub = AppState.addEventListener('change', (nextState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextState;
      if (prev.match(/inactive|background/) && nextState === 'active') {
        const currentState = useBreedStore.getState();
        if (!currentState.hydrated || currentState.storageError) return;
        if (
          currentState.isOnline &&
          syncEngine.isSyncNeeded(currentState.syncMeta, currentState.breedIds.length)
        ) {
          void syncEngine.syncAll({ signal: controllerRef.current?.signal });
        } else if (currentState.isOnline) {
          void syncEngine.repairGroups(controllerRef.current?.signal);
        }
      }
    });

    return () => {
      controllerRef.current?.abort();
      unsubscribeNet();
      appSub.remove();
    };
  }, [setOnline]);

  return { retryBootstrap };
};
