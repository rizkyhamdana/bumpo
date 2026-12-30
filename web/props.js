import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function gradient(size, paint) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
const flat = (geometry, material, y) => {
  const mesh = new T.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
};

// Timings follow arena/src/traps.rs.
const CRACKED = 45,
  CLOSING = 270;
export async function buildTraps(data, scene) {
  const kit = (await new GLTFLoader().parseAsync(data, "")).scene;
  kit.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  // A painted shaft: anything that sinks past it reads as falling in.
  const depth = gradient(128, (c, n) => {
    c.fillStyle = "#120d2e";
    c.fillRect(0, 0, n, n);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(92, 78, 170, ${0.7 * (1 - i / 26) ** 2})`;
      c.strokeRect(i + 0.5, i + 0.5, n - 2 * i - 1, n - 2 * i - 1);
    }
  });
  const lids = Array.from({ length: 2 }, () => {
    const root = new T.Group();
    root.scale.set(1.25, 1, 1.25);
    scene.add(root);
    root.add(
      kit.getObjectByName("TrapFrame").clone(),
      flat(
        new T.PlaneGeometry(1.62, 1.62),
        new T.MeshBasicMaterial({ map: depth }),
        0.02,
      ),
    );
    const boards = [0, 1, 2, 3].map((i) => {
      const board = kit.getObjectByName("TrapBoard" + i).clone();
      root.add(board);
      return { board, y: board.position.y };
    });
    return { root, boards };
  });
  const ball = kit.getObjectByName("Ball").clone();
  scene.add(ball);
  const lane = new T.Group();
  scene.add(lane);
  const glow = new T.MeshBasicMaterial({
    color: 0xff9a2e,
    transparent: true,
    depthWrite: false,
  });
  const strip = flat(new T.PlaneGeometry(1, 1.9), glow, 0.03);
  lane.add(strip);
  const arrow = new T.Shape();
  for (const [x, y] of [
    [-0.4, 0.55],
    [0, 0.55],
    [0.45, 0],
    [0, -0.55],
    [-0.4, -0.55],
    [0.05, 0],
  ])
    arrow.lineTo(x, y);
  const arrows = Array.from({ length: 7 }, () => {
    const mark = flat(
      new T.ShapeGeometry(arrow),
      new T.MeshBasicMaterial({ color: 0xfff3cd }),
      0.045,
    );
    lane.add(mark);
    return mark;
  });
  return (world, time, cleared) => {
    lids.forEach(({ root, boards }, i) => {
      const { x, z, t } = world.lids[i];
      root.position.set(x, 0, z);
      root.visible = !cleared && Math.abs(x) + 1.2 < world.radius + 0.3;
      boards.forEach(({ board, y }, j) => {
        const shake = t > 0 && t <= CRACKED ? 0.02 + t / 700 : 0;
        const fallen = Math.max(0, t - CRACKED - j * 3) / 60;
        const back = Math.min(1, Math.max(0, t - CLOSING) / 10);
        const drop = t > CLOSING ? 0.5 * (1 - back) : 9 * fallen ** 2;
        board.position.y = y - drop - (shake && 0.012 * ((time + j) % 2));
        board.rotation.set(
          Math.sin(time * 1.9 + j * 2) * shake +
            (t > CLOSING ? 0 : fallen * (j % 2 ? 2 : -2)),
          0,
          Math.cos(time * 1.7 + j) * shake,
        );
        board.visible = drop < 1.6;
      });
    });
    const r = world.roller;
    ball.visible = !!r && !cleared;
    lane.visible = !!r?.warning && !cleared;
    if (!r) return;
    const beyond = Math.max(0, Math.abs(r.x) - world.radius - 0.3);
    const edge = r.warning ? -r.dir * (world.radius + 0.7) : r.x;
    ball.position.set(
      edge,
      r.warning
        ? 0.8 + 0.25 * Math.abs(Math.sin(time * 0.25))
        : r.y + 0.8 - (r.x * r.dir > 0 ? 1.6 * beyond ** 2 : 0),
      r.z,
    );
    ball.rotation.z = -r.x / 0.8;
    lane.position.z = r.z;
    strip.scale.x = 2 * world.radius;
    glow.opacity = 0.42 + 0.2 * Math.cos(time * 0.45);
    arrows.forEach((mark, i) => {
      const span = 2 * world.radius - 1;
      const at = (((i / 7) * span + time * 0.07) % span) - span / 2;
      mark.position.x = at * r.dir;
      mark.rotation.z = r.dir > 0 ? 0 : Math.PI;
    });
  };
}

// Light that marks the crown, on the floor or on whoever wears it.
export function crownLight(scene) {
  // Plain alpha: the sky is the page behind the canvas, where adding light darkens.
  const soft = { transparent: true, depthWrite: false };
  const fade = gradient(64, (c, n) => {
    const g = c.createLinearGradient(0, 0, 0, n);
    g.addColorStop(0, "#ffd76a00");
    // Thin near the head, so it never pales the face underneath.
    g.addColorStop(0.6, "#ffd76a");
    g.addColorStop(0.85, "#ffd76a99");
    g.addColorStop(1, "#ffd76a00");
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
  });
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.85, 0.42, 6, 32, 1, true),
    new T.MeshBasicMaterial({ ...soft, map: fade, side: T.DoubleSide }),
  );
  const halo = flat(
    new T.PlaneGeometry(3, 3),
    new T.MeshBasicMaterial({
      ...soft,
      map: gradient(128, (c, n) => {
        const g = c.createRadialGradient(64, 64, 14, 64, 64, 64);
        g.addColorStop(0, "#ffd34d00");
        g.addColorStop(0.42, "#ffcf5a");
        g.addColorStop(1, "#ffb02000");
        c.fillStyle = g;
        c.fillRect(0, 0, n, n);
      }),
    }),
    0.07,
  );
  const star = gradient(64, (c) => {
    c.translate(32, 32);
    c.fillStyle = "#fff6cf";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 6 : 30;
      c.lineTo(
        r * Math.sin((i * Math.PI) / 4),
        r * Math.cos((i * Math.PI) / 4),
      );
    }
    c.fill();
  });
  const sparks = Array.from({ length: 7 }, () => {
    const s = new T.Sprite(new T.SpriteMaterial({ ...soft, map: star }));
    scene.add(s);
    return s;
  });
  scene.add(beam, halo);
  return (crown, floor, { shown, own, clock, eye }) => {
    beam.visible = halo.visible = shown;
    // From inside the helmet the beam would wash out the view.
    if (own) beam.visible = false;
    const { x, y, z } = crown.position;
    beam.position.set(x, y + 3.4, z);
    // Fade before the light fills the screen of someone standing close.
    const near = Math.hypot(eye.x - x, eye.z - z);
    const veil = Math.min(1, Math.max(0, (near - 3) / 4));
    beam.material.opacity = veil * (0.55 + 0.08 * Math.sin(clock * 5));
    halo.position.set(x, floor + 0.07, z);
    halo.scale.setScalar(1 + 0.08 * Math.sin(clock * 5));
    sparks.forEach((s, i) => {
      s.visible = shown && !own;
      const life = (clock * 0.55 + i / sparks.length) % 1;
      const a = i * 2.4 + clock * 1.3;
      s.position.set(
        x + 0.62 * Math.sin(a),
        y - 0.1 + life * 1.3,
        z + 0.62 * Math.cos(a),
      );
      s.scale.setScalar(0.24 * Math.sin(Math.PI * life));
    });
  };
}

export const POWERS = [
  null,
  { model: "PowerGlove", name: "Tinju pegas", does: "pukul dari jauh" },
  { model: "Banana", name: "Kulit pisang", does: "jatuhkan di belakang" },
  { model: "Boots", name: "Sepatu roket", does: "lari kencang" },
];
export async function buildPowers(data, scene) {
  const kit = (await new GLTFLoader().parseAsync(data, "")).scene;
  kit.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  // One of each kind, and the one that is wanted is shown.
  const rack = () => {
    const group = new T.Group();
    for (const power of POWERS.slice(1))
      group.add(kit.getObjectByName(power.model).clone());
    scene.add(group);
    return group;
  };
  const pick = (group, kind) =>
    group.children.forEach((o, i) => (o.visible = i === kind - 1));
  const gifts = [0, 1].map(() => {
    const bubble = new T.Mesh(
      new T.SphereGeometry(0.62, 28, 18),
      new T.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0x9fe8ff,
        emissiveIntensity: 0.55,
        roughness: 0.05,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );
    const mark = flat(
      new T.RingGeometry(0.5, 0.62, 36),
      new T.MeshBasicMaterial({ color: 0xffffff, transparent: true }),
      0.05,
    );
    scene.add(bubble, mark);
    return { item: rack(), bubble, mark };
  });
  const skins = Array.from({ length: 6 }, () => {
    const skin = kit.getObjectByName("Banana").clone();
    scene.add(skin);
    return skin;
  });
  const fists = Array.from({ length: 4 }, () => {
    const fist = new T.Group(),
      glove = kit.getObjectByName("PowerGlove").clone(),
      spring = kit.getObjectByName("Spring").clone();
    glove.scale.setScalar(1.25);
    fist.add(glove, spring);
    scene.add(fist);
    return { fist, glove, spring };
  });
  const flame = new T.MeshBasicMaterial({
    color: 0xff8a2b,
    transparent: true,
    opacity: 0.9,
  });
  const hands = Array.from({ length: 4 }, () => {
    const jets = [-1, 1].map(() => {
      const jet = new T.Mesh(new T.ConeGeometry(0.13, 0.75, 12), flame);
      scene.add(jet);
      return jet;
    });
    return { item: rack(), jets };
  });
  // `seats` holds the snapshot row of everyone who is on screen.
  return (world, seats, time, cleared) => {
    const { gifts: offers, peels, shots } = world.powers;
    gifts.forEach(({ item, bubble, mark }, i) => {
      const { x, y, z, kind } = offers[i];
      const shown = kind > 0 && !cleared;
      item.visible = bubble.visible = mark.visible = shown;
      if (!shown) return;
      pick(item, kind);
      const float = y + 0.82 + 0.08 * Math.sin(time * 0.07 + i * 2);
      bubble.position.set(x, float, z);
      item.position.set(x, float - (kind === 1 ? 0 : 0.14), z);
      item.rotation.y = time * 0.045;
      item.scale.setScalar(kind === 1 ? 0.95 : 0.85);
      mark.position.set(x, y + 0.05, z);
      mark.material.opacity = 0.65 + 0.3 * Math.sin(time * 0.12);
    });
    skins.forEach((skin, i) => {
      const peel = peels[i];
      skin.visible = !!peel && !cleared;
      if (peel) skin.position.set(peel.x, peel.y + 0.01, peel.z);
      skin.rotation.y = i * 1.3;
    });
    fists.forEach(({ fist, glove, spring }, i) => {
      const shot = shots[i];
      fist.visible = !!shot && !cleared;
      if (!shot) return;
      const dx = shot.x - shot.fromX,
        dz = shot.z - shot.fromZ,
        reach = Math.max(0.35, Math.hypot(dx, dz));
      fist.position.set(shot.fromX, shot.y + 0.66, shot.fromZ);
      fist.rotation.y = Math.atan2(-dz, dx);
      glove.position.x = reach;
      spring.scale.set(Math.max(0.1, reach - 0.45), 1, 1);
    });
    hands.forEach(({ item, jets }, i) => {
      const row = seats[i],
        kind = row?.[24] ?? 0,
        boost = row?.[25] ?? 0;
      item.visible = !!row && kind > 0 && !cleared;
      for (const jet of jets) jet.visible = !!row && boost > 0 && !cleared;
      if (!row) return;
      const [x, y, z, , dx, dz] = row;
      if (item.visible) {
        pick(item, kind);
        // Floats beside the shoulder, where rivals can see it coming.
        item.position.set(
          x - dz * 0.82,
          y + 1.05 + 0.05 * Math.sin(time * 0.1 + i),
          z + dx * 0.82,
        );
        item.rotation.y = Math.atan2(-dz, dx);
        item.scale.setScalar(0.72);
      }
      jets.forEach((jet, k) => {
        const side = k ? 0.27 : -0.27,
          long = 0.75 + 0.35 * Math.sin(time * 2.3 + k * 2);
        jet.position.set(
          x - dx * (0.42 + 0.3 * long) - dz * side,
          y + 0.14,
          z - dz * (0.42 + 0.3 * long) + dx * side,
        );
        jet.rotation.set(Math.PI / 2, Math.atan2(-dx, -dz), 0, "YXZ");
        jet.scale.set(1, long, 1);
      });
    });
  };
}
