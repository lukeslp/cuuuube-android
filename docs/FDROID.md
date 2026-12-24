# CUUUUBE on F-Droid: provenance and build verification

The build, signature and device results below were recorded November 6, 2026,
for version 1.0.6 (6), tagged `v1.0.6`. The candidate recipe for 1.0.7 (7)
pins commit `f1a258dc6c3dc8bbd2fbb637b7b7920071e0603d`, including the 1.0.7
fixes for Back navigation, screen reader support and layout.
The current tree is version 1.0.8 (8), which fixes the scramble on 4×4 and 5×5
(outer layers turned a half turn or not at all, so no corner was ever twisted).
Its recipe entry still says `EXPORT_COMMIT`; the commit is filled in once the
release commit is on `main`.
The recorded 1.0.6 results do not verify the 1.0.7 or 1.0.8 source.

## Distribution and official-catalog status

I provide a [custom F-Droid repository](https://dr.eamer.dev/downloads/fdroid/)
alongside the direct Android download. A custom repository is separate from
the official F-Droid catalog. The recipe in this repository is a candidate for
official-catalog submission, not evidence of catalog acceptance or publication.
Its `Binaries` field expects APKs at versioned GitHub release URLs, and
`AllowedAPKSigningKeys` pins the certificate recorded below for 1.0.6.

Before official-catalog submission, the recipe needs a pinned source rebuild
for Three.js r95 and verification of the intended release's build and signature.
The recorded comparisons below used the official prebuilt minified Three.js file;
matching APK bytes does not establish a source rebuild of that component.

## What ships

The APK is a small Kotlin shell (`android/app/src/main`) around the game in
`web/`, which Gradle packages unchanged as assets. The shell enables JavaScript
and DOM storage; blocks network loads, `content://` access, cross-file script
access and pop-up windows; and opens user-activated web links in the browser. The manifest requests no permissions and requires a touchscreen.
`fdroid/verify-apk.py` checks package metadata, SDK levels, permissions, bundled
assets, license hashes, prohibited SDK classes and signing blocks against a built
APK. WebView behavior also depends on the shell's code and runtime checks.

The release runtime classpath is `org.jetbrains.kotlin:kotlin-stdlib:2.2.21`
and `org.jetbrains:annotations:13.0`. Both match the official Maven Central
binaries, POMs and source archives (`docs/FDROID_RUNTIME_COMPONENTS.json`).
There is no native code, no Google Play Services, Firebase, ads or analytics.

## Components and licenses

| Component | Evidence | License notice in the APK |
| --- | --- | --- |
| Original cube game | Boris Šehovac, CodePen `EMyWVv`, explicit MIT grant; the supplied 2025 notice is kept beside the current CodePen grant | `The-Cube-2025-MIT.txt`, `The-Cube-CodePen-2026-MIT.txt` |
| App shells, game extensions, launcher art | Luke Steuber, 2026 | `CUUUUBE-2026-MIT.txt`, root `LICENSE.txt` |
| Three.js r95 | `web/vendor/three.min.js` is byte-identical to the official r95 `build/three.min.js` (SHA-256 `bc5ccd5a…b4c8b0`); the readable r95 build is in `third_party/three-r95/` | `Three-r95-MIT.txt` |
| RoundedBoxGeometry | Matches the original game's copy of `three-rounded-box` 0.1.0 (Dusan Bosnjak / pailhead, package declares MIT); author credits kept in `web/script.js` | `Three-Rounded-Box-MIT.txt` |
| Bungee Regular 1.000 | Embedded WOFF2 is byte-identical to the original game's (David Jonathan Ross) | `Bungee-OFL-1.1.txt` |
| Space Grotesk 2.0.0 | Embedded WOFF2 is byte-identical to upstream tag `2.0.0`, commit `7220f5d`; see `third_party/space-grotesk-2.0.0/SOURCE.md` | `Space-Grotesk-OFL-1.1.txt` |
| Feather icons (refresh, home) | Path geometry matches Feather `refresh-ccw` and `home` | `Feather-MIT.txt` |
| Kotlin stdlib, JetBrains annotations | Official Maven artifacts, see above | `Apache-2.0.txt`, `Kotlin-ThreeTenBP-BSD-3-Clause.txt`, `Kotlin-Boost-1.0.txt`, `Kotlin-and-Annotations-Credits.txt` |

Every notice's source URL and SHA-256 is in `docs/FDROID_NOTICE_SOURCES.json`,
and the verifier checks the APK copy against that hash. Since 1.0.7 the Licenses
button on the Best Times screen shows every notice in full
(`web/licenses/index.html`, written by `fdroid/build-licenses-page.py`; a JVM
test fails if the page and the text files disagree). A JVM test checks the
embedded Space Grotesk bytes against the pinned upstream hash and rejects any
remote URL in the stylesheet.

Two limits are recorded rather than papered over. The rounded-box package
declares MIT but never shipped a license file, so the notice uses the standard
MIT text with the actual author credits and no invented copyright year. The
minified Three.js file is the official release artifact, not rebuilt from the
r95 sources here.

## Build and reproducibility

JDK 21, Android SDK platform 36, AGP 8.13.0, Kotlin 2.2.21, Gradle 8.14.5
(wrapper checksum pinned). Release builds omit the version-control info file
and the dependency-metadata signing block, so the bytes do not depend on how
the source was checked out.

For 1.0.6 (6) the unsigned release APK has SHA-256
`228464eb3580df0834bdddae42d28daf5bb966c5517405e85845638d965ce1fa` from all of:

- two clean macOS Gradle builds, one with the build cache off;
- fdroidserver 2.4.5 `fdroid build` from the exported source, with its source
  scan, non-free class scan and extra-signing-block scan reporting nothing;
- the Linux CI job (Ubuntu 24.04, Temurin 21).

The recorded 1.0.6 release APK was that unsigned file signed with v2 and v3
schemes and the ZIP alignment preserved. The signing helper used for that release
is not included in this repository. Its signer certificate
SHA-256 is `dd8274b9096de5ef65590b2e5581226772737028753313a806c9e4de899f6126`,
the same key as every earlier CUUUUBE download, so installs update in place.
The recorded fdroidserver `verify_apks` result confirmed that the signed 1.0.6
APK was the unsigned candidate build plus that signature.

To build and check the current source, use JDK 21 and Android SDK platform 36
with build-tools 36.0.0 installed. From the repository root, the existing CI runs:

```sh
./android/gradlew -p android --no-daemon --console=plain :app:testReleaseUnitTest :app:assembleRelease
python3 fdroid/verify-apk.py android/app/build/outputs/apk/release/app-release-unsigned.apk --build-tools "$ANDROID_HOME/build-tools/36.0.0"
```

The unsigned APK path assumes no `CUBE_RELEASE_*` signing values are set. For a
signed APK, the verifier accepts `--signed-cert` with the expected certificate
SHA-256. That check verifies the signer and packaged assets; it does not compare
the signed APK to an independent rebuild. Those comparisons and device checks
still need to be repeated for 1.0.7 and 1.0.8.

## Device checks

On a Pixel 9a (Android 17), the signed 1.0.6 installed over 1.0.5 in place: the
app ID and first-install time were unchanged, the installed file matched the
release hash, and the chosen color theme carried over. The game launched with
Space Grotesk lettering, turned layers, ran the timer, switched to 3×3 and
opened the scoreboard, with no crash or WebView console errors in the log.

Not yet checked: TalkBack, large system font sizes, an Android image without
Google services, and the Galaxy Z Flip cover screen. Each launch starts a new
run, so an unfinished solve does not resume.
