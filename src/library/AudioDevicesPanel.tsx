import { useEffect, useState } from "react";
import type { DjEngine } from "../audio/DjEngine";
import "./audio-devices.css";

export default function AudioDevicesPanel({ engine }: { engine: DjEngine }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDevice, setSelectedDevice] = useState("default");
  const [available, setAvailable] = useState(true);
  const [supported, setSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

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
      <div className="audio-devices-heading"><div><span className="eyebrow">MIXWAVE / HARDWARE</span><h2>Audio Devices</h2><p>Select the output device used by the browser audio engine.</p></div><span className="audio-device-status">{supported ? "OUTPUT ROUTING ACTIVE" : "BROWSER DEPENDENT"}</span></div>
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
        {message && <p className={supported ? "audio-device-success" : "audio-device-warning"} role="status">{message}</p>}
      </article>
      <div className="audio-device-note"><strong>Hardware compatibility</strong><p>Device discovery does not guarantee DJ-controller support. MIDI/HID mapping, jog-wheel calibration, LED feedback, multi-output headphone cueing and model-specific certification remain part of the native hardware roadmap.</p></div>
    </section>
  );
}
