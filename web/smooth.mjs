// The server sends 30 snapshots a second and the network delivers them unevenly.
// Drawing a moment in the past leaves two to move between on every frame.
const DELAY = 2.5;
const lerp = (a, b, f) => a + (b - a) * f;
function mix(a, b, f) {
  if (typeof b === "number")
    return typeof a === "number" && Math.abs(b - a) < 3 ? lerp(a, b, f) : b;
  if (!a || !b || typeof b !== "object" || typeof a !== "object") return b;
  if (a.kind !== b.kind || a.length !== b.length) return b;
  const out = Array.isArray(b) ? [] : {};
  for (const key in b) out[key] = mix(a[key], b[key], f);
  return out;
}
function blend(a, b, f) {
  const rows = b.map((now, i) => {
    const old = a[i];
    // Falling out, coming back and trampolines aside, nobody travels this far.
    const jump = Math.hypot(now[0] - old[0], now[2] - old[2]) > 2.5;
    if (jump || !!old[3] !== !!now[3]) return now;
    const row = [...now];
    for (const k of [0, 1, 2, 4, 5]) row[k] = lerp(old[k], now[k], f);
    if (Math.hypot(row[4], row[5]) < 0.1) [row[4], row[5]] = [now[4], now[5]];
    if (old[13] && now[13])
      row[13] = now[13].map((p, k) => old[13][k].clone().lerp(p, f));
    return row;
  });
  for (const key of ["angle", "radius", "glove", "powers", "lids", "roller"])
    rows[key] = mix(a[key], b[key], f);
  for (const key of ["impact", "wind", "punch"]) rows[key] = b[key];
  return rows;
}
export function glider() {
  let frames = [],
    clock = null;
  return {
    push(time, rows) {
      // A new match starts over from zero.
      if (frames.length && time <= frames.at(-1).time) {
        frames = [];
        clock = null;
      }
      frames.push({ time, rows });
      if (frames.length > 30) frames.shift();
    },
    // Rows for this frame, like the ones a replay draws, with their own time.
    at(delta) {
      if (!frames.length) return null;
      const latest = frames.at(-1).time;
      const target = latest - DELAY;
      const step = delta * 60;
      clock ??= target;
      clock += step;
      const behind = target - clock;
      clock =
        Math.abs(behind) > 12
          ? target
          : clock + behind * Math.min(1, delta * 3);
      clock = Math.min(clock, latest);
      while (frames.length > 2 && frames[1].time <= clock) frames.shift();
      const [a, b = a] = frames;
      const f = b === a ? 1 : (clock - a.time) / (b.time - a.time);
      const rows = blend(a.rows, b.rows, Math.min(1, Math.max(0, f)));
      rows.time = Math.max(0, clock);
      return rows;
    },
  };
}
