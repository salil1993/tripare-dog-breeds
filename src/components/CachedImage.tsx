import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, ImageContentFit } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { ImageVariant } from '../api/types';
import { useAppTheme } from '../constants/theme';
import { imageCacheService } from '../services/imageCache';
import { useBreedStore } from '../store/useBreedStore';

interface CachedImageProps {
  remoteUrl: string | null;
  placeholderUrl?: string | null;
  thumbnailUrl?: string | null;
  variant: ImageVariant;
  recyclingKey?: string;
  style?: StyleProp<ViewStyle>;
  contentFit?: ImageContentFit;
  accessibilityLabel?: string;
  onResolvedSource?: (info: { sourceType: 'disk' | 'network' | 'placeholder' }) => void;
}

export const CachedImage: React.FC<CachedImageProps> = React.memo(
  ({
    remoteUrl,
    placeholderUrl,
    thumbnailUrl,
    variant,
    recyclingKey,
    style,
    contentFit = 'cover',
    accessibilityLabel,
    onResolvedSource,
  }) => {
    const theme = useAppTheme();
    const isOnline = useBreedStore((s) => s.isOnline);
    const [resolvedUri, setResolvedUri] = useState<string | null>(null);
    const [resolvedPlaceholder, setResolvedPlaceholder] = useState<string | null>(null);
    const [cachePolicy, setCachePolicy] = useState<'memory' | 'none'>('memory');
    const [failed, setFailed] = useState(false);

    useEffect(() => {
      let active = true;
      setFailed(false);
      setResolvedUri(null);
      setResolvedPlaceholder(null);
      setCachePolicy('memory');

      if (!remoteUrl) {
        onResolvedSource?.({ sourceType: 'placeholder' });
        return;
      }

      const resolve = async () => {
        // 1. Check single disk LRU cache owner for target variant
        const localTarget = await imageCacheService.getCachedUri(remoteUrl);
        if (!active) return;
        if (localTarget) {
          setResolvedUri(localTarget);
          setCachePolicy('memory');
          onResolvedSource?.({ sourceType: 'disk' });
          return;
        }

        // 2. If upgrading (e.g., thumb -> medium -> large), show local cached placeholder
        for (const fallback of [placeholderUrl, thumbnailUrl]) {
          if (!fallback || fallback === remoteUrl) continue;
          const localPlaceholder = await imageCacheService.getCachedUri(fallback);
          if (!active) return;
          if (localPlaceholder) {
            setResolvedPlaceholder(localPlaceholder);
            if (!isOnline) {
              setResolvedUri(localPlaceholder);
              onResolvedSource?.({ sourceType: 'disk' });
              return;
            }
            break;
          }
        }

        // 3. Download once through imageCacheService so all disk bytes stay under SQLite budget
        if (isOnline) {
          const downloaded = await imageCacheService.ensureCached(remoteUrl, variant);
          if (!active) return;
          if (downloaded) {
            setResolvedUri(downloaded);
            setCachePolicy('memory');
            onResolvedSource?.({ sourceType: 'disk' });
          } else {
            // Rejected by disk budget (e.g. oversized file): stream without writing a second disk cache
            setResolvedUri(remoteUrl);
            setCachePolicy('none');
            onResolvedSource?.({ sourceType: 'network' });
          }
        } else {
          onResolvedSource?.({ sourceType: 'placeholder' });
        }
      };

      void resolve();
      return () => {
        active = false;
      };
    }, [remoteUrl, placeholderUrl, thumbnailUrl, variant, isOnline, onResolvedSource]);

    const displayUri = resolvedUri ?? resolvedPlaceholder;

    if (!displayUri || failed) {
      return (
        <View
          style={[
            styles.placeholder,
            { backgroundColor: theme.colors.surfaceMuted },
            style,
          ]}
          accessibilityLabel={accessibilityLabel}
        >
          <Ionicons name="paw-outline" size={24} color={theme.colors.textMuted} />
        </View>
      );
    }

    return (
      <View style={[styles.wrapper, { backgroundColor: theme.colors.surfaceMuted }, style]}>
        <Image
          source={{ uri: displayUri }}
          placeholder={resolvedPlaceholder ? { uri: resolvedPlaceholder } : undefined}
          placeholderContentFit={contentFit}
          recyclingKey={recyclingKey}
          contentFit={contentFit}
          transition={variant === 'thumb' ? 0 : 150}
          cachePolicy={variant === 'thumb' ? 'none' : cachePolicy}
          style={styles.image}
          accessibilityLabel={accessibilityLabel}
          onError={() => setFailed(true)}
        />
      </View>
    );
  }
);

CachedImage.displayName = 'CachedImage';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
