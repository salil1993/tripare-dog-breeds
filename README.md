<h1 align="center">🐕 Dog Breed Explorer</h1>

<p align="center">
  <strong>Offline-first React Native + TypeScript app</strong> for browsing, searching and filtering
  all <strong>283 dog breeds</strong> across <strong>9 kennel groups</strong> from the
  <a href="https://dogapi.dog/docs/api-v2">Dog API v2</a>.
</p>

<p align="center">
  <a href="https://github.com/salil1993/tripare-dog-breeds/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/salil1993/tripare-dog-breeds/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="React Native" src="https://img.shields.io/badge/React_Native-0.88-61DAFB?logo=react&logoColor=white">
  <img alt="Expo" src="https://img.shields.io/badge/Expo-58-000020?logo=expo&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-green">
</p>

<p align="center">
  <img src="docs/evidence/final-list.png" alt="Breed list on Android" width="180">
  <img src="assets/screenshots/11-ios-simulator.png" alt="Breed list on iOS" width="180">
  <img src="assets/screenshots/02-breed-list-dark.png" alt="Dark mode" width="180">
  <img src="docs/evidence/traits.png" alt="Breed traits" width="180">
</p>

## Features

- **Works offline** – SQLite cache hydrates the list instantly, even with no network.
- **Resilient sync** – 6 paginated requests with retry, exponential backoff and partial-failure recovery.
- **Fast list** – FlashList v2 with sticky group headers, grouped by kennel group.
- **Search and multi-select filters** – debounced search, group, size, coat, hypoallergenic, temperament and trait scores.
- **Breed detail** – Overview, Traits (11 visual scales) and Gallery with attribution.
- **Smart image cache** – 50 MB bounded LRU with thumb → medium → large upgrades.
- **Light, dark and system themes**, with error boundaries around major features.

## Tech Stack

| Area | Choice |
| --- | --- |
| Framework | React Native 0.88, Expo 58, Expo Router (typed routes) |
| Language | TypeScript (strict, no `any`) |
| State | Zustand (normalized store) |
| Storage | expo-sqlite (WAL mode) |
| Data fetching | Custom sync engine, React Query for detail refresh |
| Lists / images | FlashList v2, expo-image |
| Quality | Jest, ESLint, GitHub Actions CI |

---

## Quick Start

Use Node 22.14 (`nvm use` reads `.nvmrc`), npm, and a configured Android SDK with an emulator or macOS with Xcode and an iOS simulator. The native commands build and install the app. First-run time depends on available SDKs and dependency caches.

```bash
npm install
cp .env.example .env
npm run android   # or: npm run ios, or: npm run web
```

### Verification Commands

```bash
npm test          # Run the Jest suites (60 tests)
npm run test:coverage # Same, with a coverage report (~72% statements)
npm run typecheck # TypeScript strict check (no any)
npm run lint      # ESLint + React hooks & no-explicit-any rules
```

---

## Architecture Overview

Dog Breed Explorer follows an **offline-first, normalized local-database architecture**. On cold start, the app hydrates immediately from a local `expo-sqlite` database (WAL mode) into a normalized Zustand store so cached summaries are usable without waiting for network I/O. When connectivity is available (on launch, foreground resume, or `NetInfo` reconnect), `syncEngine` merges the 6 paginated `/api/v2/breeds` pages (`48` records/page) and `/api/v2/groups` into SQLite incrementally inside exclusive transactions.

Every external API response is validated through runtime type guards (`unknown` -> typed models in `src/api/mappers.ts`) to absorb messy real-world data—such as missing heights, empty trait objects, `"wire"` appearing in `coat.type` instead of `coat.length`, and nullable image attributions. Detail screens read cached SQLite records instantly via React Query while triggering non-blocking single-breed enrichment (`GET /api/v2/breeds/:id`), and a bounded 50 MB LRU disk cache manages `thumb` -> `medium` -> `large` image upgrades.

```mermaid
flowchart LR
    API["Dog API v2<br/>/groups, /breeds (6 pages), /breeds/:id"] -->|"Retry + Exp. Backoff"| Guard["Type Guards & Normalizer"]
    Guard -->|"Per-Page WAL Txn"| DB[("expo-sqlite<br/>breeds, groups, images")]
    DB -->|"Cold-Start Hydration"| Store["Zustand Store"]
    DB -->|"Detail Enrichment"| RQ["React Query"]
    Store -->|"Search + Multi-Select Filters"| List["FlashList v2 (283 Breeds)"]
    RQ --> Detail["Breed Detail (Overview / Traits / Gallery)"]
    CDN["Image CDN (thumb / medium / large)"] -->|"50 MB Bounded LRU Cache"| ImgCache["ImageCacheService"]
    ImgCache --> List
    ImgCache --> Detail
```

For full system design and trade-offs, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DECISIONS.md](docs/DECISIONS.md).

---

## Key Technical Decisions

- **State Management — Zustand (`src/store/useBreedStore.ts`):** Chosen over Redux Toolkit and Context+Reducer for zero-boilerplate normalized maps (`breedsById`, `groupsById`) and atomic selectors. Typing in the search bar or incrementing page sync progress updates only subscribed components instead of re-rendering all 283 rows.
- **Database — `expo-sqlite` in WAL Mode (`src/db/`):** Chosen over AsyncStorage and WatermelonDB. AsyncStorage risks Android CursorWindow limits (~2 MB) and full-blob JSON serialization on every page write, whereas SQLite supports indexed filter columns, normalized `breed_images`, and atomic per-page `withExclusiveTransactionAsync` writes.
- **Offline Sync & Partial Failure Handling (`src/services/syncEngine.ts`):** Uses `fetchJsonWithRetry` (exponential backoff + ±20% jitter) across 6 pages with concurrency bounded to 2 requests. Pages commit as they arrive; if a later page fails, cached records remain interactive and `SyncStatusBanner` shows freshness (`"Last synced X ago"`), offline status, or partial-sync alerts with a one-tap **Retry**.
- **Image Caching with Size Limits (`src/services/imageCache.ts`):** Enforces a 50 MB disk LRU budget in `expo-file-system` + SQLite `cached_images`. List rows load `thumb` only (~7 MB for all 283 breeds), Detail Hero upgrades to `medium`, and Gallery slides upgrade to `large`. Eviction prioritizes `large`/`url` before `thumb` so offline list thumbnails persist.

---

## Performance Report

See the [performance report](docs/PERFORMANCE.md) for the package breakdown, test method and raw counters.

- Android and iOS Hermes exports measured **2.63 MiB** and **2.64 MiB**.
- On a physical OnePlus CPH2467 running Android 15, three cached launches accepted input within **1.49 seconds**. Six-swipe runs averaged **76.6–84.5 rendered frames/s**.
- **Memory remains above target.** The latest [thumbnail tests](docs/PERFORMANCE.md) sampled up to **158.3 MiB** after scrolling. An earlier run reached **184.7 MiB** during thumbnail downloads. The app builds, syncs all 283 breeds and renders on an iOS simulator (iPhone 18 Pro, iOS 27); native iOS profiling has not been done.

---

## Screenshots

| Breed List (Light Mode) | Breed List (Dark Mode) | Multi-Select Filters Applied |
| :---: | :---: | :---: |
| ![Breed List Light](docs/evidence/final-list.png) | ![Breed List Dark](assets/screenshots/02-breed-list-dark.png) | ![Filters Applied](assets/screenshots/03-filters-applied.png) |

| Detail: Traits (11 Visual Scales) | Detail: Gallery & Attribution | Offline Mode Banner |
| :---: | :---: | :---: |
| ![Breed Detail Traits](docs/evidence/traits.png) | ![Breed Detail Gallery](docs/evidence/gallery.png) | ![Offline Banner](docs/evidence/offline-list.png) |

---

## Project Structure

```
src/
  api/         Dog API client, retry/backoff, runtime type guards and mappers
  db/          SQLite schema, repository and serialized write queue
  services/    syncEngine and imageCache
  store/       Zustand store (normalized breeds and groups)
  hooks/       Filtering, network sync, debounce
  components/  List rows, filter modal, banners, detail tabs
  screens/     Breed list and breed detail screens
  utils/       Filtering and formatting helpers
  __tests__/   Jest suites
docs/          Architecture, decisions, performance report and evidence
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Technical decisions and trade-offs](docs/DECISIONS.md)
- [Performance report](docs/PERFORMANCE.md)
- [Contributing guide](CONTRIBUTING.md) and [Changelog](CHANGELOG.md)

## Author

Built by **[Salil Samdarshy](https://github.com/salil1993)** · [LinkedIn](https://www.linkedin.com/in/saliljha1993/) · [Portfolio](https://salil1993.netlify.app)

Released under the [MIT License](LICENSE).
