import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList, ListRenderItem } from '@shopify/flash-list';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BreedRow } from '../components/BreedRow';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { FilterModal } from '../components/FilterModal';
import { SearchBar } from '../components/SearchBar';
import { SyncStatusBanner } from '../components/SyncStatusBanner';
import { useAppTheme } from '../constants/theme';
import { useBootstrapRecovery } from '../hooks/BootstrapContext';
import { useFilteredBreeds } from '../hooks/useFilteredBreeds';
import { noteListScroll } from '../services/imageCache';
import { syncEngine } from '../services/syncEngine';
import { ThemePreference, useBreedStore } from '../store/useBreedStore';
import { BreedListItem } from '../utils/filtering';
// SORT-3a: use this import instead ->  import { BreedListItem, SortOrder } from '../utils/filtering';
import { formatTitleCase } from '../utils/formatters';

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  system: 'light',
  light: 'dark',
  dark: 'system',
};

const THEME_ICON: Record<ThemePreference, keyof typeof Ionicons.glyphMap> = {
  system: 'contrast-outline',
  light: 'sunny-outline',
  dark: 'moon-outline',
};

export const BreedListScreen: React.FC = () => {
  const theme = useAppTheme();
  const { retryBootstrap } = useBootstrapRecovery();
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // SORT-3b: uncomment
  // const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  const hydrated = useBreedStore((s) => s.hydrated);
  const storageError = useBreedStore((s) => s.storageError);
  const syncStatus = useBreedStore((s) => s.syncMeta.status);
  const themePreference = useBreedStore((s) => s.themePreference);
  const setThemePreference = useBreedStore((s) => s.setThemePreference);
  const filters = useBreedStore((s) => s.filters);
  const groupsById = useBreedStore((s) => s.groupsById);
  const toggleGroupFilter = useBreedStore((s) => s.toggleGroupFilter);
  const toggleSizeBandFilter = useBreedStore((s) => s.toggleSizeBandFilter);
  const toggleCoatFilter = useBreedStore((s) => s.toggleCoatFilter);
  const setHypoallergenicFilter = useBreedStore((s) => s.setHypoallergenicFilter);
  const toggleTemperamentFilter = useBreedStore((s) => s.toggleTemperamentFilter);
  const setTraitThreshold = useBreedStore((s) => s.setTraitThreshold);
  const clearFilters = useBreedStore((s) => s.clearFilters);

  const {
    items,
    filteredCount,
    totalCount,
    activeFilterCount,
    groups,
    popularTemperaments,
  } = useFilteredBreeds(/* SORT-3c: sortOrder */);

  const stickyHeaderIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i]?.type === 'header') indices.push(i);
    }
    return indices;
  }, [items]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await syncEngine.syncAll({ force: true });
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const handleRetrySync = useCallback(() => {
    if (storageError) {
      retryBootstrap();
      return;
    }
    void syncEngine.syncAll({ force: true });
  }, [retryBootstrap, storageError]);

  const handleSelectBreed = useCallback((breedId: string, breedName: string) => {
    router.push({
      pathname: '/breed/[id]',
      params: { id: breedId, name: breedName },
    });
  }, []);

  const renderItem: ListRenderItem<BreedListItem> = useCallback(
    ({ item }) => {
      if (item.type === 'header') {
        return (
          <View
            style={[
              styles.sectionHeader,
              {
                backgroundColor: theme.colors.background,
                borderBottomColor: theme.colors.border,
              },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
              {item.groupName}
            </Text>
            <View style={[styles.countPill, { backgroundColor: theme.colors.badgeBg }]}>
              <Text style={[styles.countText, { color: theme.colors.badgeText }]}>
                {item.count}
              </Text>
            </View>
          </View>
        );
      }

      return <BreedRow breed={item.breed} onPress={handleSelectBreed} />;
    },
    [handleSelectBreed, theme]
  );

  const keyExtractor = useCallback((item: BreedListItem) => item.id, []);
  const getItemType = useCallback((item: BreedListItem) => item.type, []);

  const renderEmptyState = () => {
    if (storageError) {
      return (
        <View style={styles.emptyBox} accessibilityRole="alert">
          <Ionicons name="alert-circle-outline" size={44} color={theme.colors.danger} />
          <Text style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}>
            Local Storage Unavailable
          </Text>
          <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
            {storageError}
          </Text>
          <Pressable
            onPress={retryBootstrap}
            style={[styles.emptyBtn, { backgroundColor: theme.colors.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Retry storage initialization"
          >
            <Text style={[styles.emptyBtnText, { color: theme.colors.primaryText }]}>
              Retry Storage
            </Text>
          </Pressable>
        </View>
      );
    }

    if (!hydrated || (totalCount === 0 && syncStatus === 'syncing')) {
      return (
        <View style={styles.emptyBox}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}>
            Loading Dog Breeds…
          </Text>
          <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
            Fetching 283 breeds for offline-first browsing
          </Text>
        </View>
      );
    }

    if (totalCount === 0) {
      return (
        <View style={styles.emptyBox}>
          <Ionicons name="cloud-offline-outline" size={44} color={theme.colors.textMuted} />
          <Text style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}>
            No Cached Breeds Yet
          </Text>
          <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
            Connect to the internet and tap retry to download all 283 dog breeds.
          </Text>
          <Pressable
            onPress={handleRetrySync}
            style={[styles.emptyBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Text style={[styles.emptyBtnText, { color: theme.colors.primaryText }]}>
              Retry Sync
            </Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View style={styles.emptyBox}>
        <Ionicons name="search-outline" size={42} color={theme.colors.textMuted} />
        <Text style={[styles.emptyTitle, { color: theme.colors.textPrimary }]}>
          No matching breeds
        </Text>
        <Text style={[styles.emptySubtitle, { color: theme.colors.textSecondary }]}>
          Try relaxing your search query or clearing some active filters.
        </Text>
        {activeFilterCount > 0 && (
          <Pressable
            onPress={clearFilters}
            style={[styles.emptyBtn, { backgroundColor: theme.colors.primary }]}
          >
            <Text style={[styles.emptyBtnText, { color: theme.colors.primaryText }]}>
              Reset Filters
            </Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <ErrorBoundary featureName="Breed Explorer" onReset={handleRetrySync}>
      <SafeAreaView
        edges={['top', 'left', 'right']}
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <View style={styles.topHeader}>
          <View style={styles.titleBlock}>
            <Text style={[styles.screenTitle, { color: theme.colors.textPrimary }]}>
              Dog Breed Explorer
            </Text>
            <Text style={[styles.screenSubtitle, { color: theme.colors.textSecondary }]}>
              {totalCount > 0
                ? `Showing ${filteredCount} of ${totalCount} breeds`
                : storageError
                  ? 'Database recovery needed'
                  : 'Preparing catalog'}
            </Text>
          </View>

          <Pressable
            onPress={() => setThemePreference(NEXT_THEME[themePreference])}
            style={[
              styles.themeBtn,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Theme mode: ${themePreference}. Tap to switch.`}
          >
            <Ionicons
              name={THEME_ICON[themePreference]}
              size={18}
              color={theme.colors.textPrimary}
            />
            <Text style={[styles.themeBtnText, { color: theme.colors.textSecondary }]}>
              {formatTitleCase(themePreference)}
            </Text>
          </Pressable>
        </View>

        <SyncStatusBanner onRetrySync={handleRetrySync} />

        <SearchBar
          activeFilterCount={activeFilterCount}
          onOpenFilters={() => setFilterModalVisible(true)}
        />

        {/* SORT-3d: uncomment the A-Z / Z-A toggle
        <View style={{ paddingHorizontal: 12, paddingBottom: 6, flexDirection: 'row' }}>
          <Pressable
            onPress={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
            style={[
              styles.themeBtn,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Sort order: ${sortOrder === 'asc' ? 'A to Z' : 'Z to A'}. Tap to switch.`}
          >
            <Ionicons
              name={sortOrder === 'asc' ? 'arrow-down-outline' : 'arrow-up-outline'}
              size={16}
              color={theme.colors.textPrimary}
            />
            <Text style={[styles.themeBtnText, { color: theme.colors.textSecondary }]}>
              {sortOrder === 'asc' ? 'A–Z' : 'Z–A'}
            </Text>
          </Pressable>
        </View>
        */}

        {activeFilterCount > 0 && (
          <View style={styles.activeFiltersWrap}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.activeFiltersScroll}
            >
              {filters.groupIds.map((id) => (
                <Pressable
                  key={`g-${id}`}
                  onPress={() => toggleGroupFilter(id)}
                  style={[styles.activePill, { backgroundColor: theme.colors.primarySoft }]}
                >
                  <Text style={[styles.activePillText, { color: theme.colors.primary }]}>
                    {groupsById[id]?.name ?? 'Group'} ×
                  </Text>
                </Pressable>
              ))}
              {filters.sizeBands.map((band) => (
                <Pressable
                  key={`s-${band}`}
                  onPress={() => toggleSizeBandFilter(band)}
                  style={[styles.activePill, { backgroundColor: theme.colors.primarySoft }]}
                >
                  <Text style={[styles.activePillText, { color: theme.colors.primary }]}>
                    {formatTitleCase(band)} ×
                  </Text>
                </Pressable>
              ))}
              {filters.coatLengths.map((coat) => (
                <Pressable
                  key={`c-${coat}`}
                  onPress={() => toggleCoatFilter(coat)}
                  style={[styles.activePill, { backgroundColor: theme.colors.primarySoft }]}
                >
                  <Text style={[styles.activePillText, { color: theme.colors.primary }]}>
                    {formatTitleCase(coat)} Coat ×
                  </Text>
                </Pressable>
              ))}
              {filters.hypoallergenic !== 'any' && (
                <Pressable
                  onPress={() => setHypoallergenicFilter('any')}
                  style={[styles.activePill, { backgroundColor: theme.colors.primarySoft }]}
                >
                  <Text style={[styles.activePillText, { color: theme.colors.primary }]}>
                    Hypo: {formatTitleCase(filters.hypoallergenic)} ×
                  </Text>
                </Pressable>
              )}
              {filters.temperaments.map((tag) => (
                <Pressable
                  key={`temp-${tag}`}
                  onPress={() => toggleTemperamentFilter(tag)}
                  style={[styles.activePill, { backgroundColor: theme.colors.primarySoft }]}
                >
                  <Text style={[styles.activePillText, { color: theme.colors.primary }]}>
                    {formatTitleCase(tag)} ×
                  </Text>
                </Pressable>
              ))}
              {filters.traitThresholds.map((t) => (
                <Pressable
                  key={`t-${t.trait}`}
                  onPress={() => setTraitThreshold(t.trait, null)}
                  style={[styles.activePill, { backgroundColor: theme.colors.primarySoft }]}
                >
                  <Text style={[styles.activePillText, { color: theme.colors.primary }]}>
                    {formatTitleCase(t.trait)} {t.minScore}+ ×
                  </Text>
                </Pressable>
              ))}
              <Pressable
                onPress={clearFilters}
                style={[styles.activePill, { backgroundColor: theme.colors.surfaceMuted }]}
              >
                <Text style={[styles.activePillText, { color: theme.colors.textSecondary }]}>
                  Clear All
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        )}

        <View style={styles.listContainer}>
          <FlashList
            data={items}
            renderItem={renderItem}
            keyExtractor={keyExtractor}
            getItemType={getItemType}
            stickyHeaderIndices={stickyHeaderIndices}
            drawDistance={100}
            onScrollBeginDrag={noteListScroll}
            onScroll={noteListScroll}
            extraData={theme.isDark}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.primary}
                colors={[theme.colors.primary]}
              />
            }
            ListEmptyComponent={renderEmptyState()}
          />
        </View>

        <FilterModal
          visible={filterModalVisible}
          groups={groups}
          popularTemperaments={popularTemperaments}
          filteredCount={filteredCount}
          onClose={() => setFilterModalVisible(false)}
        />
      </SafeAreaView>
    </ErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 6,
  },
  titleBlock: {
    flex: 1,
  },
  screenTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  screenSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  themeBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  activeFiltersWrap: {
    paddingBottom: 4,
  },
  activeFiltersScroll: {
    paddingHorizontal: 12,
    gap: 6,
  },
  activePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
  },
  activePillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listContainer: {
    flex: 1,
  },
  listContent: {
    paddingBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  countPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countText: {
    fontSize: 11,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 64,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyBtn: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  emptyBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
