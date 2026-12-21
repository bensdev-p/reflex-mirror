import * as THREE from 'three';

/** The colours painted into patient.glb. tools/build-patient.mjs uses them too, so they always match. */
export const COLORS = {
  skin: '#e2955f', lip: '#b8663f', mouth: '#4a1712', beard: '#4a3026', hair: '#3a2620',
  brow: '#33211b', sclera: '#f3ece2', iris: '#2b1a12', teeth: '#efe7d8', tongue: '#a8504a',
  shirt: '#33508f', pants: '#4a444b', shoe: '#2c2a2e',
};
export const HAIR_SHADES = [0.85, 1.3]; // each clump of hair is a random shade of the hair colour

const linear = (hex) => new THREE.Color(hex).toArray();
const TOLERANCE = 1.1 / 255; // colours are stored in 8 bits

/** Give the patient a case's own clothes and hair, for example { shirt: '#4f7a63' }. Colours left out keep the original. */
export function dress(root, look = {}) {
  const flat = Object.entries(COLORS).filter(([name]) => name !== 'hair').map(([name, hex]) => [name, linear(hex)]);
  const hair = linear(COLORS.hair);
  root.traverse((o) => {
    const attr = o.geometry?.attributes.color;
    if (!attr) return;
    const painted = (o.userData.painted ??= attr.array.slice()); // recolour from the original each time
    attr.array.set(painted);
    for (let i = 0; i < attr.count; i++) {
      const c = [attr.getX(i), attr.getY(i), attr.getZ(i)];
      const name = flat.find(([, f]) => f.every((x, k) => Math.abs(x - c[k]) < TOLERANCE))?.[0];
      const shade = c[0] / hair[0];
      const isHair = !name && shade > HAIR_SHADES[0] - 0.05 && shade < HAIR_SHADES[1] + 0.05 && hair.every((x, k) => Math.abs(x * shade - c[k]) < 2 * TOLERANCE);
      const to = look[isHair ? 'hair' : name];
      if (to) attr.setXYZ(i, ...linear(to).map((x) => Math.min(1, x * (isHair ? shade : 1))));
    }
    attr.needsUpdate = true;
  });
}
