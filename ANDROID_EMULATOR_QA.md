# Android 4.0.2 emulator verification

The dedicated API 33 QA emulator (MapNotes_v4_API33_QA, emulator-5558) boots and runs MapNotes. Existing AVD data was preserved. ADB connection was repaired using a supported port and the emulator's legacy ADB transport. All new device tests used only this emulator and nine synthetic records.

## Passed

- 20 shared core, application and Chromium regression tests; signed production and sandbox builds; Android sandbox lint.
- Native save, stream close and provider read-back; correct .mapnotes extension; cancelled save/restore; invalid JSON and oversized input rejection.
- Password-encrypted backup interoperability, wrong-password rejection and checksum rejection without modifying records.
- Merge, complete and selective restore. Complete restore matches the incoming IDs, coordinates, status icons, notes, tags, titles and addresses. Selective restore retains unselected hours/preferences and protected DNC state.
- Android process reclamation while the document picker is open: restore returns to visible review before application; interrupted save clearly reports that writing did not occur. Existing records remain stored and locked.
- Native Keystore credential write/read/clear using synthetic values.
- Live satellite imagery, Indiana streets and house labels; provider and zoom changes preserve saved coordinates.
- Touch-drag protection for saved markers; deliberate relocation confirmation, draft/cancel/save, timestamp and automatic relocking.
- Portrait/landscape and a tablet-sized 962-pixel CSS viewport; nine markers retained; no horizontal overflow.
- Software keyboard focus and resize: viewport height 778 -> 499 CSS pixels, then restored. Records remain locked.

The process-reclamation tests found a callback delivery bug. Native results now wait for the trusted app page to initialize, and import/results reveal the backup panel after recreation. Pending backup bytes are not placed in Android's saved-instance Bundle. An interrupted save asks the user to export again rather than claiming success.

## Scope

The production package remains com.mapnotes.ministry; 4.0.2 uses versionCode 6. The locally signed candidate matches the existing release certificate. Signing keys and real backups are excluded from the repository.

The physical phone was not used for these tests. Its exact post-upgrade real-record export comparison remains deferred. Manual Dropbox roundtrip was verified earlier on the phone using synthetic records; emulator tests do not establish automatic cloud synchronization, direct Dropbox SAF availability, physical-tablet behavior, or iOS acceptance.
