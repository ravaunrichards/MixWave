# MixWave architecture

## Product boundaries

- **MixWave**: primary standalone DJ performance product in this repository.
- **MixWave_Files**: source-material and reference repository; never the application root.
- **MixWave_Chat**: separate communications module/repository.
- **TIKORA**: host platform for the full-page integrated workspace and the owner of identity, LiveKit rooms, invitations, moderation and platform administration.

## Runtime layers

1. **Presentation** — React/TypeScript standalone and embedded workspaces, responsive controls, settings and skin selection.
2. **Browser audio engine** — Web Audio API deck playback, gain/EQ, crossfader groups, filter/echo processing, local sampler, four hot-cue slots per deck, decoded-audio peak waveform extraction and a shared post-mixer master bus. This is a functional browser implementation, not a guarantee of professional low-latency performance.
3. **Capture adapters** — the master bus can be routed to a MediaStreamAudioDestinationNode for LIVE publishing and local MediaRecorder export. Local recording and LIVE publishing can consume the same stream concurrently. The stream is released only after active consumers finish.
4. **Hardware adapter** — Web MIDI access with learnable Note On and Control Change mappings for transport, cue, loop, crossfader, master and deck gain. Mappings are stored locally; SysEx is not requested.
5. **TIKORA integration** — the embedded component receives the canonical profile, existing Supabase client, active LiveKit room and server-derived publisher capability. It does not create another auth provider, Supabase project, LiveKit project or room-token service.
6. **Native performance engine (not implemented)** — a Tauri desktop shell with a Rust or C++ audio core, platform audio backends, native MIDI/HID, multi-output routing and deterministic low-latency scheduling would be required for hardware-grade performance.
7. **Cloud services** — identity, messaging, media, LIVE rooms, invitations and authorization are owned by TIKORA. Cloud library synchronization, plugin distribution and server-side recording/Egress are not implemented.

## LIVE and multi-DJ behavior

- Standalone MixWave can publish its master mix into an active LIVE room hosted by the signed-in user using the authenticated `livekit-token` service.
- The embedded TIKORA workspace reuses the already-connected TIKORA LiveKit room; it does not mint a second token or create a second media session.
- Publishing is enabled only when the host application indicates the participant has publish permission and the room is connected. The server-issued LiveKit grant remains authoritative.
- TIKORA Co-Host and Multi-Guest workflows own invitations and role grants. Each authorized participant can publish their own MixWave master track into the same room.
- The embedded MixWave LIVE panel displays the other connected participants. Room creation, invitations, audience interaction, gifts, comments and moderation remain in TIKORA LIVE.
- Local deck playback and transport remain independent of chat/realtime transport. A LIVE connection failure must not stop local deck playback.

## Local recording and privacy

- The browser MediaRecorder API records the post-mixer audio stream after explicit user action.
- WebM/Opus is preferred where supported, with an MP4 audio fallback where exposed by the browser.
- The file is downloaded to the user's device. No upload endpoint, cloud bucket or server-side recording service is used by this feature.
- Local audio files imported into the IndexedDB library remain on the device. LIVE publishing sends the processed master audio track only after explicit user action.
- Browser storage quota and memory constrain long recordings and local library size.

## Skin preferences

- Built-in skins are an allow-listed set: Obsidian, Cobalt, Violet, Amber and Rose.
- The selected ID is cached in browser-local storage and synchronized through the existing Supabase Auth user metadata field `mixwave_skin` when a signed-in TIKORA account is available.
- Only known skin IDs are accepted. Arbitrary CSS, URLs, uploaded themes or executable code are not loaded.
- Skin selection changes presentation tokens only; it does not alter audio, device or LIVE permissions.

## Library Center and extensions

The current Library Center includes built-in filter/echo effects. The browser edition does not install arbitrary third-party plug-in code, VST/AU binaries, unsigned mappers or executable skins. A secure extension system would require signed manifests, provenance/license checks, compatibility validation, permission scoping, sandboxing and rollback. Do not represent a built-in effect preset as a third-party plug-in ecosystem.

## Tempo and audio device boundaries

- The browser engine estimates BPM locally from decoded audio and supports one-tap tempo-ratio sync. This is not beatgrid phase alignment or sample-accurate beat sync.
- The browser edition enumerates available audio outputs and uses `AudioContext.setSinkId` where implemented.
- This changes the master output only. Separate headphone cue buses, professional multi-output routing, jog-wheel calibration, motorized platters and MIDI LED feedback require native device support.
- Four decks are routed as two crossfader groups: A/C on the left and B/D on the right. Each deck has independent gain, three-band EQ, low-pass filter and echo send.

## Local music library

The library has two distinct local-source paths. Imported files are stored as audio blobs and metadata in browser IndexedDB, with local search, manual playlists, removal and deck loading; this path makes a local browser copy but does not upload it. Direct device-folder access stores only authorized directory handles in IndexedDB, scans read-only, and retrieves the selected file from its original folder only when loaded into a deck. On supported browsers it uses the File System Access API; in the TIKORA Android app it uses the native Storage Access Framework plugin and persisted read-only URI grants. No file bytes are sent to a server. Directory handles and browser storage are origin-scoped. Permissions may expire or become unavailable when removable media is disconnected. Cloud sync, backup and cross-device library sharing are not implemented.

## TIKORA identity and session contract

The embedded workspace runs inside the TIKORA React tree and receives the host's authenticated Supabase client and user identity directly. This is the integrated SSO path and avoids cross-origin token handoff.

The standalone app authenticates against the same TIKORA Supabase Auth project and accepts the same account credentials, but its browser session is stored on its own origin. Cross-origin SSO and sign-out propagation between the standalone origin and TIKORA origin are not claimed. Privileged keys remain server-side; the browser receives only the publishable key and user session.

## Chat module

MixWave Chat is maintained in the separate `MixWave_Chat` repository and included as a nested module. It reuses the host-provided TIKORA Supabase client, canonical user identity and existing messaging/call records, policies, RPCs and LiveKit token Edge Function; it does not create another auth provider, Supabase project, LiveKit project or competing messaging schema.

The implemented Chat source includes one-to-one and group text messaging, realtime updates, read receipts, private attachments and one-to-one/group voice-video call UI. Live multi-account/device attachment and calling tests, invitation/reconnection behavior, signed-URL expiry/revocation and server-enforced attachment-size boundaries remain separate verification items.

## Release and operational boundaries

- MixWave main CI has passed dependency audit, TypeScript, unit tests and production build for the latest merged source.
- The standalone Render static service is live at MixWave main commit `ef6f2b1fd673a34a6369820dff9853febe72eb53` (deployment `dep-dcq3620n74is73ebuasg`). The Git push did not trigger an automatic deployment; a manual deploy was required. Keep monitoring auto-deploy and verify the public runtime after each release.
- TIKORA PR #725 (LIVE bridge) and PR #727 (decoded waveforms and hot cues) are merged. TIKORA commit `0ff6214b8ce2049638a06009cd55ca7830ab64ed` pins MixWave `ef6f2b1fd673a34a6369820dff9853febe72eb53` and is live in Render deployment `dep-dcq398vlot8c73euut0g`. TIKORA CI (106/106), responsive browser smoke (10/10) and Android/website delivery (23/23) passed. Remote-listener verification of MixWave master audio, local recording playback, multi-DJ publisher permissions and supported device/browser combinations remain production acceptance checks.
