import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useCallback, useRef, useState } from 'react';
import {
  FlatList,
  Linking,
  ListRenderItem,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { BreedImage } from '../api/types';
import { useAppTheme } from '../constants/theme';
import { CachedImage } from './CachedImage';

interface GalleryTabProps {
  breedName: string;
  images: readonly BreedImage[];
}

export const selectSlideSource = (item: BreedImage, distance: number) => {
  if (distance === 0 && item.large) return { uri: item.large, variant: 'large' } as const;
  if (distance <= 1 && item.medium) return { uri: item.medium, variant: 'medium' } as const;
  if (distance === 0 && item.url) return { uri: item.url, variant: 'url' } as const;
  return { uri: item.thumb, variant: 'thumb' } as const;
};

export const GalleryTab: React.FC<GalleryTabProps> = ({ breedName, images }) => {
  const theme = useAppTheme();
  const { width } = useWindowDimensions();
  const slideWidth = Math.max(280, width - 28);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<FlatList<BreedImage>>(null);

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      const nextIndex = Math.round(offsetX / slideWidth);
      const clamped = Math.max(0, Math.min(images.length - 1, nextIndex));
      setActiveIndex(clamped);
    },
    [images.length, slideWidth]
  );

  const jumpToIndex = useCallback((index: number) => {
    setActiveIndex(index);
    listRef.current?.scrollToIndex({ index, animated: true });
  }, []);

  const openUrl = useCallback((url: string | null) => {
    if (!url) return;
    void Linking.openURL(url).catch(() => undefined);
  }, []);

  const renderSlide: ListRenderItem<BreedImage> = useCallback(
    ({ item, index }) => {
      const source = selectSlideSource(item, Math.abs(index - activeIndex));

      return (
        <View style={{ width: slideWidth }}>
          <View
            style={[
              styles.slideImageWrap,
              {
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: theme.colors.border,
              },
            ]}
          >
            <CachedImage
              remoteUrl={source.uri}
              placeholderUrl={source.variant === 'large' ? item.medium : null}
              thumbnailUrl={item.thumb}
              variant={source.variant}
              recyclingKey={item.id}
              style={styles.slideImage}
              contentFit="cover"
              accessibilityLabel={`${breedName} photo ${index + 1} of ${images.length}`}
            />
            <View style={styles.counterPill}>
              <Text style={styles.counterText}>
                {index + 1} / {images.length}
              </Text>
            </View>
          </View>
        </View>
      );
    },
    [activeIndex, breedName, images.length, slideWidth, theme.colors.border, theme.colors.surfaceMuted]
  );

  if (images.length === 0) {
    return (
      <View style={styles.emptyWrap}>
        <Ionicons name="images-outline" size={40} color={theme.colors.textMuted} />
        <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
          No gallery photos available for {breedName}.
        </Text>
      </View>
    );
  }

  const activeImage = images[activeIndex] ?? images[0];
  const attribution = activeImage?.attribution;

  return (
    <View style={styles.container}>
      <FlatList
        ref={listRef}
        data={images as BreedImage[]}
        horizontal
        pagingEnabled
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        extraData={activeIndex}
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        renderItem={renderSlide}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        getItemLayout={(_data, index) => ({
          length: slideWidth,
          offset: slideWidth * index,
          index,
        })}
      />

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.thumbStrip}
        >
          {images.map((img, idx) => {
            const isActive = idx === activeIndex;
            return (
              <Pressable
                key={img.id}
                onPress={() => jumpToIndex(idx)}
                style={[
                  styles.thumbItem,
                  {
                    borderColor: isActive ? theme.colors.primary : theme.colors.border,
                    borderWidth: isActive ? 2 : 1,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`View photo ${idx + 1}`}
              >
                <CachedImage
                  remoteUrl={img.thumb ?? img.medium ?? img.url}
                  variant="thumb"
                  recyclingKey={`thumb-${img.id}`}
                  style={styles.thumbImage}
                />
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Image Attribution Card (Author, License, Source) */}
      {attribution && (
        <View
          style={[
            styles.attrCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          <View style={styles.attrHeader}>
            <Ionicons name="information-circle-outline" size={18} color={theme.colors.primary} />
            <Text style={[styles.attrTitle, { color: theme.colors.textPrimary }]}>
              Image Attribution
            </Text>
          </View>

          <View style={styles.attrRow}>
            <Text style={[styles.attrLabel, { color: theme.colors.textMuted }]}>Author</Text>
            <Text
              style={[styles.attrValue, { color: theme.colors.textPrimary }]}
              numberOfLines={2}
              ellipsizeMode="tail"
            >
              {attribution.author ?? 'Not credited'}
            </Text>
          </View>

          <View style={styles.attrRow}>
            <Text style={[styles.attrLabel, { color: theme.colors.textMuted }]}>License</Text>
            {attribution.licenseUrl ? (
              <Pressable onPress={() => openUrl(attribution.licenseUrl)}>
                <Text style={[styles.attrLink, { color: theme.colors.primary }]}>
                  {attribution.license ?? 'View License'} ↗
                </Text>
              </Pressable>
            ) : (
              <Text style={[styles.attrValue, { color: theme.colors.textPrimary }]}>
                {attribution.license ?? 'Not specified'}
              </Text>
            )}
          </View>

          <View style={styles.attrRow}>
            <Text style={[styles.attrLabel, { color: theme.colors.textMuted }]}>Source</Text>
            {attribution.sourceUrl ? (
              <Pressable onPress={() => openUrl(attribution.sourceUrl)}>
                <Text style={[styles.attrLink, { color: theme.colors.primary }]}>
                  {(attribution.source ?? 'Source').replace(/_/g, ' ')} ↗
                </Text>
              </Pressable>
            ) : (
              <Text style={[styles.attrValue, { color: theme.colors.textPrimary }]}>
                {(attribution.source ?? 'Not specified').replace(/_/g, ' ')}
              </Text>
            )}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 32,
    gap: 12,
  },
  slideImageWrap: {
    height: 215,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  slideImage: {
    width: '100%',
    height: '100%',
  },
  counterPill: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(0,0,0,0.68)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  thumbStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  thumbItem: {
    width: 56,
    height: 56,
    borderRadius: 10,
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  attrCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  attrHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  attrTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  attrRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  attrLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  attrValue: {
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  attrLink: {
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
  },
});
