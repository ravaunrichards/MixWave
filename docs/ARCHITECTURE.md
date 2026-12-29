# MixWave architecture

## Product boundaries

- **MixWave**: primary standalone DJ performance product in this repository.
- **MixWave_Files**: source-material and reference repository; never the application root.
- **MixWave_Chat**: separate communications module/repository.
- **TIKORA**: host platform for a full-page MixWave integration.

## Runtime layers

1. **Presentation** — React/TypeScript workspaces and accessible controls.
2. **Browser audio adapter (initial)** — Web Audio API local playback, deck gain/EQ and crossfader. This is a functional browser foundation, not a guarantee of professional low-latency performance.
3. **Native performance engine (target)** — Tauri desktop shell with Rust or C++ audio core, platform audio backends, native MIDI/HID and device routing. Playback must remain stable when cloud/chat services fail.
4. **Cloud services (planned)** — account/profile integration, synced metadata and playlists, Library Center, licensing, collaboration and administration.
5. **Realtime media (planned)** — LiveKit for voice/video/broadcast collaboration through server-issued tokens. Media services must not own or interrupt local deck playback.

## Library Center

The initial Library Center contains original built-in filter/echo presets that apply to a selected deck. It does not yet install third-party plug-ins, skins or controller mappings; those require signed manifests, compatibility validation and license review.

## Tempo analysis

The browser engine estimates BPM locally from the first 90 seconds of decoded audio using an onset-energy envelope and autocorrelation. One-tap sync adjusts playback rate to the selected reference deck within a safe 0.5×–1.5× range. This is tempo-ratio matching, not beatgrid phase alignment or sample-accurate beat sync.

## Device output

The browser edition enumerates available audio outputs and uses `AudioContext.setSinkId` when the browser implements it. This changes the master output only; it is not a replacement for native multi-output routing, headphone cue buses, MIDI/HID controllers or model-specific hardware certification.

## Local music library

The first library implementation stores imported audio blobs and metadata in browser IndexedDB. Track import, local search, manual playlists, removal and loading into either deck are available without uploading the audio file. Storage is origin-scoped and subject to browser quota/eviction; cloud sync, backup, metadata enrichment and cross-device library sharing are not yet implemented.

## Audio rules

- Audio graph and transport state are isolated in `src/audio`.
- User gesture is required to start/resume AudioContext.
- Local files are decoded in memory and are not uploaded by the initial local playback path.
- Audio nodes use short target ramps to reduce abrupt gain changes.
- Four decks are routed as two crossfader groups: A/C on the left and B/D on the right. Each deck has independent gain, three-band EQ, low-pass filter and echo send.
- Native engine migration must preserve the UI-facing deck contract while moving timing-critical processing out of the browser.

## TIKORA integration contract

TIKORA includes this repository as the `modules/MixWave` Git submodule and imports `src/MixWaveWorkspace.tsx` into a full-page feature. The shared component runs in the host React tree, so it receives the canonical profile and TIKORA's existing authenticated application context without a cross-origin token handoff. TIKORA remains the owner of identity, Supabase and LiveKit. No duplicate Supabase project, LiveKit project or MixWave-specific auth database is created.

The standalone entry point uses the same TIKORA Supabase Auth project and account credentials, but its browser session is stored on its own origin; cross-origin SSO is not claimed. Future cloud APIs must accept the TIKORA session through a server-side, least-privilege contract. Privileged keys remain server-side.

## Chat module

MixWave Chat is maintained in the separate `MixWave_Chat` repository and included as a nested module. It reuses the host-provided TIKORA Supabase client, canonical user identity and existing messaging/call records, policies, RPCs and LiveKit token Edge Function; it does not create another auth provider, Supabase project, LiveKit project or competing messaging schema.

The implemented Chat source now includes:
- One-to-one and group text messaging, realtime updates and direct-message read receipts.
- Private image, video and audio attachments in direct and group conversations, using the existing private `tikora-media` bucket, sender/member path contracts and expiring signed URLs.
- One-to-one voice/video calling and group voice/video call UI, using TIKORA-owned call records, protected RPCs and the existing authenticated `livekit-token` function.

Automated CI has passed for the current Chat revision and the MixWave host integration. Live multi-account/device attachment and calling tests, invitation/reconnection behavior, signed-URL expiry and revocation, and the server-enforced Chat-specific attachment size boundary remain unverified or incomplete. The current client-side attachment limit is 25 MB; it is not a server-side security boundary. Do not represent these runtime checks as passed until performed against authorized accounts and devices.

## Module boundaries

- DJ playback/mixing is independent from chat, broadcast UI, discovery and cloud synchronization.
- MixWave Chat remains separately deployable and may be embedded as a feature.
- Broadcast and collaboration consume a stable audio output/mix bus; their outages must not stop local playback.
- Library Center installs only signed, compatible, permission-scoped extensions. Untrusted native plug-ins are not loaded into the audio process.
