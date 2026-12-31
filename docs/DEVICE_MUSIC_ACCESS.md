# Device Music Access

## Product behavior

MixWave exposes two separate ways to use music stored on a user's device:

1. **Direct folder access** — read-only browsing from the original folder or removable drive. Files are not copied into MixWave's IndexedDB library and are never uploaded.
2. **Import Audio** — an explicit, separate workflow that stores a local browser copy in IndexedDB. This remains available for users who want a browser-managed collection.

Direct device tracks can be loaded into any active MixWave deck. The DJ engine receives a File object only for the selected track; the original file is not modified.

## Browser implementation

The src/library/DeviceMusicLibrary.ts module uses the File System Access API where available:

- The user selects a directory using the browser's folder picker.
- MixWave requests read-only permission and stores the directory handle in a dedicated IndexedDB store.
- Scans are limited to the selected folder and its descendants (maximum depth 12 and 10,000 tracks per scan).
- The app scans again on startup and when the page becomes visible, but only when the browser reports that permission is already granted.
- A user-initiated Scan & Reconnect action can request permission again.
- Removing a folder forgets its handle; it does not delete any music from the device.

The browser does not grant silent access to the entire device. Users must explicitly select folders. Browser support and permission persistence vary by operating system and browser. Removable storage may need to be selected again after disconnection.

## TIKORA Android implementation

The TIKORA Android app uses the native TikoraMusicLibrary Capacitor plugin:

- Android's Storage Access Framework presents the system folder picker.
- The app requests a persistable read-only URI grant for the selected folder.
- Folder references are stored in app-private SharedPreferences.
- The plugin enumerates audio files through DocumentsContract, reads basic metadata with MediaMetadataRetriever, and returns local content URIs.
- MixWave converts the selected content URI through Capacitor's local file bridge and fetches the selected file into memory for deck playback.
- No broad shared-storage permission is requested. The plugin never writes, renames, or deletes source files.

The native Android plugin is wired by scripts/prepare-android.mjs and registered in MainActivity. It must be included in the TIKORA Android build and tested on physical devices with internal storage, USB OTG and removable SD storage where supported by the device and file provider.

## Compatibility boundaries

- Chromium browsers that implement the File System Access API can use persistent folder browsing after explicit permission.
- Browsers without the API can still use Import Audio to select individual files, but cannot offer persistent folder scanning through this browser implementation.
- The TIKORA Android native SAF bridge supports Android devices and document providers that expose browsable storage. USB OTG and SD-card access depend on device hardware and the provider's SAF implementation.
- A native iOS folder/document-provider bridge is not included in this change. iOS users can use the supported system file picker for individual files until a dedicated iOS implementation is added.
- DRM-protected files and codecs not supported by the browser audio decoder may not play.
- Folder names, file names, paths, file sizes, modification dates and available media metadata are read locally. This implementation does not create cloud library sync or cross-device library sharing.

## Privacy and safety

- Default access is read-only.
- No background scan occurs outside folders explicitly selected by the user.
- No audio files are uploaded.
- No source file is changed or deleted.
- The app does not request broad Android storage permissions.
- A missing or disconnected drive is reported as unavailable; the library does not interpret it as a deletion request.
