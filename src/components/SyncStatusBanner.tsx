import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../constants/theme';
import { useBreedStore } from '../store/useBreedStore';
import { formatBytes, formatRelativeTime } from '../utils/formatters';

interface SyncStatusBannerProps {
  onRetrySync: () => void;
}

export const SyncStatusBanner: React.FC<SyncStatusBannerProps> = React.memo(({ onRetrySync }) => {
  const theme = useAppTheme();
  const isOnline = useBreedStore((s) => s.isOnline);
  const storageError = useBreedStore((s) => s.storageError);
  const syncMeta = useBreedStore((s) => s.syncMeta);
  const groupWarning = useBreedStore((s) => s.groupWarning);
  const cacheStats = useBreedStore((s) => s.cacheStats);
  const thumbWarming = useBreedStore((s) => s.thumbWarming);
  const breedCount = useBreedStore((s) => s.breedIds.length);

  const [, refreshClock] = React.useReducer((tick: number) => tick + 1, 0);
  React.useEffect(() => {
    if (!syncMeta.lastSyncedAt) return;
    const timer = setInterval(refreshClock, 60_000);
    return () => clearInterval(timer);
  }, [syncMeta.lastSyncedAt]);

  const relativeTime = formatRelativeTime(syncMeta.lastSyncedAt);
  const cacheSummary = `Cache ${formatBytes(cacheStats.totalBytes)} / ${formatBytes(cacheStats.maxBytes)}`;
  const thumbSummary =
    thumbWarming.total > 0
      ? thumbWarming.active
        ? ` • Thumbs ${thumbWarming.cached}/${thumbWarming.total}`
        : ` • ${thumbWarming.cached}/${thumbWarming.total} thumbs`
      : '';

  if (storageError) {
    return (
      <View
        style={[
          styles.banner,
          { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger },
        ]}
        accessibilityRole="alert"
      >
        <Ionicons name="alert-circle-outline" size={18} color={theme.colors.danger} />
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            Local Storage Unavailable
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]} numberOfLines={1}>
            {storageError}
          </Text>
        </View>
        <Pressable
          onPress={onRetrySync}
          style={[styles.retryBtn, { backgroundColor: theme.colors.danger }]}
          accessibilityRole="button"
          accessibilityLabel="Retry storage initialization"
        >
          <Text style={styles.retryText}>Retry Storage</Text>
        </Pressable>
      </View>
    );
  }

  // Offline status always takes precedence over stale/in-progress network labels
  if (!isOnline) {
    return (
      <View
        style={[
          styles.banner,
          { backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warning },
        ]}
        accessibilityRole="alert"
      >
        <Ionicons name="cloud-offline-outline" size={18} color={theme.colors.warning} />
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            Offline mode — showing {breedCount} cached breeds
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]} numberOfLines={2}>
            {relativeTime} • {cacheSummary}
            {thumbSummary}
          </Text>
        </View>
      </View>
    );
  }

  if (syncMeta.status === 'syncing') {
    const progressLabel =
      syncMeta.pagesFetched > 0
        ? `Syncing page ${syncMeta.pagesFetched} of ${syncMeta.totalPages} (${syncMeta.totalSynced}/${syncMeta.totalExpected} breeds)`
        : 'Connecting to Dog API…';

    return (
      <View
        style={[
          styles.banner,
          { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border },
        ]}
        accessibilityLiveRegion="polite"
      >
        <ActivityIndicator size="small" color={theme.colors.primary} />
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            {progressLabel}
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]} numberOfLines={1}>
            {relativeTime}
          </Text>
        </View>
      </View>
    );
  }

  if (syncMeta.status === 'partial' || syncMeta.status === 'error') {
    const headline =
      syncMeta.status === 'partial'
        ? `Partial sync (${syncMeta.totalSynced}/${syncMeta.totalExpected} breeds) — cached data shown`
        : 'Sync issue — showing cached data';

    return (
      <View
        style={[
          styles.banner,
          { backgroundColor: theme.colors.dangerSoft, borderColor: theme.colors.danger },
        ]}
        accessibilityRole="alert"
      >
        <Ionicons name="alert-circle-outline" size={18} color={theme.colors.danger} />
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            {headline}
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]} numberOfLines={1}>
            {syncMeta.lastError ?? relativeTime}
          </Text>
        </View>
        <Pressable
          onPress={onRetrySync}
          style={[styles.retryBtn, { backgroundColor: theme.colors.danger }]}
          accessibilityRole="button"
          accessibilityLabel="Retry syncing breeds"
        >
          <Text style={styles.retryText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View>
      {groupWarning && (
        <View
          style={[
            styles.banner,
            { backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warning },
          ]}
          accessibilityRole="alert"
        >
          <Ionicons name="warning-outline" size={16} color={theme.colors.warning} />
          <Text
            style={[styles.subtitle, { color: theme.colors.textPrimary, flex: 1 }]}
            numberOfLines={2}
          >
            {groupWarning}
          </Text>
        </View>
      )}
      <View style={[styles.statusStrip, { borderBottomColor: theme.colors.border }]}>
        <View style={styles.freshnessLeft}>
          <View style={[styles.dot, { backgroundColor: theme.colors.success }]} />
          <Text style={[styles.freshnessText, { color: theme.colors.textSecondary }]} numberOfLines={1}>
            {relativeTime}
          </Text>
        </View>
        <Text style={[styles.freshnessText, { color: theme.colors.textMuted }]} numberOfLines={1}>
          {cacheSummary}
          {thumbSummary}
        </Text>
      </View>
    </View>
  );
});

SyncStatusBanner.displayName = 'SyncStatusBanner';

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  textWrap: {
    flex: 1,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 11,
    marginTop: 2,
  },
  retryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  statusStrip: {
    alignItems: 'flex-start',
    gap: 3,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  freshnessLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  freshnessText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
