import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BreedDetail } from '../api/types';
import { useAppTheme } from '../constants/theme';
import { formatTitleCase } from '../utils/formatters';
import { TraitScaleRow } from './TraitScaleRow';

interface TraitsTabProps {
  breed: BreedDetail;
}

export const TraitsTab: React.FC<TraitsTabProps> = ({ breed }) => {
  const theme = useAppTheme();
  const { traits } = breed;

  const hasAnyNumericTrait =
    traits.energy !== null ||
    traits.barking !== null ||
    traits.drooling !== null ||
    traits.grooming !== null ||
    traits.shedding !== null ||
    traits.trainability !== null ||
    traits.goodWithDogs !== null ||
    traits.exerciseMinutes !== null ||
    traits.apartmentFriendly !== null ||
    traits.goodWithChildren !== null ||
    traits.goodWithStrangers !== null;

  return (
    <View style={styles.container}>
      {/* Temperament Tags */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
          Temperament
        </Text>
        {traits.temperament.length > 0 ? (
          <View style={styles.tagsWrap}>
            {traits.temperament.map((tag) => (
              <View
                key={tag}
                style={[styles.tagChip, { backgroundColor: theme.colors.primarySoft }]}
              >
                <Text style={[styles.tagText, { color: theme.colors.primary }]}>
                  {formatTitleCase(tag)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.emptyNote, { color: theme.colors.textMuted }]}>
            Temperament tags were not provided for this breed.
          </Text>
        )}
      </View>

      {/* All 11 Numeric Traits */}
      <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
        Behavioral & Care Profile (11 Traits)
      </Text>

      {!hasAnyNumericTrait && (
        <View
          style={[
            styles.warningBox,
            { backgroundColor: theme.colors.warningSoft, borderColor: theme.colors.warning },
          ]}
        >
          <Text style={[styles.warningText, { color: theme.colors.textPrimary }]}>
            Numeric trait scores are missing from the source API for {breed.name}. Showing
            unrecorded indicators below.
          </Text>
        </View>
      )}

      <View style={styles.traitsStack}>
        <TraitScaleRow
          label="Exercise Needs"
          description="Recommended daily physical activity"
          value={traits.exerciseMinutes}
          kind="minutes"
        />
        <TraitScaleRow
          label="Energy Level"
          description="Activity drive and stamina"
          value={traits.energy}
        />
        <TraitScaleRow
          label="Trainability"
          description="Responsiveness to obedience training"
          value={traits.trainability}
        />
        <TraitScaleRow
          label="Apartment Friendly"
          description="Adaptability to smaller living spaces"
          value={traits.apartmentFriendly}
        />
        <TraitScaleRow
          label="Good with Children"
          description="Patience and gentleness around kids"
          value={traits.goodWithChildren}
        />
        <TraitScaleRow
          label="Good with Dogs"
          description="Sociability with other canines"
          value={traits.goodWithDogs}
        />
        <TraitScaleRow
          label="Good with Strangers"
          description="Openness toward unfamiliar guests"
          value={traits.goodWithStrangers}
        />
        <TraitScaleRow
          label="Barking Tendency"
          description="Vocalization frequency (5 = very vocal)"
          value={traits.barking}
          invertTone
        />
        <TraitScaleRow
          label="Grooming Needs"
          description="Brushing and coat maintenance effort"
          value={traits.grooming}
          invertTone
        />
        <TraitScaleRow
          label="Shedding Level"
          description="Seasonal and daily hair shedding"
          value={traits.shedding}
          invertTone
        />
        <TraitScaleRow
          label="Drooling Level"
          description="Salivation tendency (5 = heavy)"
          value={traits.drooling}
          invertTone
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
  },
  sectionCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  sectionHeading: {
    fontSize: 16,
    fontWeight: '700',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tagChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
  },
  tagText: {
    fontSize: 13,
    fontWeight: '600',
  },
  emptyNote: {
    fontSize: 13,
    fontStyle: 'italic',
  },
  warningBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  warningText: {
    fontSize: 13,
    lineHeight: 18,
  },
  traitsStack: {
    gap: 10,
  },
});
