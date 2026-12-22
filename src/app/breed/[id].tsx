import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { BreedDetailScreen } from '../../screens/BreedDetailScreen';

export default function BreedDetailRoute() {
  const params = useLocalSearchParams<{ id?: string | string[]; name?: string | string[] }>();
  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const rawName = Array.isArray(params.name) ? params.name[0] : params.name;

  return (
    <BreedDetailScreen
      breedId={rawId ?? ''}
      breedName={rawName ?? 'Breed Details'}
    />
  );
}
