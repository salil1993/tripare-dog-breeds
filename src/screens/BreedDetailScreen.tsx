import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CachedImage } from '../components/CachedImage';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { GalleryTab } from '../components/GalleryTab';
import { OverviewTab } from '../components/OverviewTab';
import { TraitsTab } from '../components/TraitsTab';
import { useAppTheme } from '../constants/theme';
import { useBreedDetail } from '../hooks/useBreedDetail';
import { useBreedStore } from '../store/useBreedStore';
import { formatRelativeTime, formatTitleCase } from '../utils/formatters';

interface BreedDetailScreenProps {
  breedId: string;
  breedName: string;
}

type DetailTab = 'overview' | 'traits' | 'gallery';

export const BreedDetailScreen: React.FC<BreedDetailScreenProps> = ({
  breedId,
  breedName,
}) => {
  const theme = useAppTheme();
  const isOnline = useBreedStore((s) => s.isOnline);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');

  const { data: breed, isLoading, isEnriching, refreshFailed, refreshFromApi, refetch } =
    useBreedDetail(breedId);

  const headerOptions = {
    title: breed?.name ?? breedName,
    headerRight: () => (
      <Pressable
        onPress={() => void refreshFromApi()}
        disabled={!isOnline || isEnriching}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Refresh breed details"
      >
        {isEnriching ? (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        ) : (
          <Ionicons
            name="refresh-outline"
            size={20}
            color={isOnline ? theme.colors.primary : theme.colors.textMuted}
          />
        )}
      </Pressable>
    ),
  };

  if (isLoading && !breed) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Stack.Screen options={headerOptions} />
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={[styles.loadingText, { color: theme.colors.textSecondary }]}>
          Loading {breedName}…
        </Text>
      </View>
    );
  }

  if (!breed) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Stack.Screen options={headerOptions} />
        <Ionicons name="alert-circle-outline" size={40} color={theme.colors.danger} />
        <Text style={[styles.loadingText, { color: theme.colors.textPrimary }]}>
          {isOnline ? 'Unable to load breed details.' : 'Breed details unavailable offline.'}
        </Text>
        <Pressable
          onPress={() => void refetch()}
          style={[styles.retryBtn, { backgroundColor: theme.colors.primary }]}
        >
          <Text style={[styles.retryText, { color: theme.colors.primaryText }]}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  const heroImage = breed.images[0];
  const heroRemote = heroImage?.medium ?? heroImage?.large ?? heroImage?.url ?? breed.mediumUrl;
  const heroPlaceholder = heroImage?.thumb ?? breed.thumbUrl;

  return (
    <ErrorBoundary featureName="Breed Details" onReset={() => void refetch()}>
      <Stack.Screen options={headerOptions} />
      <ScrollView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
        stickyHeaderIndices={[1]}
        refreshControl={
          <RefreshControl
            refreshing={isEnriching}
            onRefresh={() => void refreshFromApi()}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary]}
          />
        }
      >
        {/* Hero Banner (index 0) */}
        <View style={styles.heroSection}>
          <View style={[styles.heroImageWrap, { backgroundColor: theme.colors.surfaceMuted }]}>
            <CachedImage
              remoteUrl={heroRemote}
              placeholderUrl={heroPlaceholder}
              variant="medium"
              recyclingKey={`hero-${breed.id}`}
              style={styles.heroImage}
              accessibilityLabel={`${breed.name} hero photo`}
            />
          </View>

          <View style={styles.heroMeta}>
            <View style={styles.badgesRow}>
              <View style={[styles.badge, { backgroundColor: theme.colors.primarySoft }]}>
                <Text style={[styles.badgeText, { color: theme.colors.primary }]}>
                  {breed.groupName}
                </Text>
              </View>
              {breed.sizeBand !== 'unknown' && (
                <View style={[styles.badge, { backgroundColor: theme.colors.badgeBg }]}>
                  <Text style={[styles.badgeText, { color: theme.colors.badgeText }]}>
                    {formatTitleCase(breed.sizeBand)}
                  </Text>
                </View>
              )}
              {breed.hypoallergenic === true && (
                <View style={[styles.badge, { backgroundColor: theme.colors.successSoft }]}>
                  <Text style={[styles.badgeText, { color: theme.colors.success }]}>
                    Hypoallergenic
                  </Text>
                </View>
              )}
            </View>
            <Text style={[styles.freshText, { color: theme.colors.textMuted }]}>
              {!isOnline ? 'Offline cache' : isEnriching ? 'Refreshing' :
                refreshFailed ? 'Refresh failed · Pull to retry' : 'Cached'} • {formatRelativeTime(breed.updatedAt)}
            </Text>
          </View>
        </View>

        {/* Sticky Segmented Tabs (index 1) */}
        <View>
          <View
            style={[
              styles.tabBar,
              {
                backgroundColor: theme.colors.surface,
                borderTopColor: theme.colors.border,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            {(['overview', 'traits', 'gallery'] as const).map((tab) => {
              const active = activeTab === tab;
              const title =
                tab === 'gallery'
                  ? `Gallery (${breed.images.length})`
                  : formatTitleCase(tab);
              return (
                <Pressable
                  key={tab}
                  onPress={() => setActiveTab(tab)}
                  style={[
                    styles.tabButton,
                    active && {
                      borderBottomColor: theme.colors.primary,
                      borderBottomWidth: 2.5,
                    },
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.tabLabel,
                      {
                        color: active ? theme.colors.primary : theme.colors.textSecondary,
                      },
                    ]}
                  >
                    {title}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Tab Content (index 2) */}
        <View>
          {activeTab === 'overview' && <OverviewTab breed={breed} />}
          {activeTab === 'traits' && <TraitsTab breed={breed} />}
          {activeTab === 'gallery' && (
            <GalleryTab breedName={breed.name} images={breed.images} />
          )}
        </View>
      </ScrollView>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '600',
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  retryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  heroSection: {
    paddingBottom: 12,
  },
  heroImageWrap: {
    width: '100%',
    height: 230,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroMeta: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 6,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  freshText: {
    fontSize: 11,
    fontWeight: '500',
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 1,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 2.5,
    borderBottomColor: 'transparent',
  },
  tabLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
});
