# MapNotes for iPhone and iPad

A Safari / Home Screen web app with ArcGIS satellite imagery and street labels.
No Apple Developer membership or native build is needed for this web version.

## New hosting setup

1. Sign in as `ckcgoodnews-oss` and create a PUBLIC repository named `mapnotes`:
   https://github.com/new?owner=ckcgoodnews-oss&name=mapnotes&visibility=public
   Initialize it with a README so the `main` branch exists.
2. Upload this folder's CONTENTS to the repository root, replacing the starter README.
   `index.html`, `vendor`, and `icons` must be directly in the root; do not upload the ZIP itself.
   Include `.nojekyll` (a hidden file); it tells Pages to serve these static files directly.
3. Open Settings > Pages:
   Source: Deploy from a branch; Branch: main; Folder: / (root); Save.
   https://github.com/ckcgoodnews-oss/mapnotes/settings/pages
4. Wait for the Pages deployment to succeed. The intended URL is:
   https://ckcgoodnews-oss.github.io/mapnotes/
   This URL is not a claim that deployment has already happened.
5. Open the URL in Safari on iPhone and iPad, then Share > Add to Home Screen.
   If shown, leave Open as Web App enabled. Open once online before trying offline.

## Move your existing data

Export a JSON backup from Android. Transfer it privately to the Apple device.
In MapNotes, open the saved-places sidebar and choose Import Android Backup.
Import supports merge, complete restore, and selective merge after validation; a safety snapshot is created first.
Do not upload your JSON backups, Android source ZIP, or native Xcode source to this public repository.
The hosted app starts empty. Imported records remain in that device's browser storage.
There is no automatic syncing between Android, iPhone, or iPad.
Keep exported backups: clearing site data, changing browsers, or removing storage can lose local records.

## Offline scope

The app interface and local records are available after the app shell is cached.
Downloaded offline maps are NOT implemented. ArcGIS tiles, address search, and GIS lookups
require internet. Do not rely on a visible map remaining available after disconnecting.

## Privacy and hosting

GitHub Pages publishes the application files publicly. No supplied household records are embedded.
Browser data is not automatically uploaded to GitHub. Map/lookup providers still receive their
normal network requests, including requested coordinates or address searches.
Use a dedicated origin if other hosted applications on the same GitHub Pages hostname are untrusted:
browser local storage is isolated by origin, not repository path.

## Review status

The earlier shared web UI passed nine WebKit layout checks and JSON import/export checks.
Those checks are browser tests on Windows, not physical iPhone/iPad or native UIKit tests.
A separate hosting test checks this package at the /mapnotes/ subpath and its offline shell.
Physical Apple-device review remains to be done after publishing.

No build command or custom domain is required for the web app. Current ArcGIS global label tiles require an authorized key; detailed Indiana views can use public GIS road data with Esri imagery.
Optional Google Maps mode requires your own Google configuration and internet access.

## Map controls

The app requests location at startup. The target button retries GPS centering. View switches between Satellite + streets, Satellite, and Street map. Clear Area deletes saved pins within a drawn box only after count confirmation, preserving other records and service hours. Help opens the bundled usage guide, which is also cached for offline access.

## MapNotes v3 upgrade

The application keeps its existing storage keys and migrates all saved property
coordinates to locked markers. No new household records are included in source.
ArcGIS is the default provider. In detailed Indiana views without an ArcGIS key,
the app uses the Indiana Geographic Information Office's current public road
centerline feature service to draw street names over Esri imagery. Outside that
coverage, legacy reference tiles are transitional only; configured CARTO or an
OpenStreetMap street-map fallback can be used if available.

In Settings choose ArcGIS, ArcGIS + CARTO, Google Maps, or OpenStreetMap; the View
selector adds Hybrid, Satellite, and Street modes as supported. A Location
Platform access key with the static basemap tile privilege enables current
ArcGIS imagery label and street styles. CARTO and Google require authorized
credentials and may incur usage charges. Provider attribution remains visible.
The settings screen indicates which label font and road-outline options apply
to the Indiana GIS layer; those controls do not alter provider-rendered raster
labels. House numbers appear at zoom 17 and above; community-sourced points
are prefixed with ~ to indicate their non-authoritative location. A GIS address
point is not necessarily the actual rooftop. Coverage depends on the service.

Saved markers remain clickable but cannot be dragged. To correct a position,
open the property, choose Unlock / Move Pin, confirm, then drag/tap and choose
Save New Position or Cancel. Status changes and notes do not move a property.
Private imported DNC records remain protected; manually marked DNC records
require explicit confirmation for individual status changes/deletion and cannot
be cleared by bulk updates.

Open Settings > Backup & Restore (or the directory Export/Import actions).
Use Back Up to Device, Back Up to Cloud, or the restore buttons. The system
save/open picker and share sheet expose providers configured on the device
where the browser supports them. Otherwise export to Downloads and manually
move the file through the device's storage app. These are manual file exports,
not background cloud synchronization. The app reports a verified write only
when it can read the file back. Existing Android/iOS export bridges are
supported when present; their native save UI and confirmation require testing
with the corresponding native project.

The .mapnotes JSON backup includes pins, addresses, status/visit histories, notes,
tags, DNC data, service hours and map preferences but deliberately excludes API
credentials. Optional AES-GCM encryption uses a user-chosen password and
PBKDF2-SHA256; there is no password recovery. Plain backups include a CRC32
corruption check (not a cryptographic signature). Protect all backups privately.
A restore first validates the backup and creates a local safety snapshot.
Merge retains existing matching coordinates and DNC status, combines unique
notes/tags/history, and uses the larger service-hour total to avoid double
counting. Complete restore replaces ordinary records and preserves DNC
protection; selective restore merges chosen categories. The original v1/v2
JSON backups remain supported; old files have no integrity checksum.

### Development checks

Node 18 or later:
```sh
node --test tests/core.test.cjs tests/app-logic.test.cjs
npm install --no-save playwright
npx playwright install chromium
node --test tests/browser.test.cjs
```

Browser tests use synthetic map tiles and address/road data, not live map
provider credentials or real household records. Live ArcGIS/CARTO/Google
rendering, device-specific cloud pickers, and native Android APK build/upgrade
need separate acceptance tests on the original development machine. This
repository contains the web/PWA, not the Android Gradle or signing project.

Source references:
- https://developers.arcgis.com/rest/static-basemap-tiles/arcgis-imagery-labels-meta-data-get/
- https://developers.arcgis.com/rest/static-basemap-tiles/arcgis-streets-tile-get/
- https://gisdata.in.gov/server/rest/services/Hosted/Road_Centerlines_of_Indiana_Current/FeatureServer/0
- https://gisdata.in.gov/server/rest/services/Hosted/Address_Points_of_Indiana_Current/FeatureServer/0

## MapNotes v4 native adapter

The Android source now lives in [android](android). It packages the same allowlisted
web assets through the Gradle syncWebAssets task. The WebView retains the original
file:///android_asset/public/index.html origin and storage keys to preserve saved
data. Do not change that origin or clear app/browser storage during an upgrade.

Android backup/save and restore/open use the system Storage Access Framework.
Local and installed cloud document providers appear in the system picker. Writes
are acknowledged after stream close and, where readable, exact read-back validation.
A verified document write does not establish completion of cloud synchronization.
Save and open cancellation leave records intact. Files are limited to 30 MB.

Native provider credentials use Android Keystore AES-GCM encryption in private
preferences. Legacy localStorage credentials migrate only after a successful
secure write. Credentials are excluded from ordinary .mapnotes backups. Browser
provider keys remain device-local browser storage; restrict them with provider
origin/application restrictions and use only authorized accounts.

### Native build and signing

Use JDK 21, Android SDK 34 and the checked-in Gradle 8.7 wrapper:

```powershell
cd android
.\gradlew.bat assembleSandboxDebug lintSandboxDebug
```

The sandbox flavor is com.mapnotes.ministry.v4test, version 4.0.1-test. It is a
separate debug-signed test application. Its data is separate from production.
The production flavor preserves com.mapnotes.ministry, increments versionCode
to 5 and versionName to 4.0.1. Release signing is intentionally unconfigured until
the original MapNotes signing identity is verified. Never install a production
variant over an existing application without matching its signing certificate and
checking that versionCode 5 exceeds the installed version. Do not uninstall.

The supplied source has no signing keys, passwords, real records or credentials.
Only the sandbox debuggable package enables WebView debugging; production disables it.
External top-level HTTPS links open in the browser. The native bridge is restricted
to the packaged application page; remote frames are disabled and mixed content is
blocked. Insets include system bars, display cutouts and the on-screen keyboard.

### Verified v4 checks

- 17 Node logic/core tests plus one Chrome browser regression passed locally.
- Android sandbox build and lint passed (launcher-icon warnings remain).
- Actual live Esri imagery, Indiana street names and address labels rendered in
  Indianapolis, Plainfield, Camby, Avon, Mooresville and Greenwood.
- Synthetic saved properties only were used; no private records were published.

Live screenshots exposed house-label collisions near cell boundaries. Collision
boxes now consider label dimensions and font size in both map engines; they affect
presentation only. The outage regression uses a fresh credential URL so cached
successful tiles cannot turn a complete outage fixture into a partial-outage test.

Current ArcGIS styles and static basemap tiles require authorized account access
and appropriate privileges: https://developers.arcgis.com/documentation/mapping-and-location-services/mapping/basemaps/arcgis-styles/
Use the explicit ArcGIS imagery + Indiana GIS streets provider for public Indiana
street geometry even when an ArcGIS key is configured. Provider + View selection
offers the requested satellite, hybrid and street combinations. Google/CARTO
require authorized credentials; their live credentialed rendering was not tested.

### Migration and rollback

Create and validate a complete private .mapnotes backup before updating. Keep it
off GitHub. The app locks migrated saved markers without changing coordinates,
preserves existing storage keys and retains protected DNC data during restoration.
The backup schema remains version 3 for cross-platform compatibility. To roll back
web assets, revert the release commit and bump the service-worker shell cache;
never delete localStorage/IndexedDB. Android downgrades may be refused by Android;
use a correctly signed forward-version recovery build and restore a validated
backup after review. Keep the pre-restore safety snapshot until verified.

### Signing a verified in-place Android upgrade

Release builds may use an authorized existing identity through environment variables:
MAPNOTES_SIGNING_STORE_FILE, MAPNOTES_SIGNING_STORE_PASSWORD,
MAPNOTES_SIGNING_KEY_ALIAS and MAPNOTES_SIGNING_KEY_PASSWORD.
Keep the keystore and values outside the repository. Setting these variables does
not establish compatibility: compare the installed APK and candidate certificates,
verify the package ID, and require an increasing versionCode before installing.
Use adb install -r only after a validated private backup. Never uninstall or clear
data as an upgrade workaround. The S20+ acceptance session established that its
original installation used the existing local Android Debug certificate; a release
build can retain that exact identity without shipping its key or password in source.
The release variant itself disables application debugging.

Android's document picker uses an opaque binary MIME type for .mapnotes exports
so the operating system preserves the requested extension instead of appending
.json. The payload remains the same versioned JSON/encrypted JSON format.

### Manual cloud apps on Android

If a cloud app is absent from Android's document-provider drawer, use
Share / Export Backup. Android grants the chosen receiving app read access to
only the generated cache file. Select the app/account/folder manually and verify
the resulting upload there. A share-sheet handoff does not prove cloud sync.
Shared cache files are retained temporarily for the receiving app and old files
are pruned after 24 hours when preparing another share. They are not public files.

Restore via Another App uses Android's app chooser with ACTION_GET_CONTENT for
compatible apps. If Dropbox or another app does not offer a compatible picker,
download/export the backup to local storage in that app first and then use
Restore from Device. Both paths validate the backup and require restore review.
No MapNotes cloud account, background upload, or direct Dropbox API is involved.

Physical Galaxy S20+ acceptance additionally verified actual local SAF save with
stream-close/read-back confirmation, native restore of nine synthetic records,
exact record/coordinate/note retention, picker cancellation without record changes,
and Android Keystore read/write/clear. The local .mapnotes filename is now
preserved. Real user-record recovery snapshots remain private and are never part
of repository tests, screenshots or fixtures. Manual cloud-share handoff and full
cloud-file round-trip must be reported separately from local file verification.
