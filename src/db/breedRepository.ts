import {
  BreedCoat,
  BreedDetail,
  BreedGroup,
  BreedImage,
  BreedOrigin,
  BreedSource,
  BreedSummary,
  BreedTraits,
  ImageAttribution,
  NumericRange,
  SizeBand,
  SyncMetadata,
  SyncStatus,
} from '../api/types';
import { queueWrite, writeTransaction } from './writeQueue';
import { getDatabase } from './database';

interface GroupRow {
  id: string;
  name: string;
  breed_ids_json: string;
}

interface BreedSummaryRow {
  id: string;
  name: string;
  group_id: string;
  group_name: string;
  size_band: string;
  avg_weight_kg: number | null;
  coat_length: string | null;
  coat_type: string | null;
  hypoallergenic: number | null;
  thumb_url: string | null;
  medium_url: string | null;
  life_span_label: string;
  weight_label: string;
  temperament_preview_json: string;
  temperament_tags_json: string;
  good_with_children: number | null;
  good_with_dogs: number | null;
  good_with_strangers: number | null;
  energy: number | null;
  apartment_friendly: number | null;
  trainability: number | null;
  search_text: string;
}

interface BreedDetailRow extends BreedSummaryRow {
  detail_json: string;
  updated_at: number;
}

interface BreedImageRow {
  id: string;
  breed_id: string;
  sort_order: number;
  url: string | null;
  thumb: string | null;
  medium: string | null;
  large: string | null;
  attribution_json: string;
}

interface SyncMetadataRow {
  last_synced_at: number | null;
  status: string;
  total_expected: number;
  total_synced: number;
  pages_fetched: number;
  total_pages: number;
  last_error: string | null;
}

interface DetailBlob {
  description: string | null;
  life: NumericRange;
  maleWeight: NumericRange;
  femaleWeight: NumericRange;
  maleHeight: NumericRange;
  femaleHeight: NumericRange;
  origin: BreedOrigin;
  coat: BreedCoat;
  traits: BreedTraits;
  otherNames: string[];
  recognizedBy: string[];
  sources: BreedSource[];
}

const safeJsonParse = <T>(raw: string, fallback: T): T => {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const toSizeBand = (raw: string): SizeBand => {
  if (raw === 'small' || raw === 'medium' || raw === 'large' || raw === 'giant') {
    return raw;
  }
  return 'unknown';
};

const toSyncStatus = (raw: string): SyncStatus => {
  if (raw === 'idle' || raw === 'syncing' || raw === 'success' || raw === 'partial' || raw === 'error') {
    return raw;
  }
  return 'idle';
};

const decodeHypoallergenic = (raw: number | null): boolean | null => {
  if (raw === 1) return true;
  if (raw === 0) return false;
  return null;
};

const encodeHypoallergenic = (val: boolean | null): number | null => {
  if (val === true) return 1;
  if (val === false) return 0;
  return null;
};

const mapSummaryRow = (row: BreedSummaryRow): BreedSummary => {
  const preview = safeJsonParse<string[]>(row.temperament_preview_json, []);
  const parsedTags = safeJsonParse<string[]>(row.temperament_tags_json, []);
  const temperamentTags =
    (parsedTags.length > 0 ? parsedTags : preview).map((t) => t.toLowerCase());

  return {
    id: row.id,
    name: row.name,
    groupId: row.group_id,
    groupName: row.group_name,
    sizeBand: toSizeBand(row.size_band),
    avgWeightKg: row.avg_weight_kg,
    coatLength: row.coat_length,
    coatType: row.coat_type,
    hypoallergenic: decodeHypoallergenic(row.hypoallergenic),
    thumbUrl: row.thumb_url,
    mediumUrl: row.medium_url,
    lifeSpanLabel: row.life_span_label,
    weightLabel: row.weight_label,
    temperamentPreview: preview,
    temperamentTags,
    goodWithChildren: row.good_with_children,
    goodWithDogs: row.good_with_dogs,
    goodWithStrangers: row.good_with_strangers,
    energy: row.energy,
    apartmentFriendly: row.apartment_friendly,
    trainability: row.trainability,
    searchText: row.search_text,
  };
};

export const breedRepository = {
  async upsertGroups(groups: readonly BreedGroup[]): Promise<void> {
    if (groups.length === 0) return;
    const db = await getDatabase();
    await writeTransaction(db, async (txn) => {
      const stmt = await txn.prepareAsync(
        `INSERT INTO groups (id, name, breed_ids_json) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, breed_ids_json = excluded.breed_ids_json`
      );
      try {
        for (const group of groups) {
          await stmt.executeAsync([group.id, group.name, JSON.stringify(group.breedIds)]);
          await txn.runAsync('UPDATE breeds SET group_name = ? WHERE group_id = ? AND group_name <> ?',
            [group.name, group.id, group.name]);
        }
      } finally {
        await stmt.finalizeAsync();
      }
    });
  },

  async upsertBreedsBatch(
    breeds: readonly BreedDetail[],
    options: { insertOnly?: boolean } = {}
  ): Promise<void> {
    if (breeds.length === 0) return;
    const db = await getDatabase();
    await writeTransaction(db, async (txn) => {
      const breedStmt = await txn.prepareAsync(`
        INSERT INTO breeds (
          id, name, group_id, group_name, size_band, avg_weight_kg,
          coat_length, coat_type, hypoallergenic, thumb_url, medium_url,
          life_span_label, weight_label, temperament_preview_json, temperament_tags_json,
          good_with_children, good_with_dogs, good_with_strangers,
          energy, apartment_friendly, trainability, search_text,
          detail_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          group_id = excluded.group_id,
          group_name = excluded.group_name,
          size_band = excluded.size_band,
          avg_weight_kg = excluded.avg_weight_kg,
          coat_length = excluded.coat_length,
          coat_type = excluded.coat_type,
          hypoallergenic = excluded.hypoallergenic,
          thumb_url = excluded.thumb_url,
          medium_url = excluded.medium_url,
          life_span_label = excluded.life_span_label,
          weight_label = excluded.weight_label,
          temperament_preview_json = excluded.temperament_preview_json,
          temperament_tags_json = excluded.temperament_tags_json,
          good_with_children = excluded.good_with_children,
          good_with_dogs = excluded.good_with_dogs,
          good_with_strangers = excluded.good_with_strangers,
          energy = excluded.energy,
          apartment_friendly = excluded.apartment_friendly,
          trainability = excluded.trainability,
          search_text = excluded.search_text,
          detail_json = excluded.detail_json,
          updated_at = excluded.updated_at
      `);

      const deleteImgStmt = await txn.prepareAsync('DELETE FROM breed_images WHERE breed_id = ?');
      const insertImgStmt = await txn.prepareAsync(`
        INSERT INTO breed_images (id, breed_id, sort_order, url, thumb, medium, large, attribution_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      try {
        for (const breed of breeds) {
          if (options.insertOnly) {
            const existing = await txn.getFirstAsync('SELECT id FROM breeds WHERE id = ?', [breed.id]);
            if (existing) continue;
          }
          const detailBlob: DetailBlob = {
            description: breed.description,
            life: breed.life,
            maleWeight: breed.maleWeight,
            femaleWeight: breed.femaleWeight,
            maleHeight: breed.maleHeight,
            femaleHeight: breed.femaleHeight,
            origin: breed.origin,
            coat: breed.coat,
            traits: breed.traits,
            otherNames: breed.otherNames,
            recognizedBy: breed.recognizedBy,
            sources: breed.sources,
          };

          await breedStmt.executeAsync([
            breed.id,
            breed.name,
            breed.groupId,
            breed.groupName,
            breed.sizeBand,
            breed.avgWeightKg,
            breed.coatLength,
            breed.coatType,
            encodeHypoallergenic(breed.hypoallergenic),
            breed.thumbUrl,
            breed.mediumUrl,
            breed.lifeSpanLabel,
            breed.weightLabel,
            JSON.stringify(breed.temperamentPreview),
            JSON.stringify(breed.temperamentTags),
            breed.goodWithChildren,
            breed.goodWithDogs,
            breed.goodWithStrangers,
            breed.energy,
            breed.apartmentFriendly,
            breed.trainability,
            breed.searchText,
            JSON.stringify(detailBlob),
            breed.updatedAt,
          ]);

          await deleteImgStmt.executeAsync([breed.id]);
          for (let idx = 0; idx < breed.images.length; idx++) {
            const img = breed.images[idx];
            if (!img) continue;
            await insertImgStmt.executeAsync([
              img.id,
              breed.id,
              idx,
              img.url,
              img.thumb,
              img.medium,
              img.large,
              JSON.stringify(img.attribution),
            ]);
          }
        }
      } finally {
        await breedStmt.finalizeAsync();
        await deleteImgStmt.finalizeAsync();
        await insertImgStmt.finalizeAsync();
      }
    });
  },

  /**
   * Removes retired/deleted breeds that are no longer in the verified full API response.
   * Must ONLY be invoked after a verified complete sync.
   */
  async reconcileRemovedBreeds(validIds: ReadonlySet<string>): Promise<number> {
    if (validIds.size === 0) return 0;
    const db = await getDatabase();
    const existingRows = await db.getAllAsync<{ id: string }>('SELECT id FROM breeds');
    const toDelete = existingRows.filter((r) => !validIds.has(r.id)).map((r) => r.id);
    if (toDelete.length === 0) return 0;

    await writeTransaction(db, async (txn) => {
      const stmt = await txn.prepareAsync('DELETE FROM breeds WHERE id = ?');
      try {
        for (const id of toDelete) {
          await stmt.executeAsync([id]);
        }
      } finally {
        await stmt.finalizeAsync();
      }
    });

    return toDelete.length;
  },

  async getAllGroups(): Promise<BreedGroup[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<GroupRow>('SELECT id, name, breed_ids_json FROM groups ORDER BY name ASC');
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      breedIds: safeJsonParse<string[]>(row.breed_ids_json, []),
    }));
  },

  async getAllBreedSummaries(): Promise<BreedSummary[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<BreedSummaryRow>(`
      SELECT
        id, name, group_id, group_name, size_band, avg_weight_kg,
        coat_length, coat_type, hypoallergenic, thumb_url, medium_url,
        life_span_label, weight_label, temperament_preview_json, temperament_tags_json,
        good_with_children, good_with_dogs, good_with_strangers,
        energy, apartment_friendly, trainability, search_text
      FROM breeds
      ORDER BY name ASC
    `);
    return rows.map(mapSummaryRow);
  },

  async getBreedDetailById(breedId: string): Promise<BreedDetail | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<BreedDetailRow>(
      `SELECT
        id, name, group_id, group_name, size_band, avg_weight_kg,
        coat_length, coat_type, hypoallergenic, thumb_url, medium_url,
        life_span_label, weight_label, temperament_preview_json, temperament_tags_json,
        good_with_children, good_with_dogs, good_with_strangers,
        energy, apartment_friendly, trainability, search_text,
        detail_json, updated_at
      FROM breeds WHERE id = ?`,
      [breedId]
    );
    if (!row) return null;

    const imageRows = await db.getAllAsync<BreedImageRow>(
      `SELECT id, breed_id, sort_order, url, thumb, medium, large, attribution_json
       FROM breed_images WHERE breed_id = ? ORDER BY sort_order ASC`,
      [breedId]
    );

    const images: BreedImage[] = imageRows.map((img) => ({
      id: img.id,
      url: img.url,
      thumb: img.thumb,
      medium: img.medium,
      large: img.large,
      attribution: safeJsonParse<ImageAttribution>(img.attribution_json, {
        author: null,
        license: null,
        licenseUrl: null,
        source: null,
        sourceUrl: null,
      }),
    }));

    const summary = mapSummaryRow(row);
    const detail = safeJsonParse<DetailBlob>(row.detail_json, {
      description: null,
      life: { min: null, max: null },
      maleWeight: { min: null, max: null },
      femaleWeight: { min: null, max: null },
      maleHeight: { min: null, max: null },
      femaleHeight: { min: null, max: null },
      origin: { era: null, region: null, country: null },
      coat: { type: summary.coatType, length: summary.coatLength, colors: [] },
      traits: {
        energy: summary.energy,
        barking: null,
        drooling: null,
        grooming: null,
        shedding: null,
        trainability: summary.trainability,
        goodWithDogs: summary.goodWithDogs,
        exerciseMinutes: null,
        apartmentFriendly: summary.apartmentFriendly,
        goodWithChildren: summary.goodWithChildren,
        goodWithStrangers: summary.goodWithStrangers,
        temperament: summary.temperamentPreview,
      },
      otherNames: [],
      recognizedBy: [],
      sources: [],
    });

    return {
      ...summary,
      ...detail,
      images,
      updatedAt: row.updated_at,
    };
  },

  async getAllThumbnailUrls(): Promise<string[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ thumb_url: string }>(
      `SELECT DISTINCT thumb_url FROM breeds WHERE thumb_url IS NOT NULL AND thumb_url != '' ORDER BY name ASC`
    );
    return rows.map((r) => r.thumb_url);
  },

  async getUncachedThumbnailUrls(): Promise<string[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<{ thumb_url: string }>(`
      SELECT DISTINCT b.thumb_url
      FROM breeds b
      LEFT JOIN cached_images c ON c.url = b.thumb_url
      WHERE b.thumb_url IS NOT NULL AND b.thumb_url != '' AND c.url IS NULL
      ORDER BY b.name ASC
    `);
    return rows.map((r) => r.thumb_url);
  },

  async getSyncMetadata(): Promise<SyncMetadata> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<SyncMetadataRow>(
      `SELECT last_synced_at, status, total_expected, total_synced, pages_fetched, total_pages, last_error
       FROM sync_metadata WHERE id = 1`
    );
    if (!row) {
      return {
        lastSyncedAt: null,
        status: 'idle',
        totalExpected: 283,
        totalSynced: 0,
        pagesFetched: 0,
        totalPages: 6,
        lastError: null,
      };
    }
    return {
      lastSyncedAt: row.last_synced_at,
      status: toSyncStatus(row.status),
      totalExpected: row.total_expected,
      totalSynced: row.total_synced,
      pagesFetched: row.pages_fetched,
      totalPages: row.total_pages,
      lastError: row.last_error,
    };
  },

  async saveSyncMetadata(meta: SyncMetadata): Promise<void> {
    const db = await getDatabase();
    await queueWrite(() => db.runAsync(
      `UPDATE sync_metadata
       SET last_synced_at = ?, status = ?, total_expected = ?, total_synced = ?,
           pages_fetched = ?, total_pages = ?, last_error = ?
       WHERE id = 1`,
      [
        meta.lastSyncedAt,
        meta.status,
        meta.totalExpected,
        meta.totalSynced,
        meta.pagesFetched,
        meta.totalPages,
        meta.lastError,
      ]
    ));
  },

  async getBreedCount(): Promise<number> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM breeds');
    return row?.count ?? 0;
  },
};
