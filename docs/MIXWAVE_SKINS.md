# MixWave skin library

MixWave ships five built-in skins: Obsidian, Cobalt, Violet, Amber and Rose. The Settings panel applies the selected accent palette to both the standalone application and the embedded workspace.

When a user is signed in, the selected skin is stored in the existing Supabase Auth user metadata field `mixwave_skin`, so the standalone and TIKORA-integrated experiences can use the same preference without a new table or service. The preference is also cached in browser-local storage for quick startup. When no signed-in account is available, the preference remains local to that browser origin.

Only the five allow-listed skin IDs are accepted from account metadata. Arbitrary CSS, URLs, uploaded theme files and executable code are never loaded. The skin library changes presentation tokens only; it does not alter audio, device, account or LIVE permissions.

The Settings panel exposes the synchronization state. If account metadata cannot be updated, the selected skin remains available from local storage and the UI reports that account synchronization is unavailable.
