import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { BreedDetail } from '../api/types';
import { useAppTheme } from '../constants/theme';
import { formatRange, formatSizeBandLabel, formatTitleCase } from '../utils/formatters';

interface OverviewTabProps {
  breed: BreedDetail;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ breed }) => {
  const theme = useAppTheme();

  const originParts = [breed.origin.country, breed.origin.region, breed.origin.era].filter(
    (part): part is string => Boolean(part)
  );

  const coatSummary = [
    breed.coat.length ? `${formatTitleCase(breed.coat.length)} length` : null,
    breed.coat.type ? `${formatTitleCase(breed.coat.type)} coat` : null,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <View style={styles.container}>
      {/* Description */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
          About the Breed
        </Text>
        <Text style={[styles.description, { color: theme.colors.textSecondary }]}>
          {breed.description ?? 'No breed description was provided by the source database.'}
        </Text>
      </View>

      {/* Vitals & Dimensions */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
          Vitals & Physical Profile
        </Text>

        <View style={styles.statsGrid}>
          <StatItem
            label="Life Span"
            value={formatRange(breed.life.min, breed.life.max, 'years')}
          />
          <StatItem label="Size Band" value={formatSizeBandLabel(breed.sizeBand)} />
          <StatItem
            label="Male Weight"
            value={formatRange(breed.maleWeight.min, breed.maleWeight.max, 'kg')}
          />
          <StatItem
            label="Female Weight"
            value={formatRange(breed.femaleWeight.min, breed.femaleWeight.max, 'kg')}
          />
          <StatItem
            label="Male Height"
            value={formatRange(breed.maleHeight.min, breed.maleHeight.max, 'cm')}
          />
          <StatItem
            label="Female Height"
            value={formatRange(breed.femaleHeight.min, breed.femaleHeight.max, 'cm')}
          />
        </View>
      </View>

      {/* Origin */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>Origin</Text>
        {originParts.length > 0 ? (
          <View style={styles.kvList}>
            <KeyValueRow label="Country" value={breed.origin.country ?? 'Not specified'} />
            <KeyValueRow label="Region" value={breed.origin.region ?? 'Not specified'} />
            <KeyValueRow label="Era" value={breed.origin.era ?? 'Not specified'} />
          </View>
        ) : (
          <Text style={[styles.mutedNote, { color: theme.colors.textMuted }]}>
            Origin details not recorded for this breed.
          </Text>
        )}
      </View>

      {/* Coat & Colors */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
          Coat & Appearance
        </Text>
        <KeyValueRow label="Coat" value={coatSummary || 'Not specified'} />
        <KeyValueRow
          label="Hypoallergenic"
          value={
            breed.hypoallergenic === true
              ? 'Yes'
              : breed.hypoallergenic === false
                ? 'No'
                : 'Not specified'
          }
        />
        {breed.coat.colors.length > 0 && (
          <View style={styles.chipWrap}>
            {breed.coat.colors.map((color) => (
              <View
                key={color}
                style={[styles.chip, { backgroundColor: theme.colors.badgeBg }]}
              >
                <Text style={[styles.chipText, { color: theme.colors.badgeText }]}>
                  {formatTitleCase(color)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Other Names */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
          Also Known As
        </Text>
        {breed.otherNames.length > 0 ? (
          <View style={styles.chipWrap}>
            {breed.otherNames.map((alias) => (
              <View
                key={alias}
                style={[styles.chip, { backgroundColor: theme.colors.primarySoft }]}
              >
                <Text style={[styles.chipText, { color: theme.colors.primary }]}>
                  {alias}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.mutedNote, { color: theme.colors.textMuted }]}>
            No alternate names recorded.
          </Text>
        )}
      </View>

      {/* Recognizing Kennel Clubs */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
      >
        <Text style={[styles.sectionHeading, { color: theme.colors.textPrimary }]}>
          Recognizing Kennel Clubs
        </Text>
        {breed.recognizedBy.length > 0 ? (
          <View style={styles.chipWrap}>
            {breed.recognizedBy.map((club) => (
              <View
                key={club}
                style={[styles.chip, { backgroundColor: theme.colors.successSoft }]}
              >
                <Text style={[styles.chipText, { color: theme.colors.success }]}>{club}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={[styles.mutedNote, { color: theme.colors.textMuted }]}>
            No kennel club recognitions listed.
          </Text>
        )}
      </View>
    </View>
  );
};

const StatItem: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const theme = useAppTheme();
  return (
    <View style={[styles.statBox, { backgroundColor: theme.colors.background }]}>
      <Text style={[styles.statLabel, { color: theme.colors.textMuted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: theme.colors.textPrimary }]}>{value}</Text>
    </View>
  );
};

const KeyValueRow: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const theme = useAppTheme();
  return (
    <View style={styles.kvRow}>
      <Text style={[styles.kvLabel, { color: theme.colors.textMuted }]}>{label}</Text>
      <Text style={[styles.kvValue, { color: theme.colors.textPrimary }]}>{value}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: 12,
    padding: 14,
    paddingBottom: 32,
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
  description: {
    fontSize: 14,
    lineHeight: 21,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statBox: {
    width: '48%',
    padding: 10,
    borderRadius: 10,
    gap: 3,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  kvList: {
    gap: 6,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  kvLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  kvValue: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'right',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  mutedNote: {
    fontSize: 13,
    fontStyle: 'italic',
  },
});
