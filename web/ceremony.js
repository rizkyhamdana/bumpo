import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// Marks by rank. Heights match the steps of the podium model.
const MARKS = [
  { x: 0, y: 1, z: 0 },
  { x: -1.42, y: 0.62, z: 0 },
  { x: 1.42, y: 0.38, z: 0 },
  { x: 2.75, y: 0, z: 0.35 },
];
export const CHEER = 4.2;
const ease = (t) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;

// Snapshot-shaped rows, so the podium reuses the arena's own animation.
// `ranks` lists players from first to last and `tied` how many share first.
export function podiumRows(ranks, tied, t) {
  const rows = [];
  ranks.forEach((id, rank) => {
    const mark = MARKS[rank],
      first = rank < tied;
    const beat = t * (first ? 1.9 : 1.3) + rank * 0.37;
    const hop = Math.abs(Math.sin(Math.PI * beat)) * (first ? 0.42 : 0.1);
    // Every third jump of a winner is a full turn.
    const spin =
      first && Math.floor(beat) % 3 === 2 ? 2 * Math.PI * (beat % 1) : 0;
    const arms = first ? 12 : 5 + 4 * Math.sin(t * 9 + rank);
    const row = [
      mark.x,
      mark.y + hop,
      mark.z,
      0,
      Math.sin(spin),
      Math.cos(spin),
    ];
    row.push(0, 0, 0, 0, -1, "lift", arms, null, 0, 0);
    row[22] = true;
    row.base = mark.y;
    // Raised arms, but a happy face instead of a straining one.
    row.face = row.slice();
    row.face[11] = "throw";
    rows[id] = row;
  });
  return rows;
}

export async function buildCeremony(data, scene) {
  const podium = (await new GLTFLoader().parseAsync(data, "")).scene;
  podium.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  scene.add(podium);
  const count = 220;
  const paper = new T.InstancedMesh(
    new T.PlaneGeometry(0.13, 0.2),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    count,
  );
  paper.frustumCulled = false;
  const tint = new T.Color();
  const palette = [0xffd23f, 0xf65086, 0x6192ff, 0x10bc93, 0xffffff, 0xff8a3c];
  for (let i = 0; i < count; i++)
    paper.setColorAt(i, tint.set(palette[i % palette.length]));
  scene.add(paper);
  const pose = new T.Object3D();
  const random = (i, k) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  podium.visible = paper.visible = false;
  return {
    hide() {
      podium.visible = paper.visible = false;
    },
    // `aside` slides the group out from under the score panel.
    show(camera, t, aside) {
      podium.visible = paper.visible = true;
      for (let i = 0; i < count; i++) {
        // Two cannons first, then a steady drift from above.
        const burst = i < count / 2;
        const side = i % 2 ? 1 : -1;
        const life = burst ? t : (t * 0.28 + random(i, 1)) % 1;
        if (burst) {
          const up = 6 + 4 * random(i, 2);
          pose.position.set(
            side * (3.6 - (1 + 3.4 * random(i, 3)) * ease(life / 1.8)),
            0.3 + up * life - 3.4 * life * life,
            0.6 + 2 * (random(i, 4) - 0.5),
          );
        } else
          pose.position.set(
            9 * (random(i, 3) - 0.5) + 0.3 * Math.sin(t * 2 + i),
            6.5 * (1 - life),
            5 * (random(i, 4) - 0.6),
          );
        pose.rotation.set(t * (3 + 4 * random(i, 5)) + i, t * 2 + i, i);
        const seen = burst ? pose.position.y > 0.05 && life < 3.4 : t > 0.5;
        pose.scale.setScalar(seen ? 1 : 0);
        pose.updateMatrix();
        paper.setMatrixAt(i, pose.matrix);
      }
      paper.instanceMatrix.needsUpdate = true;
      const fit = Math.max(1, 1.25 / camera.aspect);
      const away = (3.4 + 3.3 * ease(t / 1.7) + 0.8 * aside) * fit;
      const sway = 0.34 * Math.sin(t * 0.55 - 0.5);
      camera.position.set(
        away * Math.sin(sway),
        1.7 + 0.12 * away,
        away * Math.cos(sway),
      );
      camera.lookAt(0, 1.45 - 0.07 * away, 0);
      if (camera.aspect > 1) camera.rotateY(aside * 0.27);
      else camera.rotateX(-aside * 0.17);
      camera.updateMatrixWorld();
    },
  };
}
