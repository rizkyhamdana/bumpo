import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PerspectiveCamera, Vector3 } from "three";
import { armsOnly, wardrobe, animator, cast } from "./cast.mjs";
import { positionCamera } from "./camera.mjs";
import { podiumRows } from "./ceremony.js";
import { rig } from "./ragdoll.mjs";
const asset = readFileSync("assets/characters/bumpo/bumpo_v008.glb");
const { scene, animations } = await new GLTFLoader().parseAsync(
  asset.buffer.slice(asset.byteOffset, asset.byteOffset + asset.byteLength),
  "",
);
const draw = animator(scene, animations),
  dress = wardrobe(scene),
  face = rig(scene);
for (const [i, c] of cast.entries()) {
  dress(i);
  for (const other of cast.slice(1))
    assert.equal(scene.getObjectByName(other.ears).visible, c === other);
}
const pos = (name) =>
  scene.getObjectByName(name).getWorldPosition(new Vector3());
function sample(move, t) {
  const frame = Array(16).fill(0);
  frame[7] = 18 - t;
  frame[8] = move === "run" ? 5 : 0;
  frame[11] = move;
  frame[12] = t;
  draw(frame, t, 0);
  face.animate(frame);
  face.expression(frame, t, 0, false);
  scene.updateMatrixWorld(true);
  scene.traverse((o) => assert(o.matrixWorld.elements.every(Number.isFinite)));
  return pos("HandL");
}
for (const move of ["run", "slap", "lift", "throw"])
  for (let t = 0; t <= 27; t++) sample(move, t);
const idle = sample("", 0);
const strike = sample("slap", 5),
  lift = sample("lift", 12),
  release = sample("throw", 6);
console.log({ idle, strike, lift, release });
assert(strike.z > idle.z + 1);
assert(lift.y > idle.y + 1.4);
assert(release.z > idle.z + 1);
sample("run", 5);
const foot = pos("FootL");
sample("run", 18);
assert(foot.distanceTo(pos("FootL")) > 0.35);
sample("", 45);
assert(scene.getObjectByName("EyeL").scale.y < 0.12);

// Six characters are drawn twice per frame, once for shadows.
let budget = 0;
scene.traverse((o) => {
  if (o.isMesh) budget += o.geometry.index.count / 3;
});
assert(budget < 45000, "character has " + budget + " triangles");
// Only a clear last place sulks, arms down and head low.
const stand = pos("Head").y;
const [winner, , loser] = podiumRows([0, 1, 2], 1, 1);
assert.deepEqual([winner[11], loser[11]], ["lift", "sad"]);
assert(!podiumRows([0, 1], 2, 1).some((row) => row[11] === "sad"));
assert(sample("sad", 30).y < 1);
assert(pos("Head").y < stand);
// First person shows only the arms and restores the full model afterwards.
const drawn = () => {
  let triangles = 0;
  scene.traverse((o) => {
    if (o.isMesh && o.layers.mask) triangles += o.geometry.index.count / 3;
  });
  return triangles;
};
const whole = drawn(),
  arms = armsOnly(scene);
arms(true);
assert(drawn() > 0 && drawn() < whole);
arms(false);
assert.equal(drawn(), whole);
// While lifting, both gloves and the carried opponent stay on screen.
sample("lift", 12);
const scale = 0.48;
const camera = new PerspectiveCamera(65, 16 / 9, 0.055, 90);
positionCamera(camera, 1, Math.PI, 0, 0, { x: 0, y: 0, z: 0 }, 1);
camera.updateMatrixWorld();
for (const point of [
  pos("HandL").multiplyScalar(scale),
  pos("HandR").multiplyScalar(scale),
  new Vector3(0, 1.872 + 0.264, scale * 1.62),
]) {
  point.project(camera);
  assert(Math.abs(point.x) < 0.9 && Math.abs(point.y) < 0.9 && point.z < 1);
}
