import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { buildRoom } from './room.js';
import { Patient, EXPRESSIONS } from './patient.js';

const $ = (id) => document.getElementById(id);
// ?kiosk hides the test panel, #low (or ?quality=low) uses the Raspberry Pi settings
const params = new URLSearchParams(location.search);
const base = import.meta.env.BASE_URL;
const quality = params.get('quality') === 'low' || location.hash === '#low' ? 'low' : 'high';
const Q = {
  high: { antialias: true, shadows: true, maxPixelRatio: 2, fps: 60 },
  low: { antialias: false, shadows: false, maxPixelRatio: 0.75, fps: 30 },
}[quality];
document.body.classList.toggle('kiosk', params.has('kiosk'));

// ---------------------------------------------------------------- scene

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.antialias, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = Q.shadows;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b9aa98');
const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 30);

scene.add(new THREE.HemisphereLight('#fff8ee', '#a89a92', 2.3));
const key = new THREE.DirectionalLight('#fff0dc', 2.2);
key.position.set(-1.7, 2.7, 4.2);
key.target.position.set(0, 1, 0);
key.castShadow = Q.shadows;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.6, near: 0.5, far: 9 });
key.shadow.normalBias = 0.03;
key.shadow.radius = 4;
const fill = new THREE.DirectionalLight('#dfe6ff', 0.7);
fill.position.set(3, 1.5, 2);
scene.add(key, key.target, fill);

const room = buildRoom({ shadows: Q.shadows });
scene.add(room.group);

// Two framings, taken from the mockups: seated for the history, standing for the exam
const SHOTS = {
  sit: { pos: new THREE.Vector3(0, 1.22, 1.95), look: new THREE.Vector3(0, 0.98, -0.3) },
  wide: { pos: new THREE.Vector3(0, 1.45, 4.7), look: new THREE.Vector3(0, 1.34, 0) }, // arms out to the side
  stand: { pos: new THREE.Vector3(0, 1.45, 3.95), look: new THREE.Vector3(0, 1.32, 0) },
};
const cam = { pos: SHOTS.sit.pos.clone(), look: SHOTS.sit.look.clone() };
let standing = false;

function resize() {
  const { clientWidth: w, clientHeight: h } = $('stage');
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * Math.min(1, Q.maxPixelRatio));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe($('stage'));
resize();

const patient = new Patient($('stage'), scene, camera);
const SEAT = new THREE.Vector3(0, 0, 0);

// ---------------------------------------------------------------- loop

const perf = { frames: 0, since: performance.now(), cpu: 0, fps: 0, ms: 0, last: 0 };
let bench = null;
const hips = new THREE.Vector3();

function step(dt) {
  patient.tick(dt);
  const k = 1 - Math.exp(-dt / 420);
  const wide = patient.exam?.busy && patient.exam.movement === 'abduction';
  const shot = !standing ? SHOTS.sit : wide ? SHOTS.wide : SHOTS.stand;
  cam.pos.lerp(shot.pos, k);
  cam.look.lerp(shot.look, k);
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
  if (patient.exam) {
    // Keep the stool under him while seated, then roll it back
    if (!standing) { patient.head.objectHips.getWorldPosition(hips); SEAT.set(hips.x, 0, hips.z); } else SEAT.set(-0.15, 0, -1.15);
    room.seat.position.lerp(SEAT, standing ? 1 - Math.exp(-dt / 500) : 1 - Math.exp(-dt / 120));
  }
  renderer.render(scene, camera);
}

function frame(now) {
  const dt = now - perf.last;
  if (dt < 1000 / Q.fps - 3) return;
  perf.last = now;
  const t0 = performance.now();
  step(Math.min(dt, 100));
  const cpu = performance.now() - t0;
  perf.frames++;
  perf.cpu += cpu;
  if (bench) { bench.dt.push(dt); bench.cpu.push(cpu); }
  if (now - perf.since > 500) {
    perf.fps = (1000 * perf.frames) / (now - perf.since);
    perf.ms = perf.cpu / perf.frames;
    Object.assign(perf, { frames: 0, cpu: 0, since: now });
    readouts();
  }
}

function readouts() {
  if (!patient.exam) return;
  for (const [side, p] of [['Right', 'r'], ['Left', 'l']]) {
    const a = patient.exam.arms[side];
    const on = a.weight > 0.98;
    $(`${p}Goal`).textContent = on ? `${a.angle.toFixed(0)}°` : 'idle';
    $(`${p}Real`).textContent = `${patient.exam.measure(side).toFixed(0)}°`;
  }
  if (!bench) $('stats').textContent = `${perf.fps.toFixed(0)} fps, ${perf.ms.toFixed(1)} ms of script per frame\n${renderer.info.render.triangles.toLocaleString()} triangles, ${renderer.info.render.calls} draw calls\n${canvas.width} × ${canvas.height} pixels${bench0 ? `\n\n${bench0}` : ''}`;
}
let bench0 = '';

async function runBenchmark(ms = 10000) {
  bench = { dt: [], cpu: [] };
  $('stats').textContent = 'Measuring…';
  standUp();
  patient.exam.command({ side: 'both' });
  patient.say('onset');
  await wait(ms);
  const sort = (a) => a.slice(1).sort((x, y) => x - y);
  const d = sort(bench.dt), c = sort(bench.cpu);
  const at = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const result = {
    quality, fps: +(1000 / (d.reduce((x, y) => x + y, 0) / d.length)).toFixed(1), frameP95: +at(d, 0.95).toFixed(1),
    scriptMedian: +at(c, 0.5).toFixed(2), scriptP95: +at(c, 0.95).toFixed(2),
    gpu: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown',
  };
  bench = null;
  bench0 = `Benchmark (${quality}): ${result.fps} fps\nSlowest 5% of frames: ${result.frameP95} ms\nScript: ${result.scriptMedian} ms typical, ${result.scriptP95} ms slow\n${result.gpu}`;
  readouts();
  return result;
}

// ---------------------------------------------------------------- actions

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function standUp() { standing = true; patient.setPose('patient-stand'); }
function sitDown() { standing = false; patient.exam.lower(); patient.setPose('patient-sit'); }

async function say(id) {
  $('caption').textContent = patient.lines[id].text;
  if (await patient.say(id)) $('caption').textContent = '';
}
async function raise(opts = {}) {
  if (!standing) { standUp(); await wait(1500); }
  patient.exam.command({ movement: $('movement').value, side: $('side').value, ...opts });
}
const once = (name) => new Promise((r) => patient.exam.addEventListener(name, r, { once: true }));

let demoRun = 0;
async function demo() {
  const run = ++demoRun;
  const go = () => run === demoRun;
  $('movement').value = 'flexion'; $('side').value = 'both';
  sitDown(); setExpression('worried');
  await wait(900); if (!go()) return;
  await say('overhead'); await wait(400); if (!go()) return;
  await say('worried'); await wait(400); if (!go()) return;
  standUp(); setExpression('neutral');
  await wait(1300); if (!go()) return;
  say('try'); // he talks while the arms start moving
  await wait(900); if (!go()) return;
  const reached = once('reached');
  await raise(); await reached; if (!go()) return;
  const done = once('done');
  await Promise.all([say('limit'), done]); if (!go()) return;
  setExpression('relieved');
  await say('relief'); await wait(900); if (!go()) return;
  setExpression('neutral'); sitDown();
}

function setExpression(name) {
  patient.setExpression(name);
  for (const b of $('expressions').children) b.setAttribute('aria-pressed', b.dataset.name === name);
}

const button = (parent, label, fn, name) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = label; b.onclick = fn; if (name) b.dataset.name = name;
  $(parent).append(b);
};
const QUESTIONS = [
  ['What brings you in today?', 'hello', 'worried'], ['When does it hurt?', 'overhead', 'worried'], ['How did it start?', 'onset', 'neutral'],
  ['Does it wake you at night?', 'night', 'worried'], ['Is anything worrying you?', 'worried', 'sad'],
];
for (const [q, id, mood] of QUESTIONS) button('questions', q, () => { demoRun++; setExpression(mood); say(id); });
for (const name of Object.keys(EXPRESSIONS)) button('expressions', name[0].toUpperCase() + name.slice(1), () => setExpression(name), name);

$('demo').onclick = demo;
$('raise').onclick = () => { demoRun++; raise(); };
$('lower').onclick = () => { demoRun++; patient.exam.lower(); };
$('sit').onclick = () => { demoRun++; sitDown(); };
$('stand').onclick = () => { demoRun++; standUp(); };
$('bench').onclick = () => { demoRun++; if (!bench) runBenchmark(); };
$('quality').value = quality;
$('quality').onchange = (e) => { location.hash = e.target.value; location.reload(); };
$('typed').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  demoRun++;
  $('caption').textContent = text;
  const { voice } = await patient.sayTyped(text);
  $('voiceNote').textContent = voice ? `Spoken with ${voice}.` : 'No offline voice was found on this computer, so only his mouth moved.';
  if ($('caption').textContent === text) $('caption').textContent = '';
};

function bindSliders() {
  const ex = patient.exam, right = ex.findings.Right;
  const sync = () => {
    $('limit').value = right.max; $('onset').value = right.onset; $('speed').value = ex.speed;
    $('limitOut').textContent = `${right.max}°`; $('onsetOut').textContent = `${right.onset}°`; $('speedOut').textContent = `${ex.speed}°/s`;
  };
  $('limit').oninput = (e) => { right.max = +e.target.value; right.onset = Math.min(right.onset, right.max - 5); sync(); };
  $('onset').oninput = (e) => { right.onset = Math.min(+e.target.value, right.max - 5); sync(); };
  $('speed').oninput = (e) => { ex.speed = +e.target.value; sync(); };
  $('grimace').oninput = (e) => { patient.manualGrimace = e.target.value / 100; $('grimaceOut').textContent = `${e.target.value}%`; };
  sync();
}

// ---------------------------------------------------------------- start

let started = 0;
function enter() {
  if (started) return;
  started = Date.now();
  patient.head.audioCtx.resume(); // browsers only allow sound after a click
  $('intro').classList.add('gone');
  $('timer').hidden = false;
  setInterval(() => {
    const left = Math.max(0, 720 - Math.floor((Date.now() - started) / 1000));
    $('clock').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  }, 500);
}
$('enter').onclick = enter;
document.addEventListener('pointerdown', () => patient.head.audioCtx.resume(), { once: true });
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, button')) return;
  if (e.key === 'Enter' && !started) enter();
  else if (e.key === 'd') { enter(); demo(); }
});

try {
  await patient.load(base);
  bindSliders();
  setExpression('worried');
  $('enter').disabled = false;
  $('enter').textContent = 'Enter room';
  renderer.setAnimationLoop(frame);
} catch (err) {
  console.error(err);
  $('enter').textContent = 'The patient could not load';
}

// For the automated checks in tools/check.mjs
Object.assign(window, { reflex: { patient, renderer, scene, camera, step, say, raise, demo, runBenchmark, standUp, sitDown, enter, setExpression, cam, SHOTS, stop: () => renderer.setAnimationLoop(null) } });
