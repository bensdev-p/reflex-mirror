import * as THREE from 'three';
import { TalkingHead } from '@met4citizen/talkinghead';
import { LipsyncEn } from '@met4citizen/talkinghead/modules/lipsync-en.mjs';
import { readRest, buildPoses } from './poses.js';
import { ShoulderExam } from './shoulder.js';
import { dress } from './palette.js';

/** Resting faces. Each one is a TalkingHead mood, so blinking and small movements carry on. */
export const EXPRESSIONS = {
  neutral: { eyeWideLeft: 0.15, eyeWideRight: 0.15 },
  worried: { browInnerUp: 0.85, mouthFrownLeft: 0.45, mouthFrownRight: 0.45, mouthPressLeft: 0.15, mouthPressRight: 0.15, eyeWideLeft: 0.35, eyeWideRight: 0.35 },
  sad: { browInnerUp: 1, mouthFrownLeft: 0.8, mouthFrownRight: 0.8, eyesLookDown: 0.3, mouthShrugLower: 0.3, eyeSquintLeft: 0.25, eyeSquintRight: 0.25 },
  relieved: { browInnerUp: 0.3, mouthSmileLeft: 0.45, mouthSmileRight: 0.45, cheekSquintLeft: 0.3, cheekSquintRight: 0.3 },
};

// Full-strength grimace. The mouth part eases off while he talks so the words stay readable.
const GRIMACE_EYES = {
  browDownLeft: 0.75, browDownRight: 0.75, browInnerUp: 0.55, eyeSquintLeft: 1, eyeSquintRight: 1,
  cheekSquintLeft: 0.8, cheekSquintRight: 0.8, noseSneerLeft: 0.7, noseSneerRight: 0.7,
};
const GRIMACE_MOUTH = {
  mouthStretchLeft: 0.75, mouthStretchRight: 0.75, mouthUpperUpLeft: 0.45, mouthUpperUpRight: 0.45,
  mouthLowerDownLeft: 0.5, mouthLowerDownRight: 0.5, mouthFrownLeft: 0.35, mouthFrownRight: 0.35,
};

// By default TalkingHead lowers the lids whenever the eyes or brows drop, which reads as sleepy on this face
const LIDS = { eyeBlinkLeft: 0.06, eyeBlinkRight: 0.06 };

export class Patient {
  #grimaceApplied = 0;
  #speakRun = 0;

  constructor(node, scene, camera) {
    this.manualGrimace = 0;
    this.pose = 'patient-sit';
    this.head = new TalkingHead(node, {
      // We own the scene, camera and render loop; TalkingHead only animates the patient
      avatarOnly: true, avatarOnlyScene: scene, avatarOnlyCamera: camera,
      // The library loads lip-sync by computed path, which bundlers cannot follow
      lipsyncModules: [], lipsyncLang: 'en',
      update: (dt) => this.#afterPose(dt),
    });
    this.head.lipsync.en = new LipsyncEn();
  }

  async load(base) {
    this.base = base;
    let rest;
    await this.head.showAvatar({ url: `${base}patient.glb`, body: 'M', lipsyncLang: 'en', baseline: LIDS }, null, (gltf) => {
      rest = readRest(gltf.scene);
      this.#installPosesAndMoods(rest);
      gltf.scene.traverse((o) => {
        if (!o.isMesh) return;
        o.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
        o.castShadow = true;
        o.receiveShadow = true;
      });
    });
    this.exam = new ShoulderExam(this.head.armature, rest);
    this.setExpression('worried');
    this.setPose('patient-sit', 1);
  }

  /** Become the person in this case: findings, voice and looks. Resolves to false if another was picked meanwhile. */
  async setCase(caseFile, stillWanted = () => true) {
    this.stopSpeaking();
    const lines = await (await fetch(`${this.base}voice/${caseFile.id}/lines.json`)).json();
    await Promise.all(Object.values(lines).map(async (l) => {
      const data = await (await fetch(this.base + l.audio)).arrayBuffer();
      l.buffer = await this.head.audioCtx.decodeAudioData(data);
    }));
    if (!stillWanted()) return false;
    this.lines = lines;
    this.exam.setCase(caseFile);
    dress(this.head.armature, caseFile.look);
    this.setExpression('worried');
    this.setPose('patient-sit', 1);
    return true;
  }

  #installPosesAndMoods(rest) {
    const h = this.head;
    Object.assign(h.poseTemplates, buildPoses(rest));
    // Keep the library's breathing, head, eye, blink and mouth loops, but swap its random catwalk
    // poses for a slow weight shift in whichever pose the patient is in
    const keep = h.animMoods.neutral.anims.filter((a) => a.name !== 'pose');
    const shift = { name: 'pose', delay: [9000, 20000], vs: { pose: [() => this.pose] } };
    for (const [name, baseline] of Object.entries(EXPRESSIONS)) {
      h.animMoods[name] = { baseline, speech: { deltaRate: 0, deltaPitch: 0, deltaVolume: 0 }, anims: [...keep, shift] };
    }
  }

  setExpression(name) {
    this.expression = name;
    this.head.setMood(name);
  }

  setPose(name, ms = 1500) {
    if (this.pose === name && ms > 1) return;
    this.pose = name;
    this.head.poseName = name;
    // The next weight shift is already queued with the pose he had when it was planned, which would sit him back down
    for (const x of this.head.animQueue) if (x.template.name === 'pose' && x.vs?.pose) x.vs.pose = x.vs.pose.map((p) => p && name);
    this.head.setPoseFromTemplate(this.head.poseTemplates[name], ms);
  }

  get speaking() { return this.head.isSpeaking || this.typedSpeaking; }

  /** Play a recorded line with lip-sync. Resolves when he has finished. */
  async say(id) {
    this.stopSpeaking();
    const run = this.#speakRun;
    const l = this.lines[id];
    this.head.speakAudio({ audio: l.buffer, words: l.words, wtimes: l.wtimes, wdurations: l.wdurations });
    while (run === this.#speakRun && this.head.isSpeaking) await new Promise((r) => setTimeout(r, 60));
    return run === this.#speakRun;
  }

  /** Speak any text with a voice installed on this computer. The mouth follows the voice's word events. */
  async sayTyped(text) {
    this.stopSpeaking();
    const run = this.#speakRun;
    // Only voices that run on the device, so nothing typed here leaves the computer
    const voices = window.speechSynthesis?.getVoices().filter((x) => x.localService && x.lang.startsWith('en')) ?? [];
    const voice = voices.find((x) => /david|mark|guy|male/i.test(x.name) && !/female/i.test(x.name)) ?? voices[0];
    const words = [...text.matchAll(/\S+/g)];
    const lengthOf = (w) => 130 + 62 * w.replace(/\W/g, '').length;
    this.typedSpeaking = true;
    const finish = () => { if (run === this.#speakRun) this.typedSpeaking = false; };

    if (voice) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.rate = 0.95;
      u.onboundary = (e) => {
        if (run !== this.#speakRun || (e.name && e.name !== 'word')) return;
        const w = words.find((m) => e.charIndex >= m.index && e.charIndex < m.index + m[0].length);
        if (w) this.#mouth(w[0], 0, lengthOf(w[0]));
      };
      await new Promise((r) => { u.onend = r; u.onerror = r; window.speechSynthesis.speak(u); });
    } else {
      let t = 0;
      for (const [w] of words) { this.#mouth(w, t, lengthOf(w)); t += lengthOf(w) + (/[.,?!]$/.test(w) ? 260 : 20); }
      await new Promise((r) => setTimeout(r, t));
    }
    finish();
    return { voice: voice?.name ?? null };
  }

  #mouth(word, delay, duration) {
    const h = this.head;
    const v = h.lipsyncWordsToVisemes(h.lipsyncPreProcessText(word, 'en'), 'en');
    if (!v?.visemes?.length) return;
    const total = v.times.at(-1) + v.durations.at(-1);
    v.visemes.forEach((name, i) => {
      const t = h.animClock + delay + (v.times[i] / total) * duration;
      const d = (v.durations[i] / total) * duration;
      h.animQueue.push({
        template: { name: 'viseme' },
        ts: [t - Math.min(60, (2 * d) / 3), t + Math.min(25, d / 2), t + d + Math.min(60, d / 2)],
        vs: { [`viseme_${name}`]: [null, name === 'PP' || name === 'FF' ? 0.9 : 0.65, 0] },
      });
    });
  }

  stopSpeaking() {
    this.#speakRun++;
    this.typedSpeaking = false;
    window.speechSynthesis?.cancel();
    this.head.speechQueue.length = 0;
    if (this.head.isSpeaking) this.head.stopSpeaking();
  }

  // Runs every frame after TalkingHead has posed the skeleton and before it updates the face
  #afterPose(dt) {
    if (!this.exam) return;
    this.exam.update(dt);
    const level = Math.max(this.exam.pain, this.manualGrimace);
    if (Math.abs(level - this.#grimaceApplied) < 0.015 && !(level === 0 && this.#grimaceApplied)) {
      if (!level || this.speaking === this.wasSpeaking) return;
    }
    this.#grimaceApplied = level;
    this.wasSpeaking = this.speaking;
    const mouth = this.speaking ? 0.35 : 1;
    const set = (shapes, k) => Object.entries(shapes).forEach(([n, x]) => {
      this.head.setFixedValue(n, level ? Math.max(x * level * k, this.head.getBaselineValue(n) ?? 0) : null);
    });
    set(GRIMACE_EYES, 1);
    set(GRIMACE_MOUTH, mouth);
  }

  tick(dt) { this.head.animate(dt); }
}
