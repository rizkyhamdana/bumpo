import { hissBuffer, noise, tone } from "./sound.mjs";
// An original carnival tune in eighth notes. A dot holds or rests.
const verse = [
  ["C", "E5 . G5 . E5 C5 . G4"],
  ["Am", "A4 . C5 . E5 . C5 ."],
  ["F", "F5 . A5 . F5 C5 . A4"],
  ["G", "B4 . D5 . G5 . . ."],
  ["C", "E5 . G5 . C6 G5 . E5"],
  ["Am", "A5 . E5 . C5 . E5 ."],
  ["G7", "F5 E5 D5 . B4 . D5 ."],
  ["C", "C5 . G4 . C5 . . ."],
];
const bridge = [
  ["F", "A4 C5 F5 . A5 . F5 ."],
  ["C", "G5 . E5 . C5 . . ."],
  ["G", "B4 D5 G5 . B5 . G5 ."],
  ["Am", "A5 . E5 . C5 . . ."],
  ["F", "A5 . F5 . C5 . F5 ."],
  ["C", "E5 . G5 . E5 . C5 ."],
  ["D", "D5 F#5 A5 . F#5 . D5 ."],
  ["G", "G5 . D5 . B4 . G4 ."],
];
const chords = {
  C: ["C3", "G2", "E4", "G4"],
  Am: ["A2", "E3", "C4", "E4"],
  F: ["F2", "C3", "A3", "C4"],
  G: ["G2", "D3", "B3", "D4"],
  G7: ["G2", "D3", "B3", "F4"],
  D: ["D3", "A2", "F#3", "A3"],
};
const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
export const hertz = (note) => {
  const [, name, octave] = note.match(/^([A-G]#?)(\d)$/);
  return 440 * 2 ** ((names.indexOf(name) - 9) / 12 + Number(octave) - 4);
};
const bars = [...verse, ...verse, ...bridge, ...verse].map(([chord, line]) => ({
  chord,
  melody: line.split(" "),
}));
export const steps = bars.length * 8;
export const moods = {
  menu: { tempo: 100, lead: "sine", level: 0.8 },
  play: { tempo: 138, lead: "triangle", level: 1, drums: true },
  rush: { tempo: 172, lead: "triangle", level: 1, drums: true, busy: true },
};
export function notesAt(step, mood) {
  const { drums, busy } = moods[mood];
  const { chord, melody } = bars[Math.floor(step / 8) % bars.length];
  const beat = step % 8;
  const [root, fifth, low, high] = chords[chord];
  const notes = [];
  if (melody[beat] !== ".") {
    let hold = 1;
    while (hold < 3 && melody[beat + hold] === ".") hold++;
    notes.push({ voice: "lead", note: melody[beat], hold });
  }
  if (beat % 4 === 0)
    notes.push({ voice: "bass", note: beat ? fifth : root, hold: 1.6 });
  if (beat % 4 === 2)
    for (const note of [low, high])
      notes.push({ voice: "chord", note, hold: 0.8 });
  if (drums && beat % 4 === 2) notes.push({ voice: "snare" });
  if (drums && (busy || beat % 2)) notes.push({ voice: "hat" });
  return notes;
}
// Call once per frame. Without a mood the band stops after what is queued.
export function band(audio) {
  const out = audio.createGain();
  out.connect(audio.destination);
  const hiss = hissBuffer(audio);
  let step = 0,
    next = 0,
    last = null;
  return (mood) => {
    if (!mood || audio.state === "suspended") return;
    // The rush continues the round's tune. Entering menu or round restarts it.
    const song = mood === "menu" ? mood : "play";
    if (last !== song) step = 0;
    last = song;
    const { tempo, lead, level } = moods[mood];
    const eighth = 30 / tempo;
    if (next < audio.currentTime) next = audio.currentTime + 0.05;
    while (next < audio.currentTime + 0.2) {
      for (const { voice, note, hold } of notesAt(step, mood)) {
        const hz = note && hertz(note),
          length = hold * eighth;
        const part = {
          lead: () => tone(lead, hz, hz, length, 0.07 * level),
          bass: () => tone("triangle", hz, hz, length, 0.085 * level),
          chord: () => tone("square", hz, hz, length, 0.011 * level),
          snare: () => noise(1700, 1300, 0.7, 0.09, 0.035),
          hat: () => noise(7500, 7000, 1.2, 0.035, 0.03),
        }[voice]();
        part(audio, out, next, 1, hiss);
      }
      step = (step + 1) % steps;
      next += eighth;
    }
  };
}
