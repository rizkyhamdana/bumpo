import { BufferGeometry } from "three";
export const cast = [
  {
    name: "Bumpo",
    hat: 0xffb020,
    body: 0xffe6b5,
  },
  {
    name: "Mimi",
    hat: 0xf65086,
    body: 0xffe2eb,
    ears: "Bunny",
  },
  {
    name: "Boba",
    hat: 0x6192ff,
    body: 0xd98e58,
    ears: "Bear",
  },
  {
    name: "Piko",
    hat: 0x10bc93,
    body: 0xe4f6ab,
    ears: "Sprout",
  },
];
export function wardrobe(model) {
  const helmet = model.getObjectByName("Helmet");
  const extras = cast.slice(1).map(({ ears }) => {
    const part = model.getObjectByName(ears);
    helmet.add(part);
    part.position.set(0, 0, 0);
    if (ears === "Sprout") part.material.color.set(0x8ae43c);
    return part;
  });
  const paints = [];
  model.getObjectByName("BumpoSkin").traverse((o) => {
    if (o.isMesh && ["Custard", "Honey", "Marigold"].includes(o.material.name))
      paints.push(o.material);
  });
  let last = -1;
  return (id) => {
    if (last === id) return;
    last = id;
    const skin = cast[id];
    extras.forEach((m, i) => (m.visible = id === i + 1));
    for (const m of paints) {
      m.color.set(m.name === "Custard" ? skin.body : skin.hat);
      if (m.name === "Honey") m.color.multiplyScalar(0.73);
      m.roughness = 0.44;
    }
  };
}
// First person keeps only the arms, so the camera never sits inside the head.
export function armsOnly(model) {
  const parts = [];
  model.traverse((mesh) => {
    if (!mesh.isMesh) return;
    let arms = null;
    if (mesh.isSkinnedMesh) {
      const { index, attributes } = mesh.geometry;
      const { skinIndex, skinWeight } = attributes;
      const isArm = (v) => {
        let best = 0;
        for (let k = 1; k < 4; k++)
          if (skinWeight.getComponent(v, k) > skinWeight.getComponent(v, best))
            best = k;
        const bone = mesh.skeleton.bones[skinIndex.getComponent(v, best)];
        return /^(UpperArm|Forearm|Hand)[LR]$/.test(bone.name);
      };
      const kept = [];
      for (let i = 0; i < index.count; i += 3) {
        const triangle = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        if (triangle.every(isArm)) kept.push(...triangle);
      }
      if (kept.length) {
        arms = new BufferGeometry();
        for (const [name, attribute] of Object.entries(attributes))
          arms.setAttribute(name, attribute);
        arms.setIndex(kept);
      }
    }
    parts.push({
      mesh,
      full: mesh.geometry,
      arms,
      layers: mesh.layers.mask,
      shadow: mesh.castShadow,
    });
  });
  let last = false;
  return (on) => {
    if (on === last) return;
    last = on;
    for (const { mesh, full, arms, layers, shadow } of parts) {
      mesh.geometry = on && arms ? arms : full;
      mesh.castShadow = shadow && !on;
      // Layers leave the visibility chosen by wardrobe untouched.
      mesh.layers.mask = on && !arms ? 0 : layers;
    }
  };
}
// Sample Blender tracks at simulation time, including replay and skipped network ticks.
export function animator(model, animations) {
  const clips = new Map(
    animations.map((clip) => [
      clip.name,
      clip.tracks.map((track) => {
        const [name, property] = track.name.split(".");
        const target = model.getObjectByName(name)[property];
        const sample = track.createInterpolant();
        const tmp = target.clone();
        return {
          name,
          apply(t, weight = 1) {
            const values = sample.evaluate(t);
            if (weight === 1) target.fromArray(values);
            else if (property === "quaternion")
              target.slerp(tmp.fromArray(values), weight);
            else target.lerp(tmp.fromArray(values), weight);
          },
        };
      }),
    ]),
  );
  return (data, t, id) => {
    const [, , , , , , , pose, vx, vz, , move, hold, points] = data;
    const speed = Math.hypot(vx, vz);
    const run = speed > 0.8 && !points;
    const phase = t + id * 7;
    const time = run ? (phase % 27) / 60 : (phase % 144) / 72;
    for (const track of clips.get(run ? "Run" : "Idle")) track.apply(time);
    if (move === "sad") {
      for (const track of clips.get("Sad")) track.apply((t % 120) / 60);
      return;
    }
    const prefix = data[22] ? "Prop" : "";
    const clip = {
      slap: "Slap",
      punch: "Slap",
      lift: prefix + "Hoist",
      throw: prefix + "Toss",
    }[move];
    if (clip && !points) {
      const seconds = (move === "lift" ? Math.min(hold, 12) : 18 - pose) / 60;
      // A quick throw must start at the current grip, not above the helmet.
      const early = move === "throw" && hold < 13 && pose > 12;
      if (early)
        for (const track of clips.get(prefix + "Hoist")) {
          if (!run || !track.name.startsWith("Foot"))
            track.apply(Math.max(0, hold - 1) / 60);
        }
      for (const track of clips.get(clip)) {
        if (run && track.name.startsWith("Foot")) continue;
        track.apply(seconds, early ? (18 - pose) / 6 : 1);
      }
    }
  };
}
