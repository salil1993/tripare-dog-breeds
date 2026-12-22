# Performance report

14 December 2026 · Expo SDK 58 · Android ARM64 release

## Thumbnail changes on OnePlus CPH2467, Android 15

**The three changes did not demonstrate a memory reduction.** Each cold launch used the existing app data, followed by three sequences of six swipes each. PSS is sampled in MiB. [Android counters and APK digests](evidence/thumbnail-comparison.txt)

| Build | Before scrolling | During sequences 1 / 2 / 3 | After scrolling | Rendered frames/s |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 127.0 | 129.5 / 134.8 / 139.2 | 141.9 | 77.1–84.8 |
| Updated | 140.5 | 144.2 / 149.9 / 152.3 | 158.3 | 84.3–89.6 |
| Updated repeat | 141.3 | 145.4 / 151.6 / 155.1 | 155.4 | 84.1–89.4 |

The updated APK started about 14 MiB higher. All three changes were tested together, and the original heavy download workload was not recreated. The comparison cannot isolate a single cause or establish a reduction from the earlier 184.7 MiB sample. The next controlled test should vary only thumbnail memory caching with identical download and disk-cache conditions.

## Earlier physical OnePlus CPH2467 run, Android 15

**Cached interaction and average scroll throughput met their targets in the sampled runs. Memory exceeded the 150 MB budget.** The original APK hit a SQLite writer conflict at 96 breeds. The rebuilt APK recovered that installation to 283 without clearing data. Its installed digest matched the local APK. [Recorded timings and Android counters](evidence/oneplus-release.txt)

Three process-cold launches with SQLite populated reported activity times of 716, 731 and 741 ms. An automated tap on the first breed at 1,437, 1,487 and 1,447 ms after launching opened the correct detail screen in every trial. This demonstrates usable input within three seconds without estimating the earliest possible interaction.

Each run below used six upward 260 ms swipes on the 1080 × 2400 display. Estimated throughput divides the Android gfxinfo frame count by the time from counter reset to sampling. This includes dispatch gaps. A separate dumpsys meminfo sample ran during each sequence. The last three runs were consecutive after a cached restart.

| Run | Frames | Seconds | Frames/s | Janky frames | Median / p95 | PSS during run |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Thumbnail downloads active | 165 | 1.976 | 83.5 | 3 | 12 / 17 ms | 174.7 MiB |
| Cached list 1 | 170 | 2.011 | 84.5 | 3 | 13 / 20 ms | 146.3 MiB |
| Cached list 2 | 210 | 2.509 | 83.7 | 3 | 12 / 17 ms | 155.0 MiB |
| Cached list 3 | 212 | 2.768 | 76.6 | 8 | 10 / 23 ms | 161.8 MiB |

All four averages exceeded 60 frames/s. The p95 frame times exceeded 16.7 ms, so there were still slow frames. PSS reached 189,128 KiB (184.7 MiB) in a separate sample after the first run. The 50 MiB disk cache limit does not bound process memory. Profile native allocations, decoded thumbnails and graphics buffers during repeated swipes before declaring the memory target met. The tests covered a populated catalog with partially warmed images. They do not establish a continuous peak or fully cached media coverage.

## Earlier Android 13 emulator measurements

Android System UI repeatedly stopped responding during this earlier build's emulator session. Keep these results separate from the physical device.

| Test | Measurement | Interpretation |
| --- | --- | --- |
| Cached cold activity launch | 3,494 ms online and 3,227 ms in airplane mode | Both activity launches exceeded the 3-second target. First usable interaction was not separately instrumented. |
| Six list swipes | 58 frames over approximately 2.595 seconds, or 22.3 rendered frames/s | Below 60 FPS. The interval includes input dispatch and memory sampling. |
| Frame times | 69 ms median, 150 ms p95, 41 of 58 janky frames | A 60 Hz display has 16.7 ms per frame. |
| Process memory | 127,840 KiB during the swipe sequence and 127,501 KiB afterward | 124.8 MiB and 124.5 MiB PSS, below the requested 150 MB at these sample points. No peak guarantee. |

The installed APK and local ARM64 release APK had the same SHA-256 digest. The cached list held all 283 summaries. Background image downloads were still active. The app held focus at the beginning and end of the scroll sample. [View the recorded Android counters](evidence/android-scroll.txt), [initial list](evidence/final-list.png) and [scrolled list](evidence/scrolled.png).

For repeat measurements, use an installed release build with a populated database. Record time to the first successful search separately from activity launch. Repeat with all thumbnails available on physical hardware.

```sh
adb shell am start -W -S -n com.tripare.dogbreeds/.MainActivity
adb shell dumpsys gfxinfo com.tripare.dogbreeds reset
adb shell 'for i in 1 2 3 4 5 6; do input swipe 490 1960 490 720 260; if [ "$i" = 3 ]; then dumpsys meminfo com.tripare.dogbreeds | grep "TOTAL PSS"; fi; done; dumpsys gfxinfo com.tripare.dogbreeds framestats'
```

## Bundle analysis before thumbnail changes

Measured with `npx expo export --platform android --platform ios --max-workers 2 --dump-sourcemap`. These numbers describe the exported Hermes files. Native code and media are separate.

| Platform | Metro modules | Hermes bytes | MiB |
| --- | ---: | ---: | ---: |
| Android | 1,477 | 2,760,920 | 2.63 |
| iOS | 1,483 | 2,771,760 | 2.64 |

Android source-map content grouped by package or scope before Hermes compilation follows. These sizes cannot be attributed directly to compiled bytecode.

| Package or scope | Source bytes |
| --- | ---: |
| react-native | 2,253,509 |
| expo-router | 1,401,351 |
| @react-navigation | 276,862 |
| @tanstack | 236,155 |
| @shopify | 223,603 |
| @react-native | 199,074 |
| Application src | 184,779 |
| Remaining sources | 955,621 |
| **Total** | **5,730,954** |

## List implementation and remaining work

FlashList recycles group headers and summary rows separately. The list uses the thumbnail variant without a fade animation. Query changes wait 200 ms before rebuilding grouped results. Detail images and attribution load separately. The current build bypasses Expo Image memory caching for thumbnails. Background warming starts up to two downloads per batch and waits for 250 ms of scroll inactivity before starting the next batch. Visible rows can request images immediately. In-flight downloads finish normally.

The earlier [Android profiler screenshot](../assets/screenshots/07-profiler-283-list.png) and [memory screenshot](../assets/screenshots/08-memory-usage.png) document a previous run. The memory screenshot covers an aggregate window. A time-aligned memory trace during scrolling and native iOS profiling are still needed for performance sign-off.
