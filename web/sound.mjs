// Compare consecutive snapshots, so solo and online play share the same cues.
// Online snapshots arrive every other tick and may skip more.
export function cueReader() {
  let last = null;
  return (game) => {
    const rows = game.players.map((p) => ({ ...p }));
    const now = {
      rows,
      time: game.time,
      punch: game.punch,
      lids: game.lids?.map((l) => l.t) ?? [],
      rolling: game.roller ? (game.roller.warning ? 1 : 2) : 0,
      owner: game.crown.owner?.id ?? -1,
      impact: game.impact?.time ?? -1,
      moves: game.history.at(-1)?.map((r) => r[11]) ?? [],
      kicks: game.history.at(-1)?.map((r) => r[23] ?? 0) ?? [],
      power: game.history.at(-1)?.map((r) => r[24] ?? 0) ?? [],
      boost: game.history.at(-1)?.map((r) => r[25] ?? 0) ?? [],
      peels: game.powers?.peels.length ?? 0,
      shots: game.powers?.shots.length ?? 0,
      carried: game.history.at(-1)?.map((r) => r[10] >= 0) ?? [],
      rise: rows.map(() => 0),
    };
    const old = last;
    last = now;
    if (!old || now.time <= old.time || old.rows.length !== rows.length)
      return [];
    const cues = [];
    const me = game.me ?? 0;
    const add = (name, at, own = false) => cues.push({ name, at, own });
    const ticks = now.time - old.time;
    if (now.impact !== old.impact && game.impact)
      add(game.impact.power >= 12 ? "bonk" : "smack", game.impact);
    rows.forEach((p, i) => {
      const q = old.rows[i],
        own = i === me,
        move = now.moves[i];
      if (p.out && !q.out) add("fall", q, own);
      if (!p.out && q.out) add("pop", p, own);
      if (p.out || q.out) return;
      if (move === "slap" && (old.moves[i] !== "slap" || p.pose > q.pose))
        add("swing", p, own);
      if (move === "lift" && old.moves[i] !== "lift") add("lift", p, own);
      if (p.throws > q.throws) add("toss", p, own);
      if (now.power[i] && !old.power[i]) add("pickup", p, own);
      if (now.boost[i] > old.boost[i]) add("rocket", p, own);
      if (now.kicks[i] > old.kicks[i])
        add(now.kicks[i] < game.kicks ? "kick" : "escape", p, own);
      if (p.stun > q.stun && p.stun <= 14) add("dive", p, own);
      // A jump leaves at 7 units per second and the trampoline at 10.
      now.rise[i] = p.stun || now.carried[i] ? 0 : ((p.y - q.y) * 60) / ticks;
      if (old.rise[i] < 2) {
        if (now.rise[i] > 8) add("boing", p, own);
        else if (now.rise[i] > 5) add("hop", p, own);
      }
    });
    if (now.owner !== old.owner && now.owner >= 0)
      add(now.owner === me ? "crown" : "stolen", rows[now.owner], true);
    now.lids.forEach((t, i) => {
      const was = old.lids[i];
      if (t > 0 && !was) add("crack", game.lids[i]);
      if (t > 45 && was <= 45) add("collapse", game.lids[i]);
    });
    if (now.rolling > old.rolling)
      add(now.rolling === 1 ? "horn" : "rumble", null, true);
    if (now.shots > old.shots) add("spring", null, true);
    if (now.peels > old.peels) add("plop", null, true);
    if (now.peels < old.peels) add("slip", null, true);
    if (now.punch > old.punch) add("button", null, true);
    if (old.punch > 255 && now.punch <= 255) add("glove", null, true);
    const left = Math.ceil((game.end - now.time) / 60);
    const start = game.end - (game.finale ?? 0);
    if (old.time <= start && now.time > start) add("double", null, true);
    if (game.done) {
      const best = Math.max(...rows.map((p) => p.score));
      add(rows[me].score === best ? "win" : "lose", null, true);
    } else if (left <= 10 && left < Math.ceil((game.end - old.time) / 60))
      add("tick", null, true);
    return cues;
  };
}
// Everything is synthesised, so the game ships no recordings.
// Falling by 80 dB at once sounds clipped, so decay to a murmur and then close.
const fade = (gain, level, t, length) => {
  gain.exponentialRampToValueAtTime(level * 0.08, t + length * 0.85);
  gain.linearRampToValueAtTime(0, t + length);
};
export const tone =
  (type, from, to, length, level, delay = 0, wobble = 0) =>
  (audio, out, start, pitch) => {
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      t = start + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(from * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(to * pitch, t + length);
    if (wobble) {
      const lfo = audio.createOscillator(),
        depth = audio.createGain();
      lfo.frequency.value = wobble;
      depth.gain.setValueAtTime(from * 0.35, t);
      depth.gain.linearRampToValueAtTime(0, t + length);
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + length);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
    fade(gain.gain, level, t, length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.01);
  };
export const noise =
  (from, to, q, length, level, delay = 0, attack = 0.003) =>
  (audio, out, start, pitch, hiss) => {
    const source = audio.createBufferSource(),
      filter = audio.createBiquadFilter(),
      gain = audio.createGain(),
      t = start + delay;
    source.buffer = hiss;
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from * pitch, t);
    filter.frequency.exponentialRampToValueAtTime(to * pitch, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + attack);
    fade(gain.gain, level, t, length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t, 0, length + 0.01);
  };
const tune = (type, notes, step, length, level) =>
  notes.map((hz, i) => tone(type, hz, hz, length, level, i * step));
// The crowd: overlapping swells, plus the two confetti cannons.
const cheer = [
  noise(700, 480, 0.7, 0.18, 1.1),
  noise(760, 520, 0.7, 0.18, 1.1, 0.12),
  ...[0, 0.5, 1, 1.5, 2].map((t) =>
    noise(1150, 1500, 0.8, 0.95, 0.42 - t * 0.12, 0.15 + t, 0.35),
  ),
];
export const recipes = {
  swing: [noise(500, 1900, 1.4, 0.13, 1, 0, 0.05)],
  smack: [
    noise(2300, 900, 0.7, 0.09, 2.2),
    tone("sine", 210, 62, 0.16, 0.9),
    tone("triangle", 720, 1250, 0.11, 0.16, 0.05),
  ],
  bonk: [
    noise(1200, 400, 0.8, 0.12, 1),
    tone("sine", 170, 45, 0.28, 0.75),
    tone("triangle", 430, 190, 0.42, 0.28, 0.03, 17),
  ],
  lift: [
    tone("triangle", 190, 520, 0.2, 0.6),
    tone("square", 95, 260, 0.18, 0.07),
  ],
  toss: [
    noise(700, 2600, 1.2, 0.24, 0.5, 0, 0.07),
    tone("triangle", 480, 1150, 0.24, 0.24),
  ],
  pickup: tune("sine", [523, 784, 1175], 0.055, 0.14, 0.4),
  spring: [
    tone("triangle", 130, 520, 0.3, 0.5, 0, 26),
    noise(700, 2200, 1, 0.16, 0.7),
  ],
  plop: [tone("sine", 420, 150, 0.12, 0.5)],
  slip: [
    tone("sine", 700, 2100, 0.2, 0.35),
    tone("sine", 2100, 380, 0.3, 0.35, 0.2),
  ],
  rocket: [
    noise(260, 900, 0.7, 0.8, 1.3, 0, 0.12),
    tone("sawtooth", 70, 170, 0.7, 0.16),
  ],
  kick: [tone("square", 300, 520, 0.07, 0.22), noise(1300, 900, 1, 0.05, 0.5)],
  escape: [
    tone("triangle", 380, 1400, 0.22, 0.5),
    noise(900, 2400, 0.9, 0.2, 0.7, 0.04),
  ],
  dive: [noise(1700, 380, 1, 0.24, 0.6, 0, 0.03)],
  hop: [tone("sine", 260, 560, 0.12, 0.5)],
  boing: [tone("triangle", 150, 430, 0.5, 0.42, 0, 21)],
  fall: [
    tone("sine", 1500, 190, 0.78, 0.3, 0, 7),
    noise(900, 220, 0.7, 0.2, 0.7, 0.78),
  ],
  pop: [tone("sine", 330, 1300, 0.09, 0.6)],
  crown: tune("triangle", [659, 831, 988, 1319], 0.07, 0.24, 0.26),
  stolen: tune("triangle", [494, 392], 0.1, 0.2, 0.2),
  button: [
    noise(2400, 1400, 1.2, 0.04, 0.5),
    ...tune("square", [880, 659, 880, 659], 0.17, 0.12, 0.14),
  ],
  glove: [
    noise(300, 1500, 0.9, 0.24, 0.7, 0, 0.12),
    tone("sine", 120, 48, 0.24, 0.5, 0.17),
  ],
  crack: [0, 0.07, 0.16].map((t) => noise(2600, 1500, 3, 0.05, 1.1, t)),
  collapse: [
    noise(900, 180, 0.8, 0.32, 1.2),
    tone("triangle", 330, 70, 0.38, 0.4, 0.02),
  ],
  horn: [
    tone("square", 311, 311, 0.16, 0.13),
    tone("square", 311, 415, 0.34, 0.13, 0.2),
  ],
  rumble: [
    noise(170, 120, 0.8, 0.95, 1.6, 0, 0.2),
    tone("sine", 58, 72, 0.95, 0.5, 0, 9),
  ],
  double: [
    ...tune("square", [523, 659, 784, 1047], 0.075, 0.16, 0.13),
    ...tune("triangle", [1047, 1568], 0.12, 0.3, 0.36).map(
      (part) => (audio, out, t, pitch) => part(audio, out, t + 0.3, pitch),
    ),
  ],
  tick: [tone("square", 1150, 1050, 0.05, 0.3)],
  win: [
    ...tune("triangle", [523, 659, 784, 1047, 784, 1047], 0.13, 0.32, 0.26),
    ...cheer,
  ],
  lose: [
    ...cheer,
    ...tune("triangle", [392, 370, 349], 0.2, 0.22, 0.24),
    tone("triangle", 330, 262, 0.7, 0.26, 0.6, 6),
  ],
};
export function hissBuffer(audio) {
  const hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return hiss;
}
export function speaker(audio) {
  const mix = audio.createGain(),
    limiter = audio.createDynamicsCompressor();
  mix.gain.value = 1.3;
  limiter.threshold.value = -12;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  mix.connect(limiter).connect(audio.destination);
  const hiss = hissBuffer(audio);
  const recent = {};
  return (name, level = 1, pan = 0) => {
    const t = audio.currentTime;
    // Crowded fights repeat one cue within milliseconds.
    if (t - (recent[name] ?? -1) < 0.045) return;
    recent[name] = t;
    const gain = audio.createGain(),
      side = audio.createStereoPanner();
    gain.gain.value = level;
    side.pan.value = pan;
    gain.connect(side).connect(mix);
    const musical = [
      "crown",
      "stolen",
      "win",
      "lose",
      "tick",
      "double",
    ].includes(name);
    const pitch = musical ? 1 : 0.92 + Math.random() * 0.16;
    for (const part of recipes[name]) part(audio, gain, t, pitch, hiss);
  };
}
