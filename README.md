# CUUUUBE for Android

[Web game](https://dr.eamer.dev/games/cube/) ·
[iPhone and iPad](https://apps.apple.com/us/app/cuuuube/id6780109662) ·
[Android download](https://dr.eamer.dev/downloads/apps/cuuuube/) ·
[Custom F-Droid repository](https://dr.eamer.dev/downloads/fdroid/)

A 3D cube puzzle, from 2×2 to 5×5, with a solve timer and a top-10 scoreboard
for each size. The game is plain HTML, CSS and JavaScript in `web/`, running in
a locked-down Android WebView. It requests no permissions, blocks network loads
and keeps scores and settings on the device.

The game is based on Boris Šehovac's Three.js Rubik's cube
([CodePen `EMyWVv`](https://codepen.io/bsehovac/pen/EMyWVv), MIT), extended with
cube sizes, themes, a timer and leaderboards.

## Build

JDK 21 and the Android SDK (platform 36) are required. From the repository root:

```sh
./android/gradlew -p android :app:testReleaseUnitTest :app:assembleRelease
```

The release APK is unsigned unless the `CUBE_RELEASE_*` signing values are set
in the environment. Signing values are never kept in this repository.

`fdroid/verify-apk.py` checks a built APK against this tree: package, version,
SDK levels, no permissions, no native code, every file in `web/` shipped
unchanged, and every license notice listed in `docs/FDROID_NOTICE_SOURCES.json`.

## Releases and F-Droid

Version 1.0.6 is tagged `v1.0.6`. The candidate recipe in
`fdroid/metadata/com.lukesteuber.cube.yml` pins the 1.0.7 source release to commit
`61b0814e009e996a93b216091a5b9290524850bd`. The recorded build, signature and
device checks cover 1.0.6; they do not establish those results for 1.0.7.

I provide a [custom F-Droid repository](https://dr.eamer.dev/downloads/fdroid/).
That distribution channel is separate from submission to the official F-Droid
catalog. The candidate recipe expects signed GitHub release APKs with certificate
SHA-256 `dd8274b9096de5ef65590b2e5581226772737028753313a806c9e4de899f6126`,
the certificate recorded for 1.0.6. Update compatibility depends on the app ID,
signing key and version code of the APK being installed.

Official-catalog submission work remains incomplete: a pinned rebuild of the
bundled minified Three.js r95 from source has not been demonstrated. The recorded
1.0.6 APK comparisons include that prebuilt file and do not resolve this limit.
See [the provenance and verification guide](docs/FDROID.md) for the recorded
checks and remaining limits. Each launch starts a new run; unfinished solves
do not resume.

## Licenses

- CUUUUBE app shells, extensions and launcher artwork: MIT (`LICENSE.txt`).
- Original game: MIT, Boris Šehovac.
- Three.js r95: MIT. The game ships the official minified `three.min.js`;
  the readable build is in `third_party/three-r95/`.
- Space Grotesk 2.0.0 and Bungee: SIL Open Font License 1.1.
- Feather icons and three-rounded-box geometry: MIT.

Full texts ship inside the app under `web/licenses/`, and the Licenses button on
the Best Times screen shows them. `docs/FDROID.md` records the provenance review.
