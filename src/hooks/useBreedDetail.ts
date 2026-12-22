import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { breedRepository } from '../db/breedRepository';
import { syncEngine } from '../services/syncEngine';
import { useBreedStore } from '../store/useBreedStore';

export const useBreedDetail = (breedId: string) => {
  const queryClient = useQueryClient();
  const online = useBreedStore((state) => state.isOnline);
  const local = useQuery({
    queryKey: ['breed-detail', breedId],
    queryFn: () => breedRepository.getBreedDetailById(breedId),
    networkMode: 'always',
    gcTime: 5 * 60 * 1000,
  });

  // Keep the cached result visible if enrichment fails or returns the wrong breed.
  const refresh = useQuery({
    queryKey: ['breed-refresh', breedId],
    enabled: online && local.isFetched && Boolean(breedId),
    queryFn: async ({ signal }) => {
      const fresh = await syncEngine.refreshBreedDetail(breedId, signal);
      queryClient.setQueryData(['breed-detail', breedId], fresh);
      return fresh.updatedAt;
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
  });

  const { refetch } = refresh;
  const refreshFromApi = useCallback(async () => {
    if (online) await refetch();
  }, [online, refetch]);

  return {
    data: local.data,
    isLoading: local.isLoading || (!local.data && refresh.isFetching),
    isEnriching: refresh.isFetching,
    refreshFailed: refresh.isError,
    refreshFromApi,
    refetch: online ? refreshFromApi : local.refetch,
  };
};
