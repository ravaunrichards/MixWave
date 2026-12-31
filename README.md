# MixWave

**MixWave** is an independent DJ performance and music-production platform and a full-page feature inside TIKORA. This repository is the primary application repository. `MixWave_Files` is a separate source-material/reference repository; `MixWave_Chat` is a separately versioned communications module.

## Implemented browser workspace

- Two/four-deck workspace with local audio-file loading, deck transport, cue return, four hot-cue memory/trigger pads per deck, seek, timed loops and decoded-audio waveforms.
- Four-deck routing grouped across the crossfader (A/C left, B/D right), per-deck gain and three-band EQ.
- Master output, crossfader, local BPM estimation and one-tap tempo-ratio sync.
- Built-in filter/echo effects, sampler pads, an IndexedDB-backed imported-file library and manual playlists. The music browser also supports read-only folder access and direct playback from authorized local folders on browsers that implement the File System Access API; source files remain in place.
- Browser audio output selection where `AudioContext.setSinkId` is supported.
- Browser Web MIDI learn/mapping for deck play/pause, cue, loops, crossfader, master volume and deck gain. Mappings are allow-listed and saved locally.
- Five built-in skins (Obsidian, Cobalt, Violet, Amber and Rose). Signed-in preferences synchronize through the existing Supabase Auth user metadata field `mixwave_skin`; local storage is the fallback.
- Local master-mix recording/export through MediaRecorder. The user starts/stops recording explicitly; the resulting audio file downloads to the device.
- LIVE master-audio publishing through the existing TIKORA LiveKit service. The embedded workspace reuses the currently connected TIKORA LIVE room and only publishes when the host application supplies publisher permission. The standalone host path joins the signed-in user's existing LIVE room through the authenticated `livekit-token` service.
- Shared-room participant roster in the embedded workspace. Authorized TIKORA Co-Host/Multi-Guest participants can publish their own MixWave master tracks into the same LIVE room.
- MixWave Chat remains a separately versioned module and reuses TIKORA's existing identity, messaging and media infrastructure.

## Audio privacy and boundaries

- Direct device-folder playback reads files from their original location without copying them into MixWave storage or uploading them. The separate Import Audio workflow intentionally stores a local browser copy in IndexedDB. Neither workflow uploads music files to a server.
- LIVE publishing sends only the processed master audio track when the user explicitly starts publishing into an authorized room.
- Local recording downloads to the device; it does not upload recordings to a cloud bucket or server.
- MIDI mappings are stored in browser-local storage. No SysEx access is requested.
- Browser audio is functional but is not a claim of professional hardware-grade latency.
- Native jog-wheel calibration, motorized platters, MIDI LED feedback, model-specific controller certification, separate headphone cue buses and deterministic multi-output routing are not available in this browser edition.
- Third-party native plug-in hosting, signed external plug-in installation, cloud library sync, stem separation and server-side Egress recording are not implemented.

## Standalone deployment

The Render static service is configured as `mixwave-web` at https://mixwave-web.onrender.com and builds `dist` using Node 24.24.0. The latest verified live deployment is MixWave main commit `ef6f2b1fd673a34a6369820dff9853febe72eb53` (2026-12-29 22:24 UTC). A manual deployment was required because the Git push did not produce a Render auto-deploy event. Verify the public browser runtime after deployment; do not infer end-to-end hardware or LIVE behavior from a successful static build.

Runtime configuration uses the existing TIKORA Supabase project URL and publishable key. No service-role key or LiveKit secret is exposed to the browser.

## Development

Requirements: Node.js 24+, npm.

```sh
git submodule update --init --recursive
npm install
npm run dev
npm run check
npm run build
npm run preview
```

## TIKORA integration

TIKORA pins this repository as the `modules/MixWave` Git submodule and imports `src/MixWaveWorkspace.tsx` into a full-page feature. The integrated workspace receives the canonical TIKORA profile, the existing authenticated Supabase client and the active TIKORA LiveKit room; it does not create another login, Supabase project, LiveKit project, token service or database schema.

The TIKORA LIVE integration was merged in PR #725, and the follow-up waveform/hot-cue integration was merged in PR #727. The final TIKORA source commit `0ff6214b8ce2049638a06009cd55ca7830ab64ed` pins MixWave `ef6f2b1fd673a34a6369820dff9853febe72eb53` and is live in Render deployment `dep-dcq398vlot8c73euut0g`. TIKORA CI (106/106 steps), responsive browser smoke (10/10), Android/website delivery (23/23) and the post-CI deployment workflow passed. The integrated code receives the existing authenticated TIKORA LIVE room, publisher permission, profile and Supabase client. An authenticated browser test that verifies a remote viewer hears the MixWave master track is still required before claiming the full LIVE user journey has passed.

The standalone app uses the same TIKORA Supabase Auth project and account credentials, but browser storage is origin-scoped. A standalone session is not cross-origin single sign-on; the integrated TIKORA feature uses the already-authenticated in-app session directly.

## Reference material and licensing

Use `ravaunrichards/MixWave_Files` as a source-material/reference library only. Inspect each item for compatibility, provenance and license before adapting it. Do not redistribute proprietary third-party skins, plug-ins, fonts, mappings, manuals or media without appropriate rights. Create original MixWave implementations and assets.

## Current completion limits

The browser workspace includes local mixing, decoded-audio deck waveforms, local recording/export, Web MIDI mappings, five built-in skins, LIVE master-audio publishing, TIKORA shared-room participant visibility and permission-scoped direct music-folder browsing where the browser supports it. TIKORA Android adds native Storage Access Framework folder access through its Capacitor bridge. Browser folder APIs and native Android SAF require an explicit user folder selection and may require reauthorization after a removable drive is disconnected. It is not a native desktop DJ engine or a full third-party plug-in ecosystem. Standalone deployment is live at the recorded commit above; TIKORA's integrated release is deployed, but remote-listener LIVE playback and hardware/device matrix testing remain runtime acceptance checks. Native jog-wheel/LED support, separate headphone cue buses, native low-latency routing, third-party plug-in hosting, cloud library sync, stem separation and cross-origin standalone SSO are not implemented. See [Architecture](docs/ARCHITECTURE.md), [Roadmap](docs/ROADMAP.md), [LIVE broadcast](docs/TIKORA_LIVE_BROADCAST.md), [Hardware support](docs/MIXWAVE_HARDWARE.md) and [Skins](docs/MIXWAVE_SKINS.md).
