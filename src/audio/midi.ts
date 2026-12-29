export type MidiAction =
  | "play-a" | "play-b" | "cue-a" | "cue-b" | "loop-a" | "loop-b"
  | "crossfader" | "master" | "gain-a" | "gain-b";

export type MidiBinding = {
  action: MidiAction;
  command: number;
  channel: number;
  data1: number;
};

export type DecodedMidiMessage = {
  command: number;
  channel: number;
  data1: number;
  data2: number;
  value: number;
  pressed: boolean;
  released: boolean;
};

export function decodeMidiMessage(data: ArrayLike<number>): DecodedMidiMessage | null {
  if (data.length < 3) return null;
  const status = Number(data[0]) & 0xff;
  const command = status & 0xf0;
  if (command !== 0x80 && command !== 0x90 && command !== 0xb0) return null;
  const data1 = Number(data[1]) & 0x7f;
  const data2 = Number(data[2]) & 0x7f;
  return {
    command,
    channel: status & 0x0f,
    data1,
    data2,
    value: data2 / 127,
    pressed: command === 0x90 && data2 > 0,
    released: command === 0x80 || (command === 0x90 && data2 === 0),
  };
}

export function findMidiBinding(bindings: MidiBinding[], message: DecodedMidiMessage): MidiBinding | undefined {
  return bindings.find(binding =>
    binding.command === message.command
    && binding.channel === message.channel
    && binding.data1 === message.data1
  );
}
