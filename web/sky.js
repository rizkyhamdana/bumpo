import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

function fairground(scene, box, place) {
  // All scenery sits outside the play area, beyond the orbit camera.
  const wheels = [];
  for (const side of [-1, 1]) {
    const base = new T.Group();
    base.position.set(side * 11, 1.4, -21);
    place("Cloud", side * 11, -4.1, -21, 2.1);
    base.rotation.y = -side * 0.32;
    scene.add(base);
    const wheel = new T.Group();
    base.add(wheel);
    for (const s of [-1, 1]) {
      box(
        s * 1.15,
        -2.5,
        -0.35,
        0.44,
        6,
        0.45,
        0x5553af,
        0.1,
        base,
      ).rotation.z = s * 0.42;
      const hoop = new T.Mesh(
        new T.TorusGeometry(3.65, 0.13, 8, 56),
        new T.MeshStandardMaterial({ color: s === 1 ? 0xff786c : 0xffd454 }),
      );
      hoop.position.z = s * 0.19;
      wheel.add(hoop);
    }
    const hub = new T.Mesh(
      new T.SphereGeometry(0.67, 16, 10),
      new T.MeshStandardMaterial({ color: 0xffbd32 }),
    );
    wheel.add(hub);
    const cars = [];
    for (let i = 0; i < 10; i++) {
      const angle = (i * Math.PI) / 5;
      if (i < 5)
        box(0, 0, 0, 0.095, 7.3, 0.12, 0xffebba, 0, wheel).rotation.z = -angle;
      const car = new T.Group();
      car.position.set(3.65 * Math.sin(angle), 3.65 * Math.cos(angle), 0.3);
      wheel.add(car);
      const color = [0xf95878, 0x6857dc, 0xffb322, 0x18b6b2, 0xff8646][i % 5];
      box(0, -0.18, 0, 1.1, 0.59, 0.76, color, 0.18, car);
      box(0, 0.21, 0, 0.89, 0.38, 0.63, 0xfff2d4, 0.1, car);
      box(0, 0.45, 0, 1.07, 0.14, 0.74, color, 0.07, car);
      cars.push(car);
    }
    wheels.push({ wheel, cars, side });
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9,
      r = 25 + 5 * Math.sin(i * 3.7);
    place(
      "Cloud",
      r * Math.sin(a),
      -2.5 + 2 * Math.cos(i * 2.4),
      r * Math.cos(a),
      1.55 + 0.6 * Math.cos(i),
    );
    if (i % 3 === 1)
      place(
        "Balloon",
        r * Math.sin(a),
        4 + 2 * Math.cos(i),
        r * Math.cos(a),
        0.97,
      );
  }
  return (t) => {
    for (const { wheel, cars, side } of wheels) {
      wheel.rotation.z = t * 0.14 * side;
      for (const car of cars) car.rotation.z = -wheel.rotation.z;
    }
  };
}

function paintDeck(deck) {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 1024;
  const c = canvas.getContext("2d");
  c.fillStyle = "#41b9c8";
  c.fillRect(0, 0, 1536, 1024);
  c.save();
  c.translate(768, 512);
  for (let i = 0; i < 24; i++) {
    c.rotate(Math.PI / 12);
    c.fillStyle = i % 2 ? "#72d9da" : "#64d1d5";
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(1100, 0);
    c.lineTo(1100, 300);
    c.fill();
  }
  c.restore();
  // Stitched mat panels and darkened edges give a scale reference at eye level.
  for (let x = 0; x < 1536; x += 128)
    for (let y = 0; y < 1024; y += 128) {
      c.beginPath();
      c.roundRect(x + 1, y + 1, 126, 126, 7);
      c.lineWidth = 2;
      c.strokeStyle = "#16455d21";
      c.stroke();
      c.fillStyle = "#ffffff09";
      c.fill();
      c.fillStyle = "#ebffff42";
      c.fillRect(x + 9, y + 3, 110, 2);
    }
  const edge = c.createRadialGradient(768, 512, 240, 768, 512, 880);
  edge.addColorStop(0, "#17568900");
  edge.addColorStop(1, "#074a7c88");
  c.fillStyle = edge;
  c.fillRect(0, 0, 1536, 1024);
  c.strokeStyle = "#fffbdc";
  c.lineWidth = 9;
  c.beginPath();
  c.roundRect(28, 28, 1480, 968, 64);
  c.stroke();
  for (let x of [0, 1536]) {
    c.beginPath();
    c.arc(x, 454, 256, 0, Math.PI * 2);
    c.stroke();
  }
  c.setLineDash([24, 22]);
  c.beginPath();
  c.moveTo(768, 36);
  c.lineTo(768, 988);
  c.stroke();
  c.setLineDash([]);
  for (const [r, color] of [
    [220, "#fff4b8"],
    [209, "#f7865a"],
    [190, "#fff5cc"],
    [174, "#4d8dcc"],
  ]) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(768, 512, r, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = "#ffdc69";
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2,
      r = i % 2 ? 66 : 137;
    c.lineTo(768 + Math.cos(a) * r, 512 + Math.sin(a) * r);
  }
  c.fill();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const surface = new T.Mesh(
    new T.PlaneGeometry(12, 8),
    new T.MeshStandardMaterial({ map: texture, roughness: 0.9 }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = 0.012;
  surface.receiveShadow = true;
  deck.add(surface);
}

export async function buildSky(data, scene, deck, arm, box) {
  const kit = (await new GLTFLoader().parseAsync(data, "")).scene;
  function place(name, x, y, z, scale = 1, parent = scene) {
    const o = kit.getObjectByName(name).clone();
    o.position.set(x, y, z);
    o.scale.setScalar(scale);
    o.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = ["Glove", "Mallet", "Button"].includes(name);
        m.receiveShadow = true;
      }
    });
    parent.add(o);
    return o;
  }
  const animateFair = fairground(scene, box, place);
  paintDeck(deck);
  place("Mallet", 0, 0, 0, 1, arm);
  const ship = place("Airship", 0, 0.8, -8.3, 0.95),
    crowd = place("Bleachers", 0, -0.08, -7.55);
  const button = place("Button", 0, 0, 0);
  const balloons = [],
    clouds = [],
    launchers = [];
  for (let i = 0; i < 24; i++) {
    const x = ((i % 6) - 2.5) * 5.4 + Math.sin(i) * 1.9,
      z = (Math.floor(i / 6) - 1.5) * 6.9 + Math.cos(i) * 2;
    const cloud = place("Cloud", x, -5.8 - (i % 3), z, 1.1 + (i % 4) * 0.33);
    clouds.push({ cloud, x });
  }
  for (const s of [-1, 1]) {
    const glove = place("Glove", 0, 0.64, -0.45),
      base = place("Launcher", 0, 0.05, -0.45);
    if (s === 1) glove.rotation.y = base.rotation.y = Math.PI;
    const shaft = box(0, 0.55, -0.45, 1, 0.29, 0.29, 0xffbc21, 0.065);
    launchers.push({ glove, base, shaft, s });
    balloons.push(
      place("Balloon", s * 11.75, 1.75, -6.8, 1.02),
      place("Balloon", s * 12.9, -1.2, 5.3, 0.78),
    );
    for (let i = 0; i < 6; i++) {
      const a = box(
        s * (i + 0.5),
        -0.7,
        4.375,
        0.72,
        0.25,
        0.12,
        i % 2 ? 0xffbd28 : 0xff6680,
        0.055,
        deck,
      );
      a.rotation.z = 0.18 * s;
    }
  }
  const lane = box(0, 0.028, -0.45, 12, 0.015, 1.99, 0xff335e);
  lane.material = new T.MeshBasicMaterial({
    color: 0xff3050,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const stripes = [];
  for (let i = -10; i <= 10; i++)
    for (const side of [-1, 1]) {
      const stripe = box(
        i,
        0.044,
        -0.45 + side * 0.96,
        0.55,
        0.02,
        0.08,
        0xfffdd8,
      );
      stripes.push(stripe);
    }
  const light = new T.Mesh(
    new T.TorusGeometry(0.85, 0.045, 8, 36),
    new T.MeshBasicMaterial({ color: 0xffffbb }),
  );
  light.rotation.x = -Math.PI / 2;
  scene.add(light);
  let clock = 0;
  return (world, switchPos, time, delta) => {
    clock += delta;
    animateFair(clock);
    ship.position.y = 0.88 + 0.15 * Math.sin(clock * 1.75);
    ship.rotation.z = 0.06 * Math.sin(clock * 1.5);
    crowd.scale.y = 1 + 0.055 * Math.sin(clock * 6);
    balloons.forEach((o, i) => {
      o.position.y = (i % 2 ? -1.2 : 0.75) + 0.35 * Math.sin(clock + i);
      o.rotation.z = 0.12 * Math.cos(clock + i);
    });
    clouds.forEach(
      ({ cloud, x }, i) =>
        (cloud.position.x = x + Math.sin(clock * 0.22 + i) * 0.8),
    );
    const warning = world.punch > 255;
    lane.visible = warning;
    lane.scale.x = world.radius / 6;
    lane.material.opacity = 0.45 + 0.21 * Math.cos(time * 0.5);
    for (const s of stripes)
      s.visible = warning && Math.abs(s.position.x) < world.radius;
    button.position.set(switchPos.x, 0, switchPos.z);
    button.scale.y = world.punch ? 0.42 : 1;
    light.position.set(switchPos.x, 0.09, switchPos.z);
    light.visible = !world.punch;
    light.scale.setScalar(1 + 0.1 * Math.sin(clock * 6));
    for (const { glove, base, shaft, s } of launchers) {
      base.position.x = s * (world.radius + 0.89);
      glove.position.x = s * world.glove;
      shaft.scale.x = Math.max(
        0.1,
        Math.abs(base.position.x - glove.position.x),
      );
      shaft.position.x = (glove.position.x + base.position.x) * 0.5;
      glove.rotation.z = warning ? 0.11 * Math.sin(time) : 0;
    }
  };
}
