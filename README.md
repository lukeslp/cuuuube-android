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

## Tests

`node tests/test-solvable.cjs` runs the game's own cube, scramble and solved-check code in Node
with the bundled three.min.js, with nothing to install. It deals seeded scrambles at every size and
difficulty and checks them against a separate sticker model: every move is a legal turn that does
what its name says, no scramble leaves the cube solved, and the solved check accepts the cube in
any orientation and rejects any single turn. `--seeds N` sets scrambles per size and difficulty
(10 by default, about four seconds). The file lives outside `web/`, so it is not packaged into the
app. It fails today on four 2×2 scrambles that come out already solved; the output names their
seeds.

## Releases and F-Droid

I provide a [custom F-Droid repository](https://dr.eamer.dev/downloads/fdroid/).
That distribution channel is separate from submission to the official F-Droid
catalog. Update compatibility depends on the app ID,
signing key and version code of the APK being installed.

See [the provenance guide](docs/FDROID.md) for component and release details.
Each launch starts a new run; unfinished solves do not resume.

## Licenses

- CUUUUBE app shells, extensions and launcher artwork: MIT (`LICENSE.txt`).
- Original game: MIT, Boris Šehovac.
- Three.js r95: MIT. The game ships the official minified `three.min.js`;
  the readable build is in `third_party/three-r95/`.
- Space Grotesk 2.0.0 and Bungee: SIL Open Font License 1.1.
- Feather icons and three-rounded-box geometry: MIT.

Full texts ship inside the app under `web/licenses/`, and the Licenses button on
the Best Times screen shows them. See [component provenance](docs/FDROID.md).
