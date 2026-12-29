# MixWave

**MixWave** is an independent DJ performance and music-production platform, with a full-page integration planned for TIKORA. This repository is the primary application repository. `MixWave_Files` is a separate source-material and reference repository; `MixWave_Chat` is a separate communications product.

## Current foundation

This repository starts with a browser-based, local-first DJ workspace:
- Two independent audio decks with local audio-file loading.
- Play, pause, cue-to-start, track position and seek controls.
- Per-deck gain and three-band EQ.
- Master crossfader and master output control.
- Web Audio routing isolated from UI state.
- Responsive workspace and accessible controls.
- No audio files are uploaded to a server by this local playback path.

## Development

Requirements: Node.js 20.19+ or 22.12+, npm.

```sh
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

The standalone product remains independently usable. The future TIKORA integration must use TIKORA's existing authentication, profile, Supabase and LiveKit services through server-side configuration and shared contracts. It must not create duplicate identity or LiveKit projects. Integration is not considered complete until tested in the actual TIKORA application.

## Resource repository

Use `ravaunrichards/MixWave_Files` as a reference/source-material library only. Inspect each item for compatibility, provenance and license before adapting it. Do not redistribute proprietary third-party skins, plug-ins, fonts, mappings, manuals or media without appropriate rights. Create original MixWave implementations and assets.

## Status

This is the initial application foundation. Native low-latency audio, hardware certification, cloud services, chat, broadcasting, Library Center, administration and TIKORA integration remain roadmap work and must not be represented as production-complete.
