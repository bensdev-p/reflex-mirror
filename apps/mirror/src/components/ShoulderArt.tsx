type Curve = [number, number, number, number, number, number, number, number]

/** Fills the space between two curves with evenly spaced muscle fibers. */
function fibers(from: Curve, to: Curve, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1)
    const p = from.map((value, k) => (value + (to[k] - value) * t).toFixed(1))
    return `M${p[0]} ${p[1]}C${p.slice(2).join(' ')}`
  }).join('')
}

const muscles = [
  // Deltoid
  fibers([300, 158, 190, 160, 70, 290, 72, 430], [300, 190, 235, 225, 165, 300, 150, 420], 20),
  fibers([72, 430, 72, 490, 82, 540, 92, 575], [150, 420, 140, 490, 118, 540, 92, 575], 16),
  // Trapezius
  fibers([648, 0, 600, 95, 450, 130, 300, 158], [648, 0, 645, 100, 580, 165, 470, 178], 20),
  // Upper arm
  fibers([92, 575, 58, 650, 40, 740, 25, 830], [150, 500, 140, 600, 100, 720, 80, 830], 14),
  fibers([300, 400, 285, 520, 240, 690, 225, 830], [318, 410, 330, 540, 320, 690, 275, 830], 14),
  // Subscapularis fanning across the scapula
  fibers([350, 360, 430, 330, 520, 280, 588, 262], [330, 390, 385, 450, 425, 520, 446, 572], 26),
  // Latissimus and chest wall
  fibers([318, 410, 345, 510, 410, 600, 450, 760], [330, 400, 400, 520, 470, 600, 500, 640], 9),
]

const ribs = Array.from({ length: 7 }, (_, i) => {
  const y = 262 + i * 74
  const x = 578 - i * 21
  return `M${x} ${y}C${x + 30} ${y + 62} 660 ${y + 72} 730 ${y + 66}L730 ${y + 94}C650 ${y + 100} ${x + 18} ${y + 88} ${x - 12} ${y + 24}Z`
})

const bones = [
  // Body of the scapula
  'M330 384C400 300 500 262 600 256 566 352 506 480 448 574 420 510 380 440 330 384Z',
  // Clavicle
  'M292 154C330 134 400 158 460 178S620 206 712 208L712 250C620 254 520 236 450 214S340 186 300 186C274 180 274 162 292 154Z',
  // Acromion
  'M225 240C250 206 330 200 370 210 402 216 416 240 396 254 370 260 340 270 310 268 280 260 240 256 225 240Z',
  // Glenoid and coracoid
  'M316 264C340 250 380 245 406 250 402 290 390 330 362 350 342 370 326 382 310 380 325 350 325 320 318 300Z',
  // Medial border of the scapula
  'M590 252C530 340 492 440 432 520 416 560 438 588 452 570 506 480 566 352 606 262Z',
  // Humerus
  'M152 330C150 280 185 250 226 255 270 240 305 270 306 330 308 370 285 395 262 410 240 440 226 560 206 640 192 710 172 770 162 835L78 835C100 740 140 620 155 520 168 450 160 380 152 330Z',
]

/** A glowing line drawing of the right shoulder from the front. Decorative, not for teaching anatomy. */
export function ShoulderArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 710 825" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bone" x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#8debd6" stopOpacity="0.75" />
          <stop offset="0.5" stopColor="#4c9c8c" stopOpacity="0.6" />
          <stop offset="1" stopColor="#2d6e62" stopOpacity="0.65" />
        </linearGradient>
        <linearGradient id="fade-right">
          <stop offset="0.8" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <linearGradient id="fade-down" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.72" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" />
        </linearGradient>
        <mask id="shoulder-fade">
          <rect width="710" height="825" fill="url(#fade-right)" />
          <rect width="710" height="825" fill="url(#fade-down)" />
        </mask>
      </defs>
      <g mask="url(#shoulder-fade)" stroke="#75d6c2">
        {ribs.map((d) => (
          <path key={d} d={d} fill="url(#bone)" fillOpacity="0.4" strokeOpacity="0.55" strokeWidth="1.5" />
        ))}
        {muscles.map((d) => (
          <path key={d} d={d} strokeOpacity="0.5" strokeWidth="1.3" />
        ))}
        {bones.map((d, i) => (
          <path key={d} d={d} fill="url(#bone)" fillOpacity={i === 0 ? 0.35 : 1} stroke="#a5f3e2" strokeOpacity={i === 0 ? 0.3 : 1} strokeWidth="2.5" />
        ))}
        <path d="M196 268C222 292 214 330 204 380M178 400C196 460 172 560 150 640" stroke="#c4fff2" strokeOpacity="0.5" strokeWidth="3" />
      </g>
    </svg>
  )
}
