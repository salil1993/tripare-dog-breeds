# Interview Prep – Dog Breed Explorer (Tripare AI)

## 1. The assignment in one paragraph
Offline-first React Native + TypeScript app that fetches 283 dog breeds (6 pages × 48) from Dog API v2, stores them locally, lets you search/filter/browse smoothly at 60fps, and shows detail (Overview / Traits / Gallery). The real test: **unreliable network, messy data, heavy rows, image cache limits, and clear docs of your trade-offs.**

## 2. Requirement → where it lives (be able to open these files live)

| Requirement | Solution | File |
|---|---|---|
| Fetch + merge 6 pages | Page 1 first (learn total), pages 2–6 with 2 in parallel | `src/api/dogApi.ts` |
| Retry + exponential backoff | 500ms·2^n, cap 8s, ±20% jitter, 12s timeout; no retry on 4xx | `src/api/client.ts` |
| Messy data | Everything is `unknown` → type guards → normalized model | `src/api/mappers.ts` |
| Local persistence | expo-sqlite, WAL mode | `src/db/` |
| State + normalized cache | Zustand: `breedsById`, `groupsById` | `src/store/useBreedStore.ts` |
| Background sync | On launch, foreground, NetInfo reconnect | `src/services/syncEngine.ts`, `src/hooks/useNetworkSync.ts` |
| Freshness / errors UI | "Last synced X ago", offline, partial + Retry | `src/components/SyncStatusBanner.tsx` |
| Image cache with limit | 50 MB LRU, thumb→medium→large | `src/services/imageCache.ts` |
| Virtualized list | FlashList v2, grouped by breed group | `src/app/index.tsx`, `BreedRow.tsx` |
| Search (debounced) / filters | `useDebouncedValue`, `useFilteredBreeds`, FilterModal | `src/hooks/` |
| Detail tabs | Overview / Traits (scales) / Gallery (attribution) | `src/screens`, `src/components` |
| Error boundaries | Around major features | `src/components/ErrorBoundary.tsx` |
| Type-safe nav | Expo Router + typedRoutes | `src/app/` |
| Docs | ARCHITECTURE / DECISIONS / PERFORMANCE | `docs/` |

## 3. Simple data flow (say this out loud)
**API → type guards → SQLite → Zustand → FlashList.**
1. App opens → loads SQLite into Zustand instantly (works offline, no waiting).
2. If online → sync 6 pages; each page is saved in its own transaction, so the UI fills in as pages arrive.
3. Tap a breed → read from SQLite (instant) + refresh that one breed from `/breeds/:id` in the background (React Query).
4. Images → one cache we control (50 MB LRU); list uses `thumb`, hero uses `medium`, gallery uses `large`.

## 4. Key decisions – one-line "why"
- **Zustand**: tiny, atomic selectors → typing in search doesn't re-render 283 rows. Redux = boilerplate; Context = re-renders whole tree.
- **SQLite (not AsyncStorage)**: 283 rich records is >1 MB; AsyncStorage rewrites the whole JSON on every page and hits Android's ~2 MB cursor limit. SQLite = indexed columns, per-page atomic writes.
- **React Query only for detail refresh**: list sync needs custom logic (6 pages, completeness check), detail needs simple fetch/cache.
- **FlashList**: recycles cells; cheaper than FlatList for heavy rows.
- **Summary vs Detail split** (the "payload richness" trade-off required in DECISIONS.md): list rows get a small `BreedSummary`; the big `BreedDetail` (description, links, all images) loads only on the detail screen.
- **Size bands from weight** (not height): 6 breeds have no height; weight exists for all 283.
- **Image strategy**: thumbs for all 283 ≈ 7 MB (cached forever); large only when viewing gallery; evict large first, thumbs last.
- **Completeness check**: `lastSyncedAt` only updates if all 6 pages + all 283 unique IDs arrived. Otherwise keep old data and show a partial banner.

## 5. Messy data you handled (interviewers love this)
- `"wire"` appears in `coat.type`, not `coat.length` → filter checks both.
- `hypoallergenic` can be null → shows "Not specified", not "No".
- 6 breeds missing heights; 1 breed with empty traits/coat/origin → no crash, info banner.
- 61 images with null attribution author → "Not credited", still show license/source.

## 6. Likely questions + short answers

**Why offline-first?** The user story says "even without network". Local DB is source of truth; network only refreshes it.

**What if page 4 fails?** Pages 1–3,5,6 are already saved and usable. Banner says partial sync with Retry. Old `lastSyncedAt` is kept.

**What if app is killed mid-sync?** On startup a stale `syncing` status becomes `partial`, and sync resumes on next online event.

**How do you avoid hammering a failing API?** Exponential backoff + jitter, max 3 retries, concurrency capped at 2, 4xx not retried.

**How is 60fps achieved?** FlashList + memoized `BreedRow` + small summary rows + thumbnails only + `getItemType` for headers + small drawDistance + debounced search.

**Why didn't you use expo-image's disk cache?** Two caches = can't enforce a 50 MB budget. I own the cache (`cachePolicy` memory/none) so limits are exact.

**How does the image cache stay under 50 MB?** Downloads are serialized, oversized files rejected *before* evicting, LRU eviction with priority (url/large → medium → thumb).

**Search by `other_names`?** Precomputed `searchText` column (name + other names) lowercased; the debounced query is a simple `includes`.

**Why is memory > 150 MB?** Be honest: measured up to ~158 MiB on a OnePlus after scrolling; I tried disabling thumbnail memory cache, reducing draw distance (400→100), 16-bit decode (discarded). Documented in PERFORMANCE.md. Next step: smaller thumbnail decode size / downscaled thumbs.

**What would you do next?** Maestro E2E test, accessibility labels, iOS device profiling, SQLite FTS for search.

**How would it scale to 10k breeds?** Paginate from SQLite instead of loading all into Zustand, SQL-level filtering with indexes, FTS5 search.

## 7. Honest gaps (say them before they ask)
- Memory slightly above 150 MB target on the test phone.
- iOS native run not verified (Android physical device tested).
- Bonus: **GitHub Actions CI done** (`.github/workflows/ci.yml`: typecheck, lint, test). **Not done:** Detox/Maestro E2E. Accessibility is partial.

## 8. Things they might ask you to change live – where to touch
- **Add a filter** → `src/hooks/useFilteredBreeds.ts` + `src/utils/filtering.ts` + `FilterModal.tsx`; store field in `useBreedStore.ts`.
- **Change page size / retries / cache size** → `.env` (`src/config/env.ts`).
- **Add a column to SQLite** → `src/db/schema.ts` (migration via `PRAGMA table_info`), mapper in `src/api/mappers.ts`.
- **Change size buckets** → size-band function in `src/api/mappers.ts` / `src/utils/filtering.ts`.
- **Change retry/backoff** → `src/api/client.ts`.
- **Add a trait to the Traits tab** → `src/components/TraitsTab.tsx` (`TraitScaleRow`).
- **Sort within group** → grouping logic in `src/app/index.tsx` / `useFilteredBreeds.ts`.
- **Change CI** → `.github/workflows/ci.yml` (runs `npm ci`, typecheck, lint, test).

## 9. Before the interview – checklist
1. `npm install && cp .env.example .env && npm run android` (or `ios`) – make sure it runs.
2. `npm test`, `npm run typecheck`, `npm run lint` all green.
3. Test airplane mode: kill app, reopen offline → list still works; reconnect → banner updates.
4. Read `src/services/syncEngine.ts` and `src/services/imageCache.ts` once – these are the likeliest deep-dive files.
5. Submit using exactly **saliljha1993@gmail.com** (as the email says), with a repo link viewable by anyone. Deadline **23 Dec 2026**, which is tomorrow.
