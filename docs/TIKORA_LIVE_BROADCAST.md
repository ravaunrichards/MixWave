# MixWave LIVE audio publishing

MixWave can publish the post-mixer master output into an existing TIKORA LIVE room. It does not create a second LiveKit project or bypass TIKORA room authorization.

## TIKORA embedded workspace

The embedded workspace receives the already-authenticated TIKORA LiveKit Room instance and a boolean derived from the active room's server-authorized publisher role. Publishing is available only while that room is connected and the caller has publishing permission. The master output is captured with a MediaStreamAudioDestinationNode and published as a LiveKit audio track. The existing local audio output remains connected, so the DJ can continue monitoring locally.

When publishing stops, MixWave unpublishes the track and stops/releases the capture stream. Unmount cleanup also unpublishes the track. A disconnected room or revoked publisher state must not be treated as a successful broadcast.

## Standalone workspace

The standalone app requires the same signed-in TIKORA account and an already-live room hosted by that account. It queries the authenticated user's active live_rooms row and invokes the existing livekit-token Edge Function. That function remains the authority for host/participant membership and token grants. The browser never receives LiveKit API credentials. Standalone co-host/guest publishing is not exposed by this host-only room-discovery workflow; use the embedded TIKORA workspace for those roles.

## Data and privacy

- Local music files stay in the browser's local library.
- Only the real-time mixed audio stream is published after the user explicitly starts broadcasting.
- No local music file is uploaded by this feature.
- No new Supabase project, LiveKit project, API key, or migration is introduced.
- LiveKit credentials and connectivity must be valid in the existing TIKORA provider configuration for end-to-end publishing to succeed.

## Verification

The unit test tests/live-broadcast-bridge.test.mjs verifies that the master bus is connected to one reusable capture destination and that stopping capture disconnects the destination and stops its tracks. Repository CI additionally runs TypeScript checking, the full unit suite, and the production build.

## Local recording and export

The Broadcast workspace also records the post-mixer master stream locally with the browser MediaRecorder API. The user explicitly starts and stops recording; the completed audio is downloaded to the device as WebM/Opus where supported, with an MP4 audio fallback where the browser exposes it. Recording and LIVE publishing can use the same master capture stream concurrently. Closing the workspace finalizes the recording before the capture destination is released. No audio file is uploaded to Supabase, LiveKit or another server by this recording feature.

## Multi-DJ collaboration through TIKORA LIVE

The embedded MixWave workspace reuses the active TIKORA LiveKit room. DJs can be invited through TIKORA's existing Co-Host and Multi-Guest workflows; each participant who receives server-authorized publish permission can publish their own MixWave master mix into the same room. The MixWave LIVE panel displays the other connected room participants and refreshes the roster on participant join/leave events. Room creation, invitations, role grants, audience interaction and moderation remain owned by TIKORA LIVE rather than duplicated inside MixWave.
