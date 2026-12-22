import * as THREE from 'three'
import palette from './palette.json'

/** The colors painted into patient.glb. apps/mirror/scripts/build-patient.mjs reads the same file, so they always match. */
const { colors: COLORS, hairShades: HAIR_SHADES } = palette

const linear = (hex: string) => new THREE.Color(hex).toArray()
const TOLERANCE = 1.1 / 255 // colors are stored in 8 bits

/** Gives the patient a case's own clothes and hair, for example { shirt: '#4f7a63' }. Colors left out stay as they are. */
export function dress(root: THREE.Object3D, look: Record<string, string>) {
  const flat = Object.entries(COLORS)
    .filter(([name]) => name !== 'hair')
    .map(([name, hex]) => ({ name, color: linear(hex) }))
  const hair = linear(COLORS.hair)
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const attr: THREE.BufferAttribute | undefined = o.geometry.attributes.color
    if (!attr) return
    for (let i = 0; i < attr.count; i++) {
      const c = [attr.getX(i), attr.getY(i), attr.getZ(i)]
      const name = flat.find((f) => f.color.every((x, k) => Math.abs(x - c[k]) < TOLERANCE))?.name
      const shade = c[0] / hair[0]
      const isHair =
        !name &&
        shade > HAIR_SHADES[0] - 0.05 &&
        shade < HAIR_SHADES[1] + 0.05 &&
        hair.every((x, k) => Math.abs(x * shade - c[k]) < 2 * TOLERANCE)
      const to = look[isHair ? 'hair' : (name ?? '')]
      if (!to) continue
      const [r, g, b] = linear(to).map((x) => Math.min(1, x * (isHair ? shade : 1)))
      attr.setXYZ(i, r, g, b)
    }
    attr.needsUpdate = true
  })
}
