import { Vector3 as V, Quaternion as Q } from "three";
const up = new V(0, 1, 0);
const swing = (a, b) =>
  new Q().setFromUnitVectors(a.clone().normalize(), b.clone().normalize());
const sub = (a, b) => a.clone().sub(b);
const smooth = (t) => {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
};
export const lift = (t) => smooth(t / 12);
// Local space of the unscaled Bumpo v006 skeleton. The two feet attach
// directly to the pelvis. Facial controls ride on the head.
const rest = [new V(0, 0.4, 0), new V(0, 1.48, 0), new V(0, 2.04, 0)];
for (const s of [1, -1])
  rest.push(
    new V(s * 0.905, 1.53, 0.13),
    new V(s * 1.24, 1.398, 0.24),
    new V(s * 1.41, 1.3, 0.39),
    new V(s * 0.65, 0.4, 0),
  );
export function rig(model) {
  const bones = {},
    base = {};
  model.traverse((b) => {
    if (b.isBone) {
      bones[b.name] = b;
      base[b.name] = { q: b.quaternion.clone(), v: b.position.clone() };
    }
  });
  function reset() {
    for (const [k, b] of Object.entries(bones)) {
      b.quaternion.copy(base[k].q);
      b.position.copy(base[k].v);
    }
  }
  function animate(frame) {
    bones.Parcel.scale.setScalar(0.0001);
    const [, , , , , , stun, pose, , , , move, hold, points, age, remaining] =
      frame;
    if (points) {
      const blend = smooth(remaining / 9);
      const pts = points.map((v, i) => rest[i].clone().lerp(v, blend));
      const rot = swing(up, sub(pts[1], pts[0])),
        inv = rot.clone().invert();
      bones.Body.position.copy(pts[0]);
      bones.Body.quaternion.copy(rot);
      bones.Head.position.copy(sub(pts[1], pts[0]).applyQuaternion(inv));
      bones.Head.quaternion.copy(inv).multiply(swing(up, sub(pts[2], pts[1])));
      bones.Helmet.position.y += 0.16 * Math.abs(Math.sin(age * 0.48)) * blend;
      for (const [s, i] of [
        ["L", 3],
        ["R", 7],
      ]) {
        for (const [j, name] of [
          "UpperArm",
          "Forearm",
          "Hand",
          "Foot",
        ].entries()) {
          const k = name + s,
            b = bones[k],
            idx = i + j;
          if (j === 3) {
            b.position.copy(pts[idx]);
            b.quaternion
              .copy(
                swing(rest[idx].clone().sub(rest[0]), sub(pts[idx], pts[0])),
              )
              .multiply(base[k].q);
            continue;
          }
          b.position.copy(sub(pts[idx], pts[0]).applyQuaternion(inv));
          const from = Math.min(idx, i + 1);
          b.quaternion
            .copy(inv)
            .multiply(
              swing(
                sub(rest[from + 1], rest[from]),
                sub(pts[from + 1], pts[from]),
              ),
            )
            .multiply(base[k].q);
        }
      }
      return;
    }
  }
  function expression(frame, t, id, crowned) {
    const [, , , , , , stun, pose, vx, vz, , move, hold, points] = frame;
    const clock = t + id * 51;
    const shock = !!points || stun > 0;
    const effort = move === "lift" || move === "slap";
    const sad = move === "sad";
    const running = Math.hypot(vx, vz) > 1;
    const blink = Math.max(0, 1 - Math.abs((clock % 179) - 45) / 5);
    const breath = Math.sin(clock * 0.125);
    for (const [suffix, sign] of [
      ["L", 1],
      ["R", -1],
    ]) {
      const eye = bones["Eye" + suffix],
        brow = bones["Brow" + suffix];
      eye.scale.y =
        (1 - blink * 0.94) * (shock ? 1.24 : effort ? 0.72 : sad ? 0.8 : 1);
      eye.scale.x = shock ? 1.14 : 1;
      eye.position.x += 0.018 * Math.sin(clock * 0.054);
      brow.position.y += shock
        ? 0.095
        : effort
          ? -0.045
          : crowned
            ? 0.07
            : 0.022 * breath;
      brow.rotateZ(
        sign *
          (effort
            ? 0.33
            : sad
              ? -0.62
              : shock
                ? -0.38
                : crowned
                  ? -0.14
                  : 0.05 * breath),
      );
    }
    const mouth = bones.Mouth;
    mouth.scale.x = shock ? 0.64 : crowned ? 1.32 : effort ? 0.77 : 1;
    mouth.scale.y = shock
      ? 1.48
      : move === "throw"
        ? 1.32
        : effort
          ? 0.54
          : running
            ? 1 + 0.23 * breath
            : 1 + 0.075 * breath;
    mouth.position.z += 0.018;
    if (sad) {
      // The same smile, upside down, with a wobble on every sob.
      mouth.rotateZ(Math.PI);
      mouth.scale.set(0.9, 0.62 + 0.1 * Math.max(0, Math.sin(t / 6.4)), 1);
    }
    if (!shock) {
      bones.Helmet.rotation.z +=
        0.048 * Math.sin(clock * 0.31) * (running ? 1 : 0.28);
      if (move === "lift" && hold >= 12) {
        bones.Head.rotation.z += 0.045 * Math.sin(hold * 0.54);
      }
    }
  }
  return { reset, animate, expression };
}
