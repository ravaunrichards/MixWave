import { useEffect, useRef, useState } from "react";
import type { DjEngine } from "../audio/DjEngine";
import { decodeMidiMessage, findMidiBinding, type MidiAction, type MidiBinding } from "../audio/midi";
import "./audio-devices.css";

type MidiInput = {
  id: string;
  name: string | null;
  state: string;
  onmidimessage: ((event: { data: Uint8Array }) => void) | null;
};
type MidiAccess = {
  inputs: Map<string, MidiInput>;
  onstatechange: (() => void) | null;
};
type MidiNavigator = Navigator & {
  requestMIDIAccess?: (options?: { sysex?: boolean }) => Promise<MidiAccess>;
};
type Props = { engine: DjEngine; onMidiAction: (action: MidiAction, value: number) => void };

const MIDI_STORAGE_KEY = "mixwave-midi-bindings-v1";
const MIDI_ACTIONS: { action: MidiAction; label: string; kind: "button" | "continuous" }[] = [
  { action: "play-a", label: "PLAY / PAUSE DECK A", kind: "button" },
  { action: "play-b", label: "PLAY / PAUSE DECK B", kind: "button" },
  { action: "cue-a", label: "RETURN TO CUE A", kind: "button" },
  { action: "cue-b", label: "RETURN TO CUE B", kind: "button" },
  { action: "loop-a", label: "TOGGLE LOOP A", kind: "button" },
  { action: "loop-b", label: "TOGGLE LOOP B", kind: "button" },
  { action: "crossfader", label: "CROSSFADER", kind: "continuous" },
  { action: "master", label: "MASTER VOLUME", kind: "continuous" },
  { action: "gain-a", label: "DECK A GAIN", kind: "continuous" },
  { action: "gain-b", label: "DECK B GAIN", kind: "continuous" },
];

export default function AudioDevicesPanel({ engine, onMidiAction }: Props) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState("default");
  const [available, setAvailable] = useState(true);
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [midiReady, setMidiReady] = useState(false);
  const [midiInputs, setMidiInputs] = useState<{ id: string; name: string | null }[]>([]);
  const [selectedMidiInput, setSelectedMidiInput] = useState("");
  const [midiMappings, setMidiMappings] = useState<MidiBinding[]>([]);
  const [midiLoaded, setMidiLoaded] = useState(false);
  const [learningAction, setLearningAction] = useState<MidiAction | null>(null);
  const [midiMessage, setMidiMessage] = useState("");
  const [midiError, setMidiError] = useState("");
  const midiAccessRef = useRef<MidiAccess | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (!navigator.mediaDevices?.enumerateDevices) {
        if (active) setAvailable(false);
        return;
      }
      try {
        const all = await navigator.mediaDevices.enumerateDevices();
        if (active) {
          setDevices(all.filter(device => device.kind === "audiooutput"));
          setAvailable(true);
        }
      } catch {
        if (active) setAvailable(false);
      }
    };
    void refresh();
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => {
      active = false;
      navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
    };
  }, []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(MIDI_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as MidiBinding[];
        const valid = parsed.filter(item => MIDI_ACTIONS.some(option => option.action === item.action)
          && Number.isInteger(item.command) && Number.isInteger(item.channel) && Number.isInteger(item.data1));
        setMidiMappings(valid);
      }
    } catch {
      setMidiError("Saved MIDI mappings could not be read. You can clear and relearn them.");
    } finally {
      setMidiLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!midiLoaded) return;
    try { localStorage.setItem(MIDI_STORAGE_KEY, JSON.stringify(midiMappings)); } catch {
      setMidiError("This browser could not save MIDI mappings locally.");
    }
  }, [midiMappings]);

  const enableMidi = async () => {
    setMidiError("");
    setMidiMessage("");
    const request = (navigator as MidiNavigator).requestMIDIAccess;
    if (!request) {
      setMidiError("Web MIDI is not supported in this browser. Use a supported desktop browser such as Chrome or Edge; native controller support remains platform-dependent.");
      return;
    }
    try {
      await engine.ensureReady();
      const previousAccess = midiAccessRef.current;
      if (previousAccess) {
        previousAccess.onstatechange = null;
        for (const input of previousAccess.inputs.values()) input.onmidimessage = null;
      }
      const access = await request.call(navigator, { sysex: false });
      midiAccessRef.current = access;
      const refreshInputs = () => {
        const inputs = Array.from(access.inputs.values())
          .filter(input => input.state !== "disconnected")
          .map(input => ({ id: input.id, name: input.name }));
        setMidiInputs(inputs);
        setSelectedMidiInput(current => current && inputs.some(input => input.id === current) ? current : inputs[0]?.id ?? "");
      };
      access.onstatechange = refreshInputs;
      refreshInputs();
      setMidiReady(true);
      setMidiMessage("MIDI access enabled. Select an input and learn each control.");
    } catch (error) {
      setMidiError(error instanceof Error ? error.message : "MIDI access was denied or unavailable.");
    }
  };

  useEffect(() => {
    const input = midiAccessRef.current?.inputs.get(selectedMidiInput);
    if (!input) return;
    input.onmidimessage = event => {
      const decoded = decodeMidiMessage(event.data);
      if (!decoded) return;
      if (learningAction) {
        const binding: MidiBinding = {
          action: learningAction,
          command: decoded.command,
          channel: decoded.channel,
          data1: decoded.data1,
        };
        setMidiMappings(current => [...current.filter(item => item.action !== learningAction), binding]);
        setMidiMessage("Mapped " + MIDI_ACTIONS.find(item => item.action === learningAction)?.label + ".");
        setLearningAction(null);
        return;
      }
      const binding = findMidiBinding(midiMappings, decoded);
      if (!binding) return;
      const action = MIDI_ACTIONS.find(item => item.action === binding.action);
      if (!action) return;
      if (action.kind === "continuous") {
        if (decoded.command === 0xb0) onMidiAction(binding.action, decoded.value);
      } else if (decoded.pressed || (decoded.command === 0xb0 && decoded.data2 > 0)) {
        onMidiAction(binding.action, 1);
      }
    };
    return () => { input.onmidimessage = null; };
  }, [selectedMidiInput, learningAction, midiMappings, onMidiAction]);

  useEffect(() => () => {
    const access = midiAccessRef.current;
    if (!access) return;
    access.onstatechange = null;
    for (const input of access.inputs.values()) input.onmidimessage = null;
  }, []);

  const apply = async () => {
    setBusy(true);
    setMessage("");
    try {
      await engine.setOutputDevice(selectedDevice);
      setSupported(true);
      setMessage("Audio output route updated.");
    } catch (error) {
      setSupported(false);
      setMessage(error instanceof Error ? error.message : "Could not change the audio output device.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="audio-devices-view">
      <div className="audio-devices-heading"><div><span className="eyebrow">MIXWAVE / HARDWARE</span><h2>Audio Devices</h2><p>Select the output device and map supported MIDI controls.</p></div><span className="audio-device-status">{supported ? "OUTPUT ROUTING ACTIVE" : "BROWSER DEPENDENT"}</span></div>
      <article className="audio-device-card">
        <div className="audio-device-icon">◖</div><h3>Master output</h3>
        <p>Choose the speakers or headphones receiving the MixWave master mix. Separate headphone cue outputs and professional multi-channel routing require a compatible native desktop audio engine.</p>
        {available ? <>
          <label htmlFor="mixwave-output-device">OUTPUT DEVICE</label>
          <select id="mixwave-output-device" value={selectedDevice} onChange={event => setSelectedDevice(event.target.value)}>
            <option value="default">System default output</option>
            {devices.filter(device => device.deviceId !== "default").map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Audio output ${index + 1}`}</option>)}
          </select>
          <button disabled={busy} onClick={() => void apply()}>{busy ? "APPLYING…" : "APPLY OUTPUT DEVICE"}</button>
          <button className="audio-device-refresh" onClick={() => void navigator.mediaDevices.enumerateDevices().then(all => setDevices(all.filter(device => device.kind === "audiooutput")))}>REFRESH DEVICES</button>
        </> : <p className="audio-device-warning">This browser does not expose media device enumeration in the current context.</p>}
        {message && <p className={supported ? "audio-device-success" : "audio-device-message"} role="status">{message}</p>}
      </article>
      <article className="audio-device-card audio-midi-card">
        <div className="audio-device-icon">⌁</div><h3>MIDI controller mapping</h3>
        <p>Connect a supported USB or Bluetooth MIDI controller, enable browser access, then learn a hardware control for each MixWave action. Mappings are saved locally in this browser.</p>
        <button onClick={() => void enableMidi()}>{midiReady ? "REFRESH MIDI ACCESS" : "ENABLE MIDI ACCESS"}</button>
        {midiReady ? <>
          <label htmlFor="mixwave-midi-input">MIDI INPUT</label>
          <select id="mixwave-midi-input" value={selectedMidiInput} onChange={event => setSelectedMidiInput(event.target.value)}>
            {midiInputs.length ? midiInputs.map(input => <option key={input.id} value={input.id}>{input.name || "MIDI input"} · {input.id.slice(0, 8)}</option>) : <option value="">No MIDI input detected</option>}
          </select>
          <div className="midi-mapping-list">
            {MIDI_ACTIONS.map(item => {
              const binding = midiMappings.find(mapping => mapping.action === item.action);
              return <div className="midi-mapping-row" key={item.action}>
                <div><strong>{item.label}</strong><small>{binding ? `CH ${binding.channel + 1} · ${binding.command === 0xb0 ? "CC" : binding.command === 0x90 ? "NOTE ON" : "NOTE OFF"} ${binding.data1}` : "NOT MAPPED"}</small></div>
                <button className={learningAction === item.action ? "midi-learning" : ""} onClick={() => { setLearningAction(item.action); setMidiMessage("Move or press the hardware control for " + item.label + "."); }}>{learningAction === item.action ? "WAITING…" : binding ? "RELEARN" : "LEARN"}</button>
              </div>;
            })}
          </div>
          <button className="audio-device-refresh" onClick={() => { setMidiMappings([]); setLearningAction(null); setMidiMessage("All MIDI mappings cleared."); }}>CLEAR MIDI MAPPINGS</button>
        </> : null}
        {midiError ? <p className="audio-device-warning" role="alert">{midiError}</p> : null}
        {midiMessage ? <p className="audio-device-message" role="status">{midiMessage}</p> : null}
      </article>
      <div className="audio-device-note"><strong>Hardware compatibility</strong><p>Web MIDI support depends on browser, operating system, secure context and device permissions. The current mapping supports deck play/pause, cue return, loops, crossfader, master volume and deck gain. Jog-wheel calibration, LED feedback, model-specific certification and separate headphone cue outputs require a native hardware engine.</p></div>
    </section>
  );
}
