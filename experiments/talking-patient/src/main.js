import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { buildRoom } from './room.js';
import { Patient, EXPRESSIONS } from './patient.js';
import { MOVEMENTS } from './shoulder.js';
import { understand } from './understand.js';

// Every file in cases/ is a patient. ?case=frozen-shoulder starts with that one
const CASES = Object.values(import.meta.glob('../cases/*.json', { eager: true, import: 'default' })).sort((a, b) => b.id.localeCompare(a.id));
let caseFile;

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
  side: { pos: new THREE.Vector3(-1.95, 1.5, 3.3), look: new THREE.Vector3(0, 1.3, 0) }, // backward movement cannot be seen from the front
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
  const action = patient.exam?.busy ? patient.exam.action : null;
  const shot = !standing ? SHOTS.sit : action === 'shoulder_abduction' ? SHOTS.wide : action === 'shoulder_extension' ? SHOTS.side : SHOTS.stand;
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
    $(`${p}Real`).textContent = on ? `${patient.exam.measure(side).toFixed(0)}°` : '–';
  }
  if (!bench) $('stats').textContent = `${perf.fps.toFixed(0)} fps, ${perf.ms.toFixed(1)} ms of script per frame\n${renderer.info.render.triangles.toLocaleString()} triangles, ${renderer.info.render.calls} draw calls\n${canvas.width} × ${canvas.height} pixels${bench0 ? `\n\n${bench0}` : ''}`;
}
let bench0 = '';

async function runBenchmark(ms = 10000) {
  bench = { dt: [], cpu: [] };
  $('stats').textContent = 'Measuring…';
  standUp();
  quiet = true;
  patient.exam.command({ side: 'bilateral' });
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
  quiet = false;
  bench0 = `Benchmark (${quality}): ${result.fps} fps\nSlowest 5% of frames: ${result.frameP95} ms\nScript: ${result.scriptMedian} ms typical, ${result.scriptP95} ms slow\n${result.gpu}`;
  readouts();
  return result;
}

// ---------------------------------------------------------------- actions

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function standUp() { standing = true; patient.setPose('patient-stand'); }
function sitDown() { standing = false; raiseRun++; patient.exam.stop(); patient.setPose('patient-sit'); }

async function say(id) {
  $('caption').textContent = patient.lines[id].text;
  if (await patient.say(id)) $('caption').textContent = '';
}
async function raise(request) {
  const run = ++raiseRun;
  if (!standing) { standUp(); await wait(1500); }
  if (run === raiseRun) patient.exam.command(request);
}
let raiseRun = 0;

/** What he says during a movement. It follows what the arm actually did, so it always matches the case. */
let quiet = false;
let hurt = false;
let untilPain = false;
function bindReactions() {
  const on = (name, fn) => patient.exam.addEventListener(name, (e) => { if (!quiet) fn(e); });
  on('started', () => { hurt = false; });
  const has = (id) => id in patient.lines;
  on('hurts', () => { hurt = true; if (!untilPain && has('arc')) say('arc'); });
  on('stuck', () => { if (has('limit')) say('limit'); });
  on('eased', () => say('eases'));
  on('reached', () => { if (untilPain && hurt) say('stopped'); else if (!hurt) say('painless'); });
}

const once = (name) => new Promise((r) => patient.exam.addEventListener(name, r, { once: true }));

let demoRun = 0;
async function demo() {
  const run = ++demoRun;
  const go = () => run === demoRun;
  untilPain = false; last = null;
  sitDown(); setExpression('worried');
  await wait(900); if (!go()) return;
  for (const id of caseFile.demo) { await say(id); await wait(400); if (!go()) return; }
  standUp(); setExpression('neutral');
  await wait(1300); if (!go()) return;
  say('try'); // he talks while the arms start moving
  await wait(1500); if (!go()) return;
  const done = once('done'); // his own reactions play on the way
  await raise({ action: 'shoulder_abduction', side: 'bilateral' }); await done; if (!go()) return;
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
const SIDES = { bilateral: 'both arms', right: 'right arm', left: 'left arm' };
let last = null;
function doExam(request) {
  demoRun++;
  last = request;
  untilPain = request.requestedRange === 'until_pain';
  setExpression('neutral');
  if (!patient.exam.busy) say('okay');
  raise(request);
  const range = untilPain ? ', until it hurts' : request.requestedRange === 'maximum' ? '' : `, to ${request.requestedRange}°`;
  return `${MOVEMENTS[request.action].label}, ${SIDES[request.side]}${range}`;
}
function answer(topic) {
  const { line, mood } = caseFile.history[topic];
  setExpression(mood);
  say(line);
}

/** Everything the student says goes through here: understand it, then let the case decide what happens. */
function hear(text) {
  const r = understand(text, { last, sore: caseFile.sore });
  demoRun++;
  $('status').textContent = `“${text}”`;
  let note;
  if (r.kind === 'exam') note = `Movement: ${doExam(r)}`;
  else if (r.kind === 'history' && caseFile.history[r.topic]) { answer(r.topic); note = `Question: ${r.topic}`; }
  else if (r.kind === 'position') { r.to === 'stand' ? standUp() : sitDown(); say('okay'); note = r.to === 'stand' ? 'Stand up' : 'Sit down'; }
  else if (r.kind === 'lower') { raiseRun++; patient.exam.stop(); note = 'Lower the arms'; }
  else if (r.kind === 'unsupported') note = `${r.what}: understood, but he cannot do this yet.`;
  else { say('unsure'); note = 'Not understood, or this patient has no answer for it.'; }
  $('understood').textContent = note;
  return r;
}
for (const name of Object.keys(EXPRESSIONS)) button('expressions', name[0].toUpperCase() + name.slice(1), () => setExpression(name), name);

$('demo').onclick = demo;
$('raise').onclick = () => doExam({ action: $('movement').value, side: $('side').value, requestedRange: $('until').value });
$('ask').onsubmit = (e) => {
  e.preventDefault();
  const text = $('request').value.trim();
  if (text) { hear(text); $('request').value = ''; }
};
$('lower').onclick = () => { demoRun++; raiseRun++; patient.exam.stop(); };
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

/** Try other findings on the sore arm without editing the case. */
function bindSliders() {
  const ex = patient.exam;
  const f = () => ex.findings[caseFile.sore === 'left' ? 'Left' : 'Right'][$('movement').value];
  const sync = () => {
    const { range, pain } = f();
    $('limit').value = range; $('limitOut').textContent = `${range}°`;
    $('from').disabled = $('to').disabled = !pain;
    $('from').value = pain?.from ?? 0; $('fromOut').textContent = pain ? `${pain.from}°` : 'painless';
    $('to').value = pain?.to ?? 0; $('toOut').textContent = pain ? `${pain.to}°` : 'painless';
    $('speed').value = ex.speed; $('speedOut').textContent = `${ex.speed}°/s`;
  };
  $('movement').onchange = sync;
  $('limit').oninput = (e) => { f().range = +e.target.value; sync(); };
  $('from').oninput = (e) => { const { pain } = f(); pain.from = Math.min(+e.target.value, pain.to - 10); sync(); };
  $('to').oninput = (e) => { const { pain } = f(); pain.to = Math.max(+e.target.value, pain.from + 10); sync(); };
  $('speed').oninput = (e) => { ex.speed = +e.target.value; sync(); };
  $('grimace').oninput = (e) => { patient.manualGrimace = e.target.value / 100; $('grimaceOut').textContent = `${e.target.value}%`; };
  return sync;
}

/** The answer key: what is in the case, and which published source each number came from. */
function showCase() {
  const add = (parent, tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; parent.append(el); return el; };
  const box = $('caseNotes');
  box.replaceChildren();
  add(box, 'p', caseFile.diagnosis).className = 'strong';
  add(box, 'p', caseFile.teaching);
  add(box, 'p', caseFile.review).className = 'hint';
  add(box, 'h4', 'Published sources');
  const sources = add(box, 'ul');
  for (const s of Object.values(caseFile.sources)) {
    const li = add(sources, 'li');
    const a = add(li, 'a', s.title);
    a.href = s.url; a.target = '_blank'; a.rel = 'noreferrer';
    add(li, 'span', ` (${s.publisher}). ${s.supports}`);
  }
  add(box, 'h4', 'Chosen for this patient, not sourced');
  const choices = add(box, 'ul');
  for (const c of caseFile.choices) add(choices, 'li', c);
}

// ---------------------------------------------------------------- start

let started = 0;
setInterval(() => {
  if (!started) return;
  const left = Math.max(0, caseFile.minutes * 60 - Math.floor((Date.now() - started) / 1000));
  $('clock').textContent = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
}, 500);
function enter() {
  if (started || $('enter').disabled) return;
  started = Date.now();
  patient.head.audioCtx.resume(); // browsers only allow sound after a click
  $('intro').classList.add('gone');
  $('intro').inert = true;
  $('timer').hidden = false;
}

/** Back to the door, where the next patient is chosen. */
function leave() {
  demoRun++;
  started = 0;
  patient.stopSpeaking();
  sitDown();
  $('caption').textContent = '';
  $('intro').classList.remove('gone');
  $('intro').inert = false;
  $('timer').hidden = true;
}

let syncSliders;
let choosing = 0;
async function choose(next) {
  const mine = ++choosing;
  demoRun++;
  $('enter').disabled = true;
  $('enter').textContent = 'Loading patient…';
  for (const b of $('patients').children) b.setAttribute('aria-pressed', b.dataset.name === next.id);
  if (!await patient.setCase(next, () => mine === choosing)) return; // another patient was picked meanwhile
  caseFile = next;
  last = null;
  standing = false;
  raiseRun++;
  const [sore, other] = next.sore === 'left' ? ['left', 'right'] : ['right', 'left'];
  $('title').textContent = next.title;
  $('task').textContent = next.task;
  $('status').textContent = 'Ask a question to begin';
  $('understood').textContent = 'Use your own words, or try one of these.';
  $('settingsNote').textContent = `These change the ${sore} arm for the movement picked above, until you change patient.`;
  $('questions').replaceChildren();
  for (const q of ['What brings you in today?', 'How did it start?', 'Is it stiff?', 'Raise both arms out to your sides.', `Raise your ${sore} arm, and stop when it hurts.`, `Now the ${other}.`, 'Keep your elbows bent and rotate your arms outward.']) button('questions', q, () => hear(q));
  document.querySelector('#answer').open = false;
  showCase();
  syncSliders();
  setExpression('worried');
  $('enter').disabled = false;
  $('enter').textContent = 'Enter room';
}
$('enter').onclick = enter;
$('leave').onclick = leave;
document.addEventListener('pointerdown', () => patient.head.audioCtx.resume(), { once: true });
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, button')) return;
  if (e.key === 'Enter' && !started) enter();
  else if (e.key === 'd') { enter(); demo(); }
});

try {
  await patient.load(base);
  for (const [id, { label }] of Object.entries(MOVEMENTS)) $('movement').add(new Option(label, id));
  for (const c of CASES) button('patients', `${c.patient.name}, ${c.patient.age}`, () => choose(c), c.id);
  syncSliders = bindSliders();
  bindReactions();
  await choose(CASES.find((c) => c.id === params.get('case')) ?? CASES[0]);
  renderer.setAnimationLoop(frame);
} catch (err) {
  console.error(err);
  $('enter').textContent = 'The patient could not load';
}

// For the automated checks in tools/check.mjs
Object.assign(window, { reflex: { patient, renderer, scene, camera, step, say, raise, hear, demo, choose, CASES, get caseFile() { return caseFile; }, enterable: () => !$('enter').disabled, runBenchmark, standUp, sitDown, enter, setExpression, cam, SHOTS, stop: () => renderer.setAnimationLoop(null) } });
