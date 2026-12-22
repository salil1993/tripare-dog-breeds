import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BreedGroup,
  CoatLengthFilter,
  SizeBand,
  TraitThresholdFilter,
} from '../api/types';
import { useAppTheme } from '../constants/theme';
import { useBreedStore } from '../store/useBreedStore';
import { formatTitleCase } from '../utils/formatters';

interface FilterModalProps {
  visible: boolean;
  groups: readonly BreedGroup[];
  popularTemperaments: readonly string[];
  filteredCount: number;
  onClose: () => void;
}

const SIZE_OPTIONS: { value: Exclude<SizeBand, 'unknown'>; label: string }[] = [
  { value: 'small', label: 'Small (<10 kg)' },
  { value: 'medium', label: 'Medium (10–24 kg)' },
  { value: 'large', label: 'Large (25–44 kg)' },
  { value: 'giant', label: 'Giant (45+ kg)' },
];

const COAT_OPTIONS: { value: CoatLengthFilter; label: string }[] = [
  { value: 'short', label: 'Short' },
  { value: 'medium', label: 'Medium' },
  { value: 'long', label: 'Long' },
  { value: 'wire', label: 'Wire' },
];

const TRAIT_OPTIONS: { key: TraitThresholdFilter['trait']; label: string }[] = [
  { key: 'good_with_children', label: 'Good with Children' },
  { key: 'good_with_dogs', label: 'Good with Dogs' },
  { key: 'good_with_strangers', label: 'Good with Strangers' },
  { key: 'apartment_friendly', label: 'Apartment Friendly' },
  { key: 'trainability', label: 'Trainability' },
  { key: 'energy', label: 'Energy Level' },
];

const THRESHOLD_SCORES = [3, 4, 5] as const;

export const FilterModal: React.FC<FilterModalProps> = ({
  visible,
  groups,
  popularTemperaments,
  filteredCount,
  onClose,
}) => {
  const theme = useAppTheme();
  const filters = useBreedStore((s) => s.filters);
  const toggleGroupFilter = useBreedStore((s) => s.toggleGroupFilter);
  const toggleSizeBandFilter = useBreedStore((s) => s.toggleSizeBandFilter);
  const toggleCoatFilter = useBreedStore((s) => s.toggleCoatFilter);
  const setHypoallergenicFilter = useBreedStore((s) => s.setHypoallergenicFilter);
  const toggleTemperamentFilter = useBreedStore((s) => s.toggleTemperamentFilter);
  const setTraitThreshold = useBreedStore((s) => s.setTraitThreshold);
  const clearFilters = useBreedStore((s) => s.clearFilters);

  const sortedGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
          <Text style={[styles.headerTitle, { color: theme.colors.textPrimary }]}>
            Filter Breeds
          </Text>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close filters"
          >
            <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Breed Groups */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Breed Group
          </Text>
          <View style={styles.chipGrid}>
            {sortedGroups.map((group) => {
              const selected = filters.groupIds.includes(group.id);
              return (
                <Pressable
                  key={group.id}
                  onPress={() => toggleGroupFilter(group.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? theme.colors.chipSelectedBg
                        : theme.colors.chipBg,
                    },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? theme.colors.chipSelectedText
                          : theme.colors.textPrimary,
                      },
                    ]}
                  >
                    {group.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Size Band */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Size Band
          </Text>
          <View style={styles.chipGrid}>
            {SIZE_OPTIONS.map((opt) => {
              const selected = filters.sizeBands.includes(opt.value);
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => toggleSizeBandFilter(opt.value)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? theme.colors.chipSelectedBg
                        : theme.colors.chipBg,
                    },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? theme.colors.chipSelectedText
                          : theme.colors.textPrimary,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Coat Length / Type */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Coat Length & Texture
          </Text>
          <View style={styles.chipGrid}>
            {COAT_OPTIONS.map((opt) => {
              const selected = filters.coatLengths.includes(opt.value);
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => toggleCoatFilter(opt.value)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? theme.colors.chipSelectedBg
                        : theme.colors.chipBg,
                    },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? theme.colors.chipSelectedText
                          : theme.colors.textPrimary,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Hypoallergenic */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Hypoallergenic
          </Text>
          <View style={styles.chipGrid}>
            {(['any', 'yes', 'no'] as const).map((option) => {
              const selected = filters.hypoallergenic === option;
              const label = option === 'any' ? 'Any' : option === 'yes' ? 'Yes' : 'No';
              return (
                <Pressable
                  key={option}
                  onPress={() => setHypoallergenicFilter(option)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? theme.colors.chipSelectedBg
                        : theme.colors.chipBg,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      {
                        color: selected
                          ? theme.colors.chipSelectedText
                          : theme.colors.textPrimary,
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Temperament Tags */}
          {popularTemperaments.length > 0 && (
            <>
              <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
                Temperament
              </Text>
              <View style={styles.chipGrid}>
                {popularTemperaments.map((tag) => {
                  const selected = filters.temperaments.includes(tag);
                  return (
                    <Pressable
                      key={tag}
                      onPress={() => toggleTemperamentFilter(tag)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: selected
                            ? theme.colors.chipSelectedBg
                            : theme.colors.chipBg,
                        },
                      ]}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          {
                            color: selected
                              ? theme.colors.chipSelectedText
                              : theme.colors.textPrimary,
                          },
                        ]}
                      >
                        {formatTitleCase(tag)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {/* Trait Thresholds */}
          <Text style={[styles.sectionTitle, { color: theme.colors.textPrimary }]}>
            Minimum Trait Scores (1–5 Scale)
          </Text>
          <View style={styles.traitList}>
            {TRAIT_OPTIONS.map((trait) => {
              const current = filters.traitThresholds.find((t) => t.trait === trait.key);
              return (
                <View
                  key={trait.key}
                  style={[
                    styles.traitRow,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.traitLabel, { color: theme.colors.textPrimary }]}>
                    {trait.label}
                  </Text>
                  <View style={styles.scoreButtons}>
                    {THRESHOLD_SCORES.map((score) => {
                      const active = current?.minScore === score;
                      return (
                        <Pressable
                          key={score}
                          onPress={() =>
                            setTraitThreshold(trait.key, active ? null : score)
                          }
                          style={[
                            styles.scoreBtn,
                            {
                              backgroundColor: active
                                ? theme.colors.primary
                                : theme.colors.chipBg,
                            },
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${trait.label} minimum ${score} out of 5`}
                        >
                          <Text
                            style={[
                              styles.scoreBtnText,
                              {
                                color: active
                                  ? theme.colors.primaryText
                                  : theme.colors.textPrimary,
                              },
                            ]}
                          >
                            {score === 5 ? '5' : `${score}+`}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: theme.colors.surface,
              borderTopColor: theme.colors.border,
            },
          ]}
        >
          <Pressable
            onPress={clearFilters}
            style={[styles.resetBtn, { borderColor: theme.colors.border }]}
            accessibilityRole="button"
          >
            <Text style={[styles.resetText, { color: theme.colors.textPrimary }]}>
              Reset All
            </Text>
          </Pressable>
          <Pressable
            onPress={onClose}
            style={[styles.applyBtn, { backgroundColor: theme.colors.primary }]}
            accessibilityRole="button"
          >
            <Text style={[styles.applyText, { color: theme.colors.primaryText }]}>
              Show {filteredCount} {filteredCount === 1 ? 'Breed' : 'Breeds'}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 10,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  traitList: {
    gap: 8,
  },
  traitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  traitLabel: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  scoreButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  scoreBtn: {
    minWidth: 38,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  scoreBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    padding: 14,
    gap: 10,
    borderTopWidth: 1,
  },
  resetBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontSize: 15,
    fontWeight: '600',
  },
  applyBtn: {
    flex: 2,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
