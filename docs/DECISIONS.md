# Technical Decisions & Rationale

## 1. Payload Richness vs. Row Count in List Virtualization (Critical Trade-Off)
With 283 breeds, raw row count alone is modest compared to 10,000-row feeds. However, each Dog API v2 breed record is **payload-rich**: it contains a long prose description, 5+ external reference URLs, origin metadata, coat color arrays, 11 numeric traits, temperament tags, and up to 10 image objects in the captured dataset each carrying 4 URLs and attribution metadata (~3–5 KB per record, ~1.2 MB across 283 records). Passing full `BreedDetail` objects into list rows or Zustand selectors causes unnecessary serialization overhead, memory pressure during scroll recycling, and wasted re-renders.

**Decision:** Split the domain model at the SQLite query boundary into:
- **`BreedSummary`** (lightweight flat projection: `id`, `name`, `groupId`, `groupName`, `sizeBand`, `coatLength`, `coatType`, `hypoallergenic`, `thumbUrl`, `lifeSpanLabel`, `weightLabel`, 3-tag `temperamentPreview`, `temperamentTags`, filterable numeric scores, and precomputed `searchText`).
- **`BreedDetail`** (full record with `description`, `sources`, `origin`, `recognizedBy`, and normalized `breed_images` loaded lazily when opening `BreedDetailScreen`).

Combined with `@shopify/flash-list` v2 (`getItemType` distinguishing `'header'` vs `'breed'`, `drawDistance={100}`, `React.memo` on `BreedRow`, and `recyclingKey` on `expo-image`), list memory stays low and cell recycling avoids layout thrash.

---

## 2. State Management: Zustand (Normalized Maps)
**Options considered:** Zustand, Redux Toolkit, Jotai, Context + `useReducer`.

**Decision:** **Zustand** with normalized entity dictionaries (`breedsById`, `breedIds`, `groupsById`, `groupIds`) plus scalar filter, sync, `storageError`, `groupWarning`, and `thumbWarming` state.
- **Why:** Atomic selectors (`useBreedStore((s) => s.filters.searchQuery)`) ensure typing in the search bar or incrementing thumbnail warming progress does not re-render unrelated banners or detail screens. Compared to Redux Toolkit, Zustand requires minimal boilerplate; compared to Context + `useReducer`, it avoids full-subtree re-renders when `syncMeta` ticks on each of the 6 fetched pages.

---

## 3. Local Persistence & Startup Recovery: `expo-sqlite` (WAL Mode)
**Options considered:** `expo-sqlite`, WatermelonDB, AsyncStorage.

**Decision:** **`expo-sqlite`** with a normalized relational schema (`groups`, `breeds`, `breed_images`, `cached_images`, `sync_metadata`) and `PRAGMA journal_mode = WAL`.
- **Why over AsyncStorage:** Storing 283 rich breed records + 9 images each as a single JSON blob in AsyncStorage hits Android's CursorWindow limits (~2 MB per row) and forces full JSON parse/stringify on every incremental page update. SQLite reads `BreedSummary` rows directly into memory in milliseconds and commits each API page inside an exclusive transaction (`withExclusiveTransactionAsync`).
- **Why over WatermelonDB:** WatermelonDB adds decorator/model boilerplate and native JSI build constraints across Expo SDK upgrades, whereas `expo-sqlite` ships first-party with Expo SDK 58 and supports WAL transactions, `PRAGMA table_info` migrations, and prepared statements out of the box.
- **Startup Failure Recovery:** `getDatabase()` clears `dbPromise = null` on failure so retries never stay stuck on a rejected promise, optional `getCacheStats()` failures are isolated from catalog hydration, and `runBootstrapAndSync` surfaces `storageError` with a **Retry Storage** CTA.

---

## 4. API & Sync Integrity: Completeness Verification, Reconciliation & Group Fallback
**Decision:** Custom paginated sync orchestrator (`syncEngine`) paired with **TanStack React Query** for single-breed detail enrichment (`useBreedDetail`).
- **6-Page Verification:** Fetches `/api/v2/groups` once (falling back to cached SQLite group labels if `/groups` fails so the 283-breed catalog is never blocked), fetches page 1 to discover `meta.pagination.last` (`6` pages at `page[size]=48`), and fetches pages 2–6 with bounded concurrency (2 requests at a time).
- **No False Success:** `fetchAllBreedsPaginated` verifies `pagesSucceeded.size === totalPages`, `droppedCount === 0`, `!cancelled`, and `received === uniqueBreedIds.size && uniqueBreedIds.size === totalRecords` (catching duplicate IDs across pages or empty pages). `lastSyncedAt` advances and `reconcileRemovedBreeds()` prunes retired breeds **only** on a verified complete run. The API omits the last-page pointer on the terminal page. We accept this when the page matches the expected end and reject conflicting counts, page numbers and next pointers.
- **Interrupted Refresh Recovery:** If the app terminates mid-sync (`status: 'syncing'`), `hydrateFromLocalCache()` converts the stale `'syncing'` status to `'partial'`/`'error'` on startup, `SyncStatusBanner` always gives offline mode precedence over `'syncing'`, and reconnecting within the freshness window repairs the interrupted sync.

---

## 5. Single-Owner Image Caching & Upgrade Policy
The captured records include up to 10 images with `thumb`, `medium`, `large`, and `url` variants. Caching all `large` images for 2,354 recorded images would consume hundreds of megabytes.

**Decision:** Bounded **50 MB** disk LRU cache (`imageCacheService`) backed by `expo-file-system` + SQLite `cached_images`, acting as the **sole disk cache owner** (`expo-image` uses `cachePolicy="memory"` / `"none"`):
1. **Strict Cap & Concurrency Serialization:** Downloads exceeding `maxBytes` are rejected and deleted **before** eviction; admissions and evictions run sequentially through `enqueueAdmission` so concurrent downloads cannot over-commit budget.
2. **Full-Catalog Thumbnail Warming:** List rows use `thumb` (~15–30 KB each; all 283 fit in ~7 MB). `warmRemainingThumbnails()` queues all uncached thumbnails within 92% of the budget and resumes automatically on reconnect, separating catalog readiness from thumbnail availability (`thumbWarming` indicator).
3. **Detail Upgrade:** Detail Hero upgrades to `medium` (instant local `thumb` placeholder); Gallery Swipe upgrades to `large`. Priority-weighted LRU eviction evicts `url`/`large` before `medium` and retains `thumb` longest.

---

## 6. Messy Source Data Normalization
Inspecting all 283 live Dog API v2 records revealed concrete data inconsistencies handled explicitly in `src/api/mappers.ts` and `src/utils/filtering.ts`:
- **`"wire"` coat mismatch:** The API places `"wire"` in `coat.type` (alongside `short`/`medium`/`long` in `coat.length`) rather than `coat.length`. Our `"Wire"` coat filter matches `coatType === 'wire' || coatLength === 'wire'`.
- **Nullable `hypoallergenic`:** Absent or invalid `hypoallergenic` values remain `null` through SQLite and UI (`"Not specified"`), appearing under `"Any"` and neither explicit `"Yes"` nor `"No"`.
- **Missing heights (6 breeds):** Breeds like *Brussels Griffon*, *Bull Terrier*, and *Bavarian Mountain Scent Hound* return `{}` for `male_height`/`female_height`, whereas `male_weight`/`female_weight` are populated across all 283 breeds. Size bands (`Small < 10 kg`, `Medium 10–24 kg`, `Large 25–44 kg`, `Giant >= 45 kg`) are derived from weight midpoints.
- **Missing traits & origins:** *Bavarian Mountain Scent Hound* returns `{}` for `traits`, `coat`, and `origin`. All numeric traits and origin fields are typed `number | null` / `string | null` (no `any`), and `TraitsTab` displays a non-crashing informational banner when trait scores are missing.
- **Null image attributions:** 61 gallery images have `attribution.author === null`. `GalleryTab` falls back to `"Not credited"` while still surfacing `license` and `source` links.

---

## 7. Navigation: Expo Router (`src/app/`)
Migrated from bare `@react-navigation/native-stack` to **Expo Router** (`src/app/_layout.tsx`, `src/app/index.tsx`, `src/app/breed/[id].tsx`) with `experiments.typedRoutes: true` so both the job specification ("React Navigation or Expo Router. Type-safe navigation") and repository instructions (`AGENTS.md` Expo Router mandate) are satisfied.

---

## 8. Search, filters and bundle size

Only the query text is debounced. Group, coat, size, temperament and score changes take effect immediately. The list filters every available summary before FlashList decides which rows to mount. Active temperament choices remain visible even when newly fetched pages change the top 18 tags.

The app imports Ionicons directly to avoid bundling unrelated icon families. See [the performance report](PERFORMANCE.md) for measurements after adopting Expo Router.

## 9. Physical-device tuning

Two repeated 18-swipe runs for each variant favored disabling thumbnail memory caching. Re-enabling it raised post-scroll PSS to 190–193 MiB. Reducing FlashList draw distance from 400 to 100 produced the lowest average post-scroll PSS in these runs, with similar frame throughput. The smaller window may show placeholders on faster flings. A 16-bit thumbnail decode experiment also raised memory use and was discarded. See [measurements](PERFORMANCE.md).

Gallery rendering starts with one slide, renders at most two items per batch and uses a three-viewport window. This limits initial requests for expensive variants. The active photo still gets the large variant. The gallery remains above the memory target on the test phone.
