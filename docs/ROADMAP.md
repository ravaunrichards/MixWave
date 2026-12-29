# MixWave delivery roadmap

This roadmap records the complete target scope. A listed item is not complete until implemented and tested.

## Foundation
- [x] Establish the main application repository and standalone React/TypeScript workspace.
- [x] Implement initial two-deck local audio loading and playback controls.
- [x] Implement deck gain, three-band EQ, master gain and crossfader.
- [x] Add automated unit tests for audio math and run them in CI.\n- [ ] Add component/browser-level audio tests and accessibility audit.
- [ ] Add browser-level audio tests and accessibility audit.

## DJ performance engine
- [ ] Native desktop shell and low-latency audio engine.
- [x] Four independent decks with two-deck/four-deck display mode and A/C versus B/D crossfader groups.
- [x] Local BPM estimation and one-tap tempo-ratio sync between decks.
- [ ] Beatgrid phase alignment, key detection, quantization and sample-accurate beat sync.
- [x] Basic single cue point and timed loop controls in the two-deck browser foundation.\n- [ ] Hot cues, beat jump, slip mode and scratching/jog control.
- [ ] Master, channel, headphone cue and multi-output routing.
- [x] Per-deck low-pass filter and echo effect controls.
- [ ] Full effects rack, beat-synced chains, additional effects and transitions.
- [ ] Sampler banks, one-shots, loops, recording and sample editing.
- [ ] Stem separation, AutoMix and set recording/export.

## Music library
- [x] Local audio import, IndexedDB blob persistence, track search, manual playlists, remove and load to either deck.
- [ ] Track indexing, artist/album metadata, artwork, waveform analysis and duplicate detection.
- [ ] Playlist folders, smart playlists, history, favorites, import/export and cloud sync/backup.

## Hardware and customization
- [x] Browser audio output enumeration and best-effort master output routing where `AudioContext.setSinkId` is supported.
- [ ] Native audio device discovery, calibration, multi-output routing and headphone cueing.
- [ ] MIDI/HID mapping editor, MIDI learn, LED feedback and controller profiles.
- [ ] Model-specific validation for Pioneer/AlphaTheta, Denon, Numark, Native Instruments, Hercules, Rane, Reloop, Allen & Heath and Akai devices.
- [ ] Original MixWave skins, layouts, themes, visualizers and accessible scaling.
- [ ] Cache manager, diagnostics, update center and backup manager.

## Library Center
- [x] Original built-in filter/echo preset catalog with per-deck application.
- [ ] Versioned installable catalog for skins, third-party effects/plug-ins, mappers, controller profiles, samples, sound effects, visualizers, themes, layouts and presets.
- [ ] Preview, provenance, license, compatibility, install/enable/disable/update/uninstall/rollback.
- [ ] Signed extension manifests and sandboxing/permission model.

## Social, chat and broadcast
- [x] Integrate the separate MixWave_Chat repository as a nested module.
- [x] One-to-one and group text messaging, realtime updates and direct-message read receipts using existing TIKORA tables and RLS.
- [x] Private image, video and audio attachments for direct and group conversations using existing private TIKORA media storage and expiring signed URLs.
- [x] One-to-one voice/video calling using existing TIKORA call records and authenticated LiveKit token service.
- [x] Group voice/video call UI using existing TIKORA group-call tables, protected RPCs and authenticated LiveKit token service.
- [ ] Live multi-account/device attachment and call tests, invitation/reconnect/failure recovery, signed-URL expiry and membership-revocation tests.
- [ ] Server-enforced per-attachment Chat size limit; the current 25 MB client guard is not a server-side security boundary.
- [ ] Communities, channels, roles, moderation and reporting.
- [ ] Live DJ audience chat, song requests, multi-DJ collaboration and session handoff.
- [ ] Screen sharing, device selection, call history and advanced room quality controls.
- [ ] Notifications, presence, blocking UX, privacy controls, admin tooling and entitlement integration.
- [ ] End-to-end encryption only after a vetted protocol and key-management design is implemented.
- [ ] Keep chat/network failures isolated from the audio engine.

## TIKORA integration and operations
- [x] Full-page MixWave entry in TIKORA navigation through the shared Git submodule component.
- [x] Reuse the active TIKORA authentication context and canonical profile in the integrated workspace.
- [ ] Connect future cloud library, collaboration and broadcast APIs to TIKORA's existing Supabase and LiveKit services.
- [ ] Admin Centre controls and permission checks.
- [ ] Preserve existing TIKORA Merchant & Payments functionality if monetization is added.
- [ ] Versioned migrations, CI/CD, health checks, monitoring, security review and production verification.

## Release gate

A release is not production-ready until audio playback, device routing, library persistence, permissions, security, reconnect behavior, concurrency, browser/desktop compatibility, build pipelines and deployed runtime are verified. Deployment success alone is insufficient.
