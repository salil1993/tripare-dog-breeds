# Changelog

All notable changes to this project are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

### Added
- Web platform support (`react-native-web`, wasm-enabled Metro config, web-safe SQLite transactions and image cache).
- iOS simulator verification screenshot, `.nvmrc`, package metadata and contributor docs.

### Changed
- README redesigned with badges, features, tech stack and project structure.
- LICENSE copyright holder corrected.

## [1.0.0] - 2026-12-22

### Added
- Offline-first catalog of 283 dog breeds backed by `expo-sqlite` (WAL) and a normalized Zustand store.
- Resilient 6-page sync with retry, exponential backoff, jitter and partial-failure recovery.
- Grouped FlashList with debounced search and multi-select filters.
- Breed detail with Overview, Traits and Gallery tabs.
- 50 MB bounded LRU image cache (thumb, medium, large).
- Light, dark and system themes, error boundaries and GitHub Actions CI.
