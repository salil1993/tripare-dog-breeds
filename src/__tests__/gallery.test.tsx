import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { CachedImage } from '../components/CachedImage';
import { selectSlideSource } from '../components/GalleryTab';
import { imageCacheService } from '../services/imageCache';
import { useBreedStore } from '../store/useBreedStore';

const photo = {
  id: 'photo', thumb: 'small', medium: 'medium', large: 'large', url: 'original',
  attribution: { author: null, license: null, licenseUrl: null, source: null, sourceUrl: null },
};

afterEach(() => {
  jest.restoreAllMocks();
  useBreedStore.setState({ isOnline: true });
});

it.each([[0, 'large'], [1, 'medium'], [2, 'small']] as const)(
  'selects the expected resolution at distance %i', (distance, uri) => {
    expect(selectSlideSource(photo, distance).uri).toBe(uri);
  }
);

it('can render a thumbnail when it is the only offline variant', async () => {
  useBreedStore.setState({ isOnline: false });
  const lookup = jest.spyOn(imageCacheService, 'getCachedUri')
    .mockImplementation(async (url) => url === 'small' ? 'file:///small.jpg' : null);
  const download = jest.spyOn(imageCacheService, 'ensureCached');
  const resolved = jest.fn();
  await render(<CachedImage variant="large" remoteUrl="large" placeholderUrl="medium"
    thumbnailUrl="small" onResolvedSource={resolved} />);
  await waitFor(() => expect(resolved).toHaveBeenCalledWith({ sourceType: 'disk' }));
  expect(lookup.mock.calls.map(([url]) => url)).toEqual(['large', 'medium', 'small']);
  expect(download).not.toHaveBeenCalled();
});
