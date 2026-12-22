import { fireEvent, render } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { SyncStatusBanner } from '../components/SyncStatusBanner';
import { TraitScaleRow } from '../components/TraitScaleRow';
import { useBreedStore } from '../store/useBreedStore';

describe('Core UI components', () => {
  it('renders 5-point and minutes visual trait scales and handles null values', async () => {
    const { getByText } = await render(
      <>
        <TraitScaleRow label="Energy Level" description="Activity drive" value={4} />
        <TraitScaleRow
          label="Exercise Needs"
          description="Daily exercise"
          value={60}
          kind="minutes"
        />
        <TraitScaleRow label="Drooling" description="Salivation" value={null} />
      </>
    );

    expect(getByText('4 / 5')).toBeTruthy();
    expect(getByText('60 min/day')).toBeTruthy();
    expect(getByText('N/A')).toBeTruthy();
  });

  it('gives offline mode precedence over stale syncing state', async () => {
    useBreedStore.setState({
      isOnline: false,
      breedIds: ['b1', 'b2'],
      syncMeta: {
        lastSyncedAt: Date.now() - 60_000,
        status: 'syncing',
        totalExpected: 283,
        totalSynced: 2,
        pagesFetched: 1,
        totalPages: 6,
        lastError: null,
      },
    });

    const { getByText, queryByText } = await render(
      <SyncStatusBanner onRetrySync={jest.fn()} />
    );

    expect(getByText(/Offline mode — showing 2 cached breeds/)).toBeTruthy();
    expect(queryByText(/Connecting to Dog API/)).toBeNull();
  });

  it('displays partial sync error banner and triggers retry callback', async () => {
    useBreedStore.setState({
      isOnline: true,
      breedIds: ['b1', 'b2'],
      syncMeta: {
        lastSyncedAt: Date.now() - 120_000,
        status: 'partial',
        totalExpected: 283,
        totalSynced: 144,
        pagesFetched: 3,
        totalPages: 6,
        lastError: 'Page 4 timed out',
      },
    });

    const onRetry = jest.fn();
    const { getByText } = await render(<SyncStatusBanner onRetrySync={onRetry} />);

    expect(getByText(/Partial sync \(144\/283 breeds\)/)).toBeTruthy();
    await fireEvent.press(getByText('Retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('catches child render errors in ErrorBoundary and recovers on Try Again', async () => {
    const Thrower: React.FC<{ shouldThrow: boolean }> = ({ shouldThrow }) => {
      if (shouldThrow) throw new Error('Simulated crash');
      return <Text>Recovered cleanly</Text>;
    };

    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReset = jest.fn();
    const { getByText, rerender } = await render(
      <ErrorBoundary featureName="Breed Explorer" onReset={onReset}>
        <Thrower shouldThrow />
      </ErrorBoundary>
    );

    expect(getByText('Breed Explorer encountered an issue')).toBeTruthy();
    expect(getByText('Simulated crash')).toBeTruthy();

    await rerender(
      <ErrorBoundary featureName="Breed Explorer" onReset={onReset}>
        <Thrower shouldThrow={false} />
      </ErrorBoundary>
    );
    await fireEvent.press(getByText('Try Again'));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(getByText('Recovered cleanly')).toBeTruthy();
    spy.mockRestore();
  });
});
