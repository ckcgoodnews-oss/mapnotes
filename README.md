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
Import replaces the current records; export a backup first if you have entered new ones.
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

No build command, dependency installation, API key, or custom domain is required for the default ArcGIS view.
Optional Google Maps mode requires your own Google configuration and internet access.

## Map controls

The app requests location at startup. The target button retries GPS centering. View switches between Satellite + streets, Satellite, and Street map. Clear Area deletes saved pins within a drawn box only after count confirmation, preserving other records and service hours. Help opens the bundled usage guide, which is also cached for offline access.
