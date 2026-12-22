import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BreedSummary } from '../api/types';
import { useAppTheme } from '../constants/theme';
import { formatTitleCase } from '../utils/formatters';
import { CachedImage } from './CachedImage';

interface BreedRowProps {
  breed: BreedSummary;
  onPress: (breedId: string, breedName: string) => void;
}

export const BreedRow: React.FC<BreedRowProps> = React.memo(({ breed, onPress }) => {
  const theme = useAppTheme();

  const coatLabel = [
    breed.coatLength ? formatTitleCase(breed.coatLength) : null,
    breed.coatType ? formatTitleCase(breed.coatType) : null,
  ]
    .filter(Boolean)
    .join(' / ');

  const sizeLabel =
    breed.sizeBand === 'unknown' ? null : formatTitleCase(breed.sizeBand);

  return (
    <Pressable
      onPress={() => onPress(breed.id, breed.name)}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${breed.name}, ${breed.groupName}, ${breed.weightLabel}`}
    >
      <View style={styles.thumbWrap}>
        <CachedImage
          remoteUrl={breed.thumbUrl}
          variant="thumb"
          recyclingKey={breed.id}
          style={styles.thumb}
          accessibilityLabel={`${breed.name} thumbnail`}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={[styles.name, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            {breed.name}
          </Text>
          {breed.hypoallergenic === true && (
            <View style={[styles.hypoBadge, { backgroundColor: theme.colors.successSoft }]}>
              <Text style={[styles.hypoText, { color: theme.colors.success }]}>Hypo</Text>
            </View>
          )}
        </View>

        <Text style={[styles.metaLine, { color: theme.colors.textSecondary }]} numberOfLines={1}>
          {[sizeLabel, breed.weightLabel, coatLabel || null, breed.lifeSpanLabel]
            .filter(Boolean)
            .join(' • ')}
        </Text>

        {breed.temperamentPreview.length > 0 && (
          <View style={styles.tagsRow}>
            {breed.temperamentPreview.slice(0, 3).map((tag) => (
              <View
                key={tag}
                style={[styles.tagChip, { backgroundColor: theme.colors.badgeBg }]}
              >
                <Text style={[styles.tagText, { color: theme.colors.badgeText }]} numberOfLines={1}>
                  {formatTitleCase(tag)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
});

BreedRow.displayName = 'BreedRow';

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 12,
    marginVertical: 4,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  thumbWrap: {
    width: 64,
    height: 64,
    borderRadius: 10,
    overflow: 'hidden',
  },
  thumb: {
    width: 64,
    height: 64,
  },
  content: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  hypoBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  hypoText: {
    fontSize: 10,
    fontWeight: '700',
  },
  metaLine: {
    fontSize: 12,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  tagChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    maxWidth: '100%',
  },
  tagText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
