# MixWave

**MixWave** is an independent DJ performance and music-production platform and a full-page feature inside TIKORA. This repository is the primary application repository. `MixWave_Files` is a separate source-material/reference repository; `MixWave_Chat` is a separately versioned communications module.

## Implemented browser workspace

- Two/four-deck workspace with local audio-file loading, deck transport, cue return, seek and timed loops.
- Four-deck routing grouped across the crossfader (A/C left, B/D right), per-deck gain and three-band EQ.
- Master output, crossfader, local BPM estimation and one-tap tempo-ratio sync.
- Built-in filter/echo effects, sampler pads, local music library, IndexedDB persistence and manual playlists.
- Browser audio output selection where `AudioContext.setSinkId` is supported.
- Browser Web MIDI learn/mapping for deck play/pause, cue, loops, crossfader, master volume and deck gain. Mappings are allow-listed and saved locally.
- Five built-in skins (Obsidian, Cobalt, Violet, Amber and Rose). Signed-in preferences synchronize through the existing Supabase Auth user metadata field `mixwave_skin`; local storage is the fallback.
- Local master-mix recording/export through MediaRecorder. The user starts/stops recording explicitly; the resulting audio file downloads to the device.
- LIVE master-audio publishing through the existing TIKORA LiveKit service. The embedded workspace reuses the currently connected TIKORA LIVE room and only publishes when the host application supplies publisher permission. The standalone host path joins the signed-in user's existing LIVE room through the authenticated `livekit-token` service.
- Shared-room participant roster in the embedded workspace. Authorized TIKORA Co-Host/Multi-Guest participants can publish their own MixWave master tracks into the same LIVE room.
- MixWave Chat remains a separately versioned module and reuses TIKORA's existing identity, messaging and media infrastructure.

## Audio privacy and boundaries

- Local playback and library imports remain on the device; MixWave does not upload local music files.
- LIVE publishing sends only the processed master audio track when the user explicitly starts publishing into an authorized room.
- Local recording downloads to the device; it does not upload recordings to a cloud bucket or server.
- MIDI mappings are stored in browser-local storage. No SysEx access is requested.
- Browser audio is functional but is not a claim of professional hardware-grade latency.
- Native jog-wheel calibration, motorized platters, MIDI LED feedback, model-specific controller certification, separate headphone cue buses and deterministic multi-output routing are not available in this browser edition.
- Third-party native plug-in hosting, signed external plug-in installation, cloud library sync, stem separation and server-side Egress recording are not implemented.

## Standalone deployment

The Render static service is configured as `mixwave-web` at https://mixwave-web.onrender.com and builds `dist` using Node 24.24.0. The service has automatic deployment enabled, but its latest recorded live deployment is older than the current main branch. Render has not recorded a new build/deploy event for the recent merged commits, so the current source changes must not be described as live on that URL until the Render GitHub auto-deploy integration is repaired and the deployed revision is verified.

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

The latest complete TIKORA integration is in PR #725 and includes the LIVE room bridge, MIDI mapping, local recording/export, account-synced skins and shared-room participant roster. That PR must be merged and the TIKORA deployment verified before the integration is considered production-released.

The standalone app uses the same TIKORA Supabase Auth project and account credentials, but browser storage is origin-scoped. A standalone session is not cross-origin single sign-on; the integrated TIKORA feature uses the already-authenticated in-app session directly.

## Reference material and licensing

Use `ravaunrichards/MixWave_Files` as a source-material/reference library only. Inspect each item for compatibility, provenance and license before adapting it. Do not redistribute proprietary third-party skins, plug-ins, fonts, mappings, manuals or media without appropriate rights. Create original MixWave implementations and assets.

## Current completion limits

The browser workspace has working local mixing, local recording, Web MIDI mapping, built-in skins, LIVE master-audio publishing and a TIKORA shared-room integration. It is not yet a native desktop DJ engine or a full third-party plug-in ecosystem. The standalone production deployment and the latest TIKORA integration are not yet verified live. See [Architecture](docs/ARCHITECTURE.md), [Roadmap](docs/ROADMAP.md), [LIVE broadcast](docs/TIKORA_LIVE_BROADCAST.md), [Hardware support](docs/MIXWAVE_HARDWARE.md) and [Skins](docs/MIXWAVE_SKINS.md).
