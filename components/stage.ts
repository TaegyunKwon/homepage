import { colors } from './fugue';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { isBlack } from './piano';

const V = T.Vector3;
const tau = 2 * Math.PI;
const path = new T.CatmullRomCurve3([
  new V(11, 3.4, -6),
  new V(6.5, 3.15, -5),
  new V(2.1, 2.1, -3.4),
  new V(1.05, 0.85, -2.5),
  new V(2.3, -0.97, -1.8),
  new V(5.9, -0.9, -0.4),
  new V(6.56, 0.8, 0.3),
  new V(4.6, 1.2, 1.7),
  new V(1.7, -0.7, 3.1),
  new V(-1.6, -2.92, 4.8),
  new V(-9.8, -4.55, 6),
]);
const whiteCount = 91;
const points = Array.from({ length: whiteCount * 2 }, (_, i) => {
  const t = i / (whiteCount * 2);
  const u = (Math.exp(t * 1.65) - 1) / (Math.exp(1.65) - 1);
  const a = tau * (t * 1.38 + 0.18);
  const b = tau * (t * 2.1 + 0.34);
  return [
    path.getPointAt(u),
    new V(3.8 + 2.55 * Math.cos(b), 3.28 - 6.56 * t, 3.25 * Math.sin(b)),
    new V(0.22 + 7.2 * t, Math.cos(tau * t) * 0.56 + t * 1.7 - 0.55, 2 * t),
    new V(3.8 + (1.2 + 2.4 * t) * Math.cos(a), (1.05 + 2.15 * t) * Math.sin(a), 3 * t),
    new V(3.65 + 3.15 * Math.sin(tau * t), 1.8 * Math.sin(2 * tau * t), 2.6 * Math.cos(tau * t)),
  ];
});

export function createStage(
  canvas: HTMLCanvasElement,
  progress: { current: number },
  strikes: Map<number, { until: number; part: number }>,
) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) return () => {};
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true });
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-8, 8, 5, -5, 0.1, 80);
  camera.position.z = 30;
  scene.fog = new T.FogExp2(0x080a0b, 0.015);
  const group = new T.Group();
  scene.add(group);
  const light = new T.DirectionalLight(0xfffaf2, 3.5);
  light.position.set(-3, 6, 5);
  const edge = new T.DirectionalLight(0xb3e7ff, 1.52);
  edge.position.set(4, 1, -3);
  scene.add(light, edge, new T.HemisphereLight(0xcddfff, 0x514847, 1.05));

  const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.062);
  // Shade the undercut and the back of the key, where the black keys cast a shadow.
  const shades = [];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const shade = (0.77 + 0.44 * pos.getZ(i)) * (0.7 + 0.6 * pos.getY(i));
    shades.push(shade, shade, shade);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  const material = new T.MeshPhongMaterial({ vertexColors: true, shininess: 64, specular: 0x42484b });
  const keys = new T.InstancedMesh(geo, material, whiteCount * 2);
  keys.frustumCulled = false;
  group.add(keys);
  const dummy = new T.Object3D();
  const ivory = new T.Color(0xfffef5),
    ebony = new T.Color(0x101014);
  const voices = [...colors, '#ffffff'].map((c) => new T.Color(c));
  const mint = new T.Color(0x34ff9e),
    color = new T.Color();
  const frame = new T.Matrix4(),
    x = new V(),
    y = new V(),
    z = new V();
  const centers = points.map(() => new V());
  const view = new V(0, 0, 1),
    horizontal = new V(1, 0, 0);
  // Five fine lines trace the melody behind the instrument.
  const staff = new T.Group();
  const ink = new T.LineBasicMaterial({ color: 0x9efad2, transparent: true, opacity: 0.29, fog: false });
  const sheet = new T.MeshBasicMaterial({ color: 0x8dfac7, transparent: true, opacity: 0.67, fog: false });
  const head = new T.SphereGeometry(1, 16, 8);
  const stem = new T.BoxGeometry(0.014, 0.54, 0.014);
  const lines: T.BufferGeometry[] = [];
  const staffHeight = (x: number) => 0.16 * x + 1.24 * Math.cos(x * 0.71 + 0.3);
  for (let line = -2; line <= 2; line++) {
    const curve = Array.from({ length: 355 }, (_, i) => {
      const x = -2.6 + i * 0.066;
      return new V(x, staffHeight(x) + 0.175 * line, -9);
    });
    const geometry = new T.BufferGeometry().setFromPoints(curve);
    lines.push(geometry);
    staff.add(new T.Line(geometry, ink));
  }
  [0, 2, 4, 3, 1, -1, 1, 3, 2, 0, -2, -3, 0, 1, 4, 3, 2].forEach((pitch, i) => {
    const x = -2.1 + i * 0.89;
    const y = staffHeight(x) + pitch * 0.0875;
    const note = new T.Mesh(head, sheet);
    note.position.set(x, y, -9);
    note.scale.set(0.119, 0.082, 0.035);
    note.rotation.z = 0.35;
    const bar = new T.Mesh(stem, sheet);
    const dir = pitch > 1 ? -1 : 1;
    bar.position.set(x + 0.107 * dir, y + 0.3 * dir, -9);
    staff.add(note, bar);
  });
  group.add(staff);
  const dust = new T.BufferGeometry();
  const coords = [];
  for (let i = 0; i < 620; i++) {
    coords.push(Math.sin(i * 543.4) * 7.6 + 4, Math.cos(i * 76.32) * 5.6, Math.sin(i * 7) * 6);
  }
  dust.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  const sparkle = new T.PointsMaterial({
    color: 0xb8f3e1,
    size: 1.45,
    transparent: true,
    opacity: 0.38,
    sizeAttenuation: false,
  });
  group.add(new T.Points(dust, sparkle));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const portrait = matchMedia('(max-width: 720px) and (orientation: portrait), (max-aspect-ratio: 4/5)');
  let last = -1;
  let hadStrikes = false;
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
    renderer.setSize(w, h, false);
    const height = (16 * h) / w;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
    if (portrait.matches) {
      group.scale.setScalar(Math.min(1.4, height / 19));
      group.position.set(-2.4, -height * 0.15, 0);
    } else {
      group.scale.set(1, Math.min(1.25, height / 9.7), 1);
      group.position.set(0, 0, 0);
    }
    last = -1;
  }
  resize();
  window.addEventListener('resize', resize);
  let raf = 0,
    previous = 0;
  function draw(time: number) {
    raf = requestAnimationFrame(draw);
    const p = progress.current;
    const moving = Math.abs(p - last) > 0.0001;
    if (!moving && ((motion.matches && !strikes.size && !hadStrikes) || time - previous < 33)) return;
    hadStrikes = strikes.size > 0;
    previous = time;
    last = p;
    const section = Math.min(3, Math.floor(p)),
      ratio = T.MathUtils.smootherstep(p - section, 0, 1);
    const phase = motion.matches ? 0 : time * 0.00048;
    staff.position.x = -p * 1.8;
    staff.position.y = Math.sin(phase * 0.46) * 0.22 - 0.24;
    const roll = [0.63, 0.35, 0.16, 0.46, 0.56];
    const tilt = T.MathUtils.lerp(roll[section], roll[section + 1], ratio);
    const hero = section === 0 ? 1 - ratio : 0;
    const wave = Math.max(0, 1 - Math.abs(p - 2));
    points.forEach((poses, i) => {
      centers[i].lerpVectors(poses[section], poses[section + 1], ratio);
      centers[i].y += 0.09 * Math.sin(phase + i * 0.041);
    });
    let location = 0;
    for (let i = 0; location < centers.length - 1; i++) {
      const black = isBlack(i);
      const j = location - (black ? 1 : 0);
      if (!black) location += 2;
      const t = j / centers.length;
      const center = centers[j];
      x.subVectors(centers[j + 1], centers[Math.max(0, j - 1)]);
      const spacing = x.length() * (j ? 1 : 2);
      x.normalize().lerp(horizontal, wave).normalize();
      z.crossVectors(x, view).normalize();
      z.applyAxisAngle(x, tilt + 0.28 * Math.sin(phase * 0.62 + t * 14) + hero * 0.14);
      y.crossVectors(z, x).normalize();
      frame.makeBasis(x, y, z);
      dummy.quaternion.setFromRotationMatrix(frame);
      const unit = T.MathUtils.lerp(0.2, 0.081 * Math.exp(t * 1.82), hero);
      const size = unit * (6.1 + wave * (5 + 5.5 * Math.cos(phase + t * 40) + 3 * Math.sin(t * 20)));
      dummy.position.copy(center);
      if (black) dummy.position.addScaledVector(y, unit * 0.71).addScaledVector(z, -size * 0.185);
      dummy.scale.set(
        Math.min(0.61, spacing) * (black ? 0.58 : 0.96),
        unit * (black ? 0.68 : 0.88),
        size * (black ? 0.61 : 1),
      );
      // Center the playable octaves on the foreground bend.
      const key = i - 60;
      const strike = strikes.get(key);
      const pulse = strike ? T.MathUtils.clamp(1 + (strike.until - time) / 160, 0, 1) : 0;
      const energy = strikes.size ? pulse : key === 69 ? 0.95 : key === 61 ? 0.82 : key === 52 ? 0.68 : 0;
      dummy.position.addScaledVector(y, -0.24 * unit * energy);
      dummy.updateMatrix();
      keys.setMatrixAt(i, dummy.matrix);
      color
        .copy(black ? ebony : ivory)
        .multiplyScalar(0.16 + t ** 1.4 * 1.05)
        .lerp(strike ? voices[strike.part] : mint, energy);
      keys.setColorAt(i, color);
      keys.count = i + 1;
    }
    strikes.forEach((when, key) => {
      if (time - when.until > 165) strikes.delete(key);
    });
    keys.instanceMatrix.needsUpdate = true;
    keys.instanceColor!.needsUpdate = true;
    renderer.render(scene, camera);
  }
  draw(performance.now());
  canvas.dataset.live = 'true';
  return () => {
    delete canvas.dataset.live;
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    keys.dispose();
    lines.forEach((line) => line.dispose());
    ink.dispose();
    sheet.dispose();
    head.dispose();
    stem.dispose();
    dust.dispose();
    sparkle.dispose();
    geo.dispose();
    material.dispose();
    renderer.dispose();
  };
}
