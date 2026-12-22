# Architecture Overview

Dog Breed Explorer is built with an **offline-first, normalized local-database architecture** so all 283 dog breeds remain browsable, searchable, and filterable even with flaky or completely absent network connectivity.

## High-Level Data Flow

```mermaid
flowchart LR
    API["Dog API v2<br/>/groups, /breeds (6 pages), /breeds/:id"] -->|"Retry + Exponential Backoff<br/>(Bounded Concurrency)"| Mappers["Type Guards & Normalizer<br/>(src/api/mappers.ts)"]
    Mappers -->|"Per-Page Exclusive Txn"| SQLite[("expo-sqlite (WAL)<br/>groups, breeds, breed_images,<br/>cached_images, sync_metadata")]
    SQLite -->|"Cold-Start Hydration +<br/>Interrupted-Sync Recovery"| Zustand["Zustand Store<br/>(Normalized Maps + Filters)"]
    SQLite -->|"Detail Read +<br/>Background Enrichment"| RQ["React Query<br/>(useBreedDetail)"]
    Zustand -->|"Debounced Search +<br/>Multi-Select Grouping"| FlashList["FlashList v2<br/>(283 Grouped Rows)"]
    RQ --> Details["Breed Detail Screen<br/>(Overview | Traits | Gallery)"]
    Images["Image CDN<br/>(thumb / medium / large)"] -->|"Serialized 50 MB LRU Cache<br/>(Single Disk Owner)"| ImgCache["ImageCacheService<br/>(expo-file-system + SQLite)"]
    ImgCache --> FlashList
    ImgCache --> Details
```

## Layer Responsibilities

### 1. Network & Resilience (`src/api/`)
- **`client.ts`**: Wraps `fetch` with per-request `AbortController` timeouts (`12s` default) and `fetchJsonWithRetry`, applying exponential backoff (`500ms * 2^attempt` capped at `8s`) with ±20% jitter on transient errors (`408`, `429`, `5xx`, timeouts, network failures) while failing fast on non-retryable `4xx` errors.
- **`mappers.ts`**: Treats every external JSON:API response as `unknown`, validating fields via runtime type guards (zero `any`). Handles messy source data such as empty `coat`, `origin`, `traits`, missing `male_height`/`female_height`, `wire` stored in `coat.type` instead of `coat.length`, nullable `hypoallergenic` (`boolean | null`), and nullable `attribution.author` fields.
- **`dogApi.ts`**: Fetches `/api/v2/groups` once (falling back to cached SQLite groups if unreachable so catalog sync is never blocked), fetches page 1 of `/api/v2/breeds?page[number]=1&page[size]=48` to read pagination metadata (`last: 6, records: 283`), and fetches pages 2–6 with concurrency bounded to 2 requests in flight. Tracks `pagesSucceeded`, `uniqueBreedIds`, `droppedCount`, and `cancelled` across batches so `isComplete` is true only when every page and every advertised record is validly assembled.

### 2. Local Persistence (`src/db/`)
`expo-sqlite` runs in **Write-Ahead Logging (`PRAGMA journal_mode = WAL`)** mode with foreign keys enabled and self-healing promise reset (`resetDatabaseConnection`) if database opening fails:

| Table | Purpose | Key Columns / Design |
| --- | --- | --- |
| `groups` | 9 kennel breed groups | `id PK`, `name`, `breed_ids_json` |
| `breeds` | Indexed filter projection + detail JSON | `id PK`, `name`, `group_id` (indexed), `size_band`, `coat_length`, `coat_type`, `hypoallergenic` (`1 \| 0 \| NULL`), numeric trait columns, `temperament_tags_json`, `search_text`, `detail_json` |
| `breed_images` | Normalized 1-to-many breed photos (variable count per breed) | `(breed_id, id) PK`, `sort_order`, `url`, `thumb`, `medium`, `large`, `attribution_json` (`ON DELETE CASCADE`) |
| `cached_images` | Bounded LRU disk cache index | `url PK`, `local_path`, `variant`, `bytes`, `last_accessed_at` (indexed) |
| `sync_metadata` | Freshness & partial failure tracking | Singleton `id=1`, `last_synced_at`, `status`, `pages_fetched`, `total_synced`, `last_error` |

### 3. Single-Owner Bounded Image Cache (`src/services/imageCache.ts`)
- Acts as the **single disk cache owner** (`expo-image` uses `cachePolicy="memory"` / `"none"` so Glide/SDWebImage never bypasses SQLite accounting).
- Stores downloaded assets inside `Paths.cache/dog-image-cache` via Expo SDK 58's `File` / `Directory` API, tracked by `cached_images`.
- Enforces `EXPO_PUBLIC_IMAGE_CACHE_MAX_MB` (default **50 MB**) with **serialized admission** (`enqueueAdmission`) so concurrent downloads cannot race on free space, and rejects oversized files (`bytes > maxBytes`) **before** evicting any existing valid entries.
- Uses **variant-priority-aware LRU eviction**: `url` and `large` gallery images are evicted before `medium` hero images, and `thumb` list thumbnails are preserved longest.
- `syncEngine.warmRemainingThumbnails()` queues all uncached breed thumbnails within budget and resumes interrupted warming on reconnect/relaunch.

### 4. Sync Engine, Startup Recovery & Routing (`src/services/syncEngine.ts`, `src/app/`)
- **Cold Start & Recovery**: `runBootstrapAndSync` hydrates from SQLite immediately, isolates optional `getCacheStats()`, converts any interrupted `'syncing'` status from an earlier crash/kill into a retryable `'partial'`/`'error'` state, and surfaces `storageError` with a visible **Retry Storage** recovery action if SQLite open/read fails.
- **Verified Completion & Reconciliation**: `lastSyncedAt` advances and `breedRepository.reconcileRemovedBreeds()` deletes retired breeds **only** when `isComplete === true`. Partial, cancelled, or duplicate-ID runs preserve the prior `lastSyncedAt` and cached records.
- **Navigation (`src/app/`)**: Built with **Expo Router** (`_layout.tsx`, `index.tsx`, `breed/[id].tsx`) with `experiments.typedRoutes: true` and feature-level `ErrorBoundary` wrappers.

## Recovery and verification

SQLite hydration precedes the connectivity request. If reachability fails, cached rows remain searchable. The next online event checks whether the catalog needs repair. A fresh catalog with unavailable group labels can refresh only groups on reconnect or foreground resume.

The sync engine checks page identity and consistent totals, then compares both raw valid rows and distinct IDs with the advertised count. It retains cached records and the last complete timestamp if validation fails. Each successful page remains usable during a partial sync.

Upgrades backfill empty temperament projections from stored detail JSON before reading summaries. The thumbnail queue checks for files purged by the operating system in small batches. Progress counts successful admissions and the final count comes from a fresh query.

## Record integrity and memory

The paginator streams valid records to the repository and retains a set of IDs for reconciliation. Missing top-level fields make a page partial. A sparse record with a valid ID and name can populate a previously absent entry. The insert-only check runs inside the same write transaction as the insert. Existing entries retain their complete previous snapshot. A complete record can explicitly clear an array by sending an empty array.

A separate React Query refresh checks the requested identity before writing details. SQLite supplies the visible record and remains usable after a failed request. The refresh query tracks status and the last refresh timestamp. Both queries retain inactive entries for five minutes.

Cache admission sums tracked bytes excluding the incoming URL. Only an over-budget addition loads eviction candidates. Active gallery slides request large images, neighboring slides prefer medium and distant slides request thumbnails. When offline, the active slide tries cached large, medium and thumbnail variants in that order.
