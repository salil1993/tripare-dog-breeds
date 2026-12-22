import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAppTheme } from '../constants/theme';
import { useBreedStore } from '../store/useBreedStore';

interface SearchBarProps {
  activeFilterCount: number;
  onOpenFilters: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = React.memo(
  ({ activeFilterCount, onOpenFilters }) => {
    const theme = useAppTheme();
    const searchQuery = useBreedStore((s) => s.filters.searchQuery);
    const setSearchQuery = useBreedStore((s) => s.setSearchQuery);

    return (
      <View style={styles.container}>
        <View
          style={[
            styles.inputWrap,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={theme.colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search breeds or alternate names…"
            placeholderTextColor={theme.colors.textMuted}
            style={[styles.input, { color: theme.colors.textPrimary }]}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            clearButtonMode="never"
            accessibilityLabel="Search dog breeds"
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => setSearchQuery('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear search text"
            >
              <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={onOpenFilters}
          style={[
            styles.filterButton,
            {
              backgroundColor:
                activeFilterCount > 0 ? theme.colors.primary : theme.colors.surface,
              borderColor:
                activeFilterCount > 0 ? theme.colors.primary : theme.colors.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Open filters, ${activeFilterCount} active`}
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={activeFilterCount > 0 ? theme.colors.primaryText : theme.colors.textPrimary}
          />
          <Text
            style={[
              styles.filterLabel,
              {
                color:
                  activeFilterCount > 0 ? theme.colors.primaryText : theme.colors.textPrimary,
              },
            ]}
          >
            Filters
          </Text>
          {activeFilterCount > 0 && (
            <View
              style={[
                styles.badge,
                { backgroundColor: theme.isDark ? '#111315' : '#FFFFFF' },
              ]}
            >
              <Text style={[styles.badgeText, { color: theme.colors.primary }]}>
                {activeFilterCount}
              </Text>
            </View>
          )}
        </Pressable>
      </View>
    );
  }
);

SearchBar.displayName = 'SearchBar';

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    height: 44,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
