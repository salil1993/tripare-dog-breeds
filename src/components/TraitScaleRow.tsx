import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../constants/theme';

interface TraitScaleRowProps {
  label: string;
  description: string;
  value: number | null;
  kind?: 'fivePoint' | 'minutes';
  invertTone?: boolean;
}

export const TraitScaleRow: React.FC<TraitScaleRowProps> = React.memo(
  ({ label, description, value, kind = 'fivePoint', invertTone = false }) => {
    const theme = useAppTheme();

    const getToneColor = (score: number): string => {
      if (kind === 'minutes') return theme.colors.primary;
      const effective = invertTone ? 6 - score : score;
      if (effective >= 4) return theme.colors.success;
      if (effective === 3) return theme.colors.primary;
      return theme.colors.warning;
    };

    if (kind === 'minutes') {
      const ratio = value !== null ? Math.min(1, Math.max(0.08, value / 120)) : 0;
      return (
        <View
          style={[
            styles.card,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
          accessibilityLabel={`${label}: ${value !== null ? `${value} minutes per day` : 'Not recorded'}`}
        >
          <View style={styles.headerRow}>
            <View style={styles.labelWrap}>
              <Text style={[styles.label, { color: theme.colors.textPrimary }]}>{label}</Text>
              <Text style={[styles.desc, { color: theme.colors.textMuted }]}>{description}</Text>
            </View>
            <Text style={[styles.valueText, { color: theme.colors.primary }]}>
              {value !== null ? `${value} min/day` : 'N/A'}
            </Text>
          </View>
          <View style={[styles.track, { backgroundColor: theme.colors.surfaceMuted }]}>
            {value !== null && (
              <View
                style={[
                  styles.fillBar,
                  { width: `${Math.round(ratio * 100)}%`, backgroundColor: theme.colors.primary },
                ]}
              />
            )}
          </View>
          <View style={styles.minuteScaleLabels}>
            <Text style={[styles.scaleTick, { color: theme.colors.textMuted }]}>20 min</Text>
            <Text style={[styles.scaleTick, { color: theme.colors.textMuted }]}>60 min</Text>
            <Text style={[styles.scaleTick, { color: theme.colors.textMuted }]}>120 min</Text>
          </View>
        </View>
      );
    }

    const segments = [1, 2, 3, 4, 5];
    const activeColor = value !== null ? getToneColor(value) : theme.colors.surfaceMuted;

    return (
      <View
        style={[
          styles.card,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
        ]}
        accessibilityLabel={`${label}: ${value !== null ? `${value} out of 5` : 'Not recorded'}`}
      >
        <View style={styles.headerRow}>
          <View style={styles.labelWrap}>
            <Text style={[styles.label, { color: theme.colors.textPrimary }]}>{label}</Text>
            <Text style={[styles.desc, { color: theme.colors.textMuted }]}>{description}</Text>
          </View>
          <Text
            style={[
              styles.valueText,
              { color: value !== null ? activeColor : theme.colors.textMuted },
            ]}
          >
            {value !== null ? `${value} / 5` : 'N/A'}
          </Text>
        </View>

        <View style={styles.segmentsRow}>
          {segments.map((step) => {
            const filled = value !== null && step <= value;
            return (
              <View
                key={step}
                style={[
                  styles.segment,
                  {
                    backgroundColor: filled ? activeColor : theme.colors.surfaceMuted,
                  },
                ]}
              />
            );
          })}
        </View>
      </View>
    );
  }
);

TraitScaleRow.displayName = 'TraitScaleRow';

const styles = StyleSheet.create({
  card: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  labelWrap: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
  },
  desc: {
    fontSize: 11,
    marginTop: 1,
  },
  valueText: {
    fontSize: 13,
    fontWeight: '800',
  },
  segmentsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 8,
    borderRadius: 4,
  },
  track: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  fillBar: {
    height: '100%',
    borderRadius: 5,
  },
  minuteScaleLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  scaleTick: {
    fontSize: 10,
    fontWeight: '500',
  },
});
