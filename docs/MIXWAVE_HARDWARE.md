# MixWave browser MIDI and hardware compatibility

## Supported browser MIDI mapping

The Audio Devices workspace can request Web MIDI access (without SysEx permission) on compatible secure-context desktop browsers. A connected input can learn one message for each of these actions:

- Play/pause Deck A and Deck B
- Return to cue on Deck A and Deck B
- Toggle loops on Deck A and Deck B
- Crossfader
- Master volume
- Deck A and Deck B gain

Bindings are keyed by MIDI message type, channel and controller/note number. They are saved in browser-local storage only. The user must explicitly enable MIDI access and learn each control. Continuous controls use MIDI Control Change values; momentary controls use Note On or positive Control Change events.

## Known platform boundaries

- Web MIDI is not available in every browser or mobile environment. Browser support, HTTPS/secure-context requirements, operating-system permissions and device drivers determine availability.
- The current implementation does not claim jog-wheel calibration, motorized platter support, MIDI LED feedback, SysEx integration or hardware certification.
- The browser audio engine provides one master output route. Separate headphone cue buses, professional multi-channel routing and deterministic low-latency hardware scheduling require a native desktop audio engine.
- No controller data or music files are uploaded by MIDI mapping. The learned bindings remain local to the browser profile.
