# MixWave

**MixWave** is an independent DJ performance and music-production platform, with a full-page integration planned for TIKORA. This repository is the primary application repository. `MixWave_Files` is a separate source-material and reference repository; `MixWave_Chat` is a separate communications product.

## Current foundation

This repository starts with a browser-based, local-first DJ workspace:
- Two/four independent audio decks with local audio-file loading and grouped crossfader routing.
- Persistent local music library using IndexedDB, searchable tracks and manual playlists.
- Load library tracks directly into either deck; imported audio stays on the device.
- Play, pause, cue-to-start, track position and seek controls.
- Per-deck gain and three-band EQ.
- Master crossfader and master output control.
- Four local sampler pads with trigger/stop controls and per-pad volume.
- Original built-in filter/echo effect presets in the Library Center.
- Browser audio output device selection where the browser supports it.
- Local BPM estimation and one-tap tempo-ratio sync between loaded decks.
- MixWave Chat as a separately versioned module with TIKORA-backed direct and group messaging (standalone page at `/chat/`).
- Web Audio routing isolated from UI state.
- Responsive workspace and accessible controls.
- No audio files are uploaded to a server by this local playback path.

## Standalone deployment

The standalone static site is deployed as the Render service `mixwave-web` at https://mixwave-web.onrender.com. It builds with Node 24.24.0 using `npm install && npm run build` and publishes `dist`. Runtime configuration uses the existing TIKORA Supabase project URL and publishable key; no service-role key or LiveKit secret is exposed to the browser.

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

## Architecture direction

The browser workspace is the first executable foundation, not a claim of professional hardware-grade latency. The product architecture is designed to evolve into a desktop application with a native audio engine (Tauri shell with a Rust or C++ audio core), while cloud services handle identity, library metadata, collaboration, chat and broadcasting.

See [Architecture](docs/ARCHITECTURE.md), [Roadmap](docs/ROADMAP.md), and [Security](docs/SECURITY.md).

## TIKORA integration

TIKORA pins this repository as the `modules/MixWave` Git submodule and imports the shared `src/MixWaveWorkspace.tsx` component into a full-page feature. The embedded workspace runs inside TIKORA's React context and receives the canonical TIKORA profile; it does not create a second login or transfer session tokens across origins. TIKORA remains the owner of the authenticated session and existing Supabase/LiveKit projects. No new MixWave Supabase project, LiveKit project, or database migrations are created by this UI integration.

The standalone MixWave app remains independently deployable and can authenticate against the same TIKORA Supabase Auth project using the same account credentials. Browser storage is origin-scoped, so a standalone session is not represented as cross-origin single sign-on; the integrated TIKORA feature uses the already-authenticated in-app session directly. Cloud library sync, broadcast and collaboration APIs remain future work until they are implemented and verified.

## Resource repository

Use `ravaunrichards/MixWave_Files` as a reference/source-material library only. Inspect each item for compatibility, provenance and license before adapting it. Do not redistribute proprietary third-party skins, plug-ins, fonts, mappings, manuals or media without appropriate rights. Create original MixWave implementations and assets.

## Status

This is the initial application foundation. Native low-latency audio, hardware certification, cloud services, chat, broadcasting, Library Center, administration and TIKORA integration remain roadmap work and must not be represented as production-complete.
