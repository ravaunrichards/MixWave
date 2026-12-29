# MixWave delivery status

This document distinguishes implemented browser capabilities from features that are not present in the current release. A capability is not considered production-released until its deployed runtime and critical workflows are verified.

## Implemented browser foundation

- [x] Main standalone React/TypeScript application repository and shared workspace component.
- [x] Two/four-deck browser DJ workspace with local audio loading and transport.
- [x] Four independent decks routed as A/C and B/D crossfader groups.
- [x] Per-deck gain, three-band EQ, master gain and crossfader.
- [x] Cue return, seek, timed loops and four hot-cue slots per deck.
- [x] Decoded-audio waveform peaks rendered from each loaded track (not decorative placeholder bars).
- [x] Local BPM estimation and one-tap tempo-ratio sync.
- [x] Built-in filter/echo effects and sampler pads.
- [x] IndexedDB local audio library, search, manual playlists and loading to decks.
- [x] Browser audio output enumeration and best-effort master output routing.
- [x] MixWave Chat as a separate nested module using TIKORA identity and services.
- [x] Responsive standalone and embedded workspace with Settings panel.
- [x] Local master-mix recording/export using MediaRecorder; download to device, no server upload.
- [x] Web MIDI learn/mapping for deck play/pause, cue, loop, crossfader, master and deck gain.
- [x] Five built-in skins with allow-listed Supabase user-metadata synchronization and local fallback.
- [x] LIVE master-audio publishing through the existing TIKORA LiveKit service.
- [x] Embedded workspace reuse of the current authenticated TIKORA LIVE room and server-derived publish permission.
- [x] Shared TIKORA Co-Host/Multi-Guest room participation with a visible participant roster.

## Not implemented in the current browser release

- [ ] Native desktop shell and native low-latency audio engine.
- [ ] Beatgrid phase alignment, key detection, quantization and sample-accurate beat sync.
- [ ] Jog wheels, scratching, motorized platters, LED feedback and model-specific controller certification.
- [ ] Native multi-output routing and separate headphone cue buses.
- [ ] Third-party plug-in installation/hosting, signed extension catalog, sandboxing and rollback.
- [ ] Cloud library sync, backup, track metadata enrichment, artwork, smart playlists and cross-device library sharing.
- [ ] Stem separation, AutoMix, advanced production tools and collaborative track review.
- [ ] Server-side LiveKit Egress recording, cloud replay and long-duration recording verification.
- [ ] Cross-origin standalone SSO/sign-out propagation. The integrated TIKORA workspace uses the host session directly; standalone browser sessions remain origin-scoped.
- [ ] Full MixWave Admin Centre controls for licensing, plugin/skin distribution, diagnostics, device management and entitlements.

## Verification and release status

- [x] MixWave CI: dependency audit, TypeScript, unit tests and production build pass on the latest merged main revision.
- [x] Standalone Render deployment: deployment `dep-dcq3620n74is73ebuasg` is live at MixWave main commit `ef6f2b1fd673a34a6369820dff9853febe72eb53`. The auto-deploy webhook did not fire for the merged source; a manual deploy was required.
- [x] TIKORA LIVE bridge PR #725 and waveform/hot-cue integration PR #727 merged.
- [x] TIKORA CI (106/106), responsive browser smoke (10/10), Android/website delivery (23/23) and post-CI deployment workflow passed.
- [x] TIKORA Render frontend deployment `dep-dcq398vlot8c73euut0g` is live with commit `0ff6214b8ce2049638a06009cd55ca7830ab64ed`, pinning MixWave `ef6f2b1fd673a34a6369820dff9853febe72eb53`.
- [ ] Authenticated end-to-end verification that a remote viewer hears the MixWave master track, plus playable local recording export and multi-DJ publisher/revocation tests.
- [ ] Browser/device matrix verification for Web MIDI and output routing; Web MIDI is not supported in every mobile browser.
- [ ] Verify standalone and integrated account preference synchronization; standalone browser sessions are origin-scoped and cross-origin sign-out propagation is not implemented.

## Release gate

Do not call MixWave production-complete until the standalone and TIKORA deployments are on the verified commits, the LIVE master track is heard by a remote viewer in an authorized session, local recording exports a playable file, multi-DJ publisher permissions are validated, and all supported browser/device workflows pass. Native-only capabilities must be clearly separated from the browser edition.
