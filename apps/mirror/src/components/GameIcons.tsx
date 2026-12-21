/** Soft, rounded game icons. Each stroke is drawn twice so it looks lit from the upper left. */

const frame = { viewBox: '0 0 120 120', className: 'size-full', fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

function Shade({ id, from, to }: { id: string; from: string; to: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0.1" stopColor={from} />
      <stop offset="0.9" stopColor={to} />
    </linearGradient>
  )
}

export function StethoscopeIcon() {
  return (
    <svg {...frame}>
      <defs>
        <Shade id="steth" from="#a8f0dd" to="#3f9c88" />
        <Shade id="steth-metal" from="#ffffff" to="#a9adb0" />
      </defs>
      <path d="M36 16C22 18 18 28 20 42l3 12M58 18c13 3 16 13 11 25l-5 11" stroke="url(#steth-metal)" strokeWidth="6" />
      <path d="M22 50c2 16 9 23 19 23s19-7 23-19M40 73c-10 12-6 36 14 38 20 1 30-12 34-30" stroke="url(#steth)" strokeWidth="7" />
      <path d="M36 16h4M56 17l-3 1" stroke="url(#steth)" strokeWidth="11" />
      <circle cx="91" cy="68" r="17" fill="url(#steth)" />
      <circle cx="91" cy="68" r="10" fill="#4fae99" stroke="#b9f5e6" strokeWidth="2" />
    </svg>
  )
}

export function MicroscopeIcon() {
  return (
    <svg {...frame}>
      <defs>
        <Shade id="scope" from="#ded3ff" to="#8672c9" />
      </defs>
      <path d="M72 40c24 8 28 44 2 56H56" stroke="url(#scope)" strokeWidth="13" />
      <g transform="rotate(30 62 38)">
        <rect x="52" y="14" width="20" height="44" rx="5" fill="url(#scope)" />
        <rect x="55" y="4" width="14" height="13" rx="4" fill="#cbbdf7" />
        <rect x="56" y="56" width="12" height="12" rx="3" fill="#9583d6" />
        <path d="M58 20v30" stroke="#f1ecff" strokeWidth="2.5" opacity="0.7" />
      </g>
      <rect x="22" y="76" width="40" height="8" rx="4" fill="#cbbdf7" />
      <rect x="22" y="100" width="76" height="13" rx="6.5" fill="url(#scope)" />
    </svg>
  )
}

export function BookIcon() {
  return (
    <svg {...frame}>
      <defs>
        <Shade id="book" from="#ffd3c4" to="#ec9681" />
      </defs>
      <path d="M8 40c18-7 38-6 52 4 14-10 34-11 52-4v58c-18-5-36-4-52 5-16-9-34-10-52-5Z" fill="#cf6f5a" />
      <path d="M14 30c17-7 34-5 46 6v58c-13-9-30-11-46-6Z" fill="url(#book)" />
      <path d="M106 30c-17-7-34-5-46 6v58c13-9 30-11 46-6Z" fill="url(#book)" />
      <path d="M60 36v58" stroke="#c9705d" strokeWidth="2.5" />
      <path d="M14 88c16-5 33-3 46 6 13-9 30-11 46-6" stroke="#fff0ea" strokeWidth="2" opacity="0.7" />
    </svg>
  )
}

export function MagnifierIcon() {
  return (
    <svg {...frame}>
      <defs>
        <Shade id="lens" from="#ffe5b0" to="#cf9a4a" />
      </defs>
      <path d="m76 76 7 7" stroke="#b98a45" strokeWidth="9" />
      <path d="m87 87 14 14" stroke="url(#lens)" strokeWidth="16" />
      <circle cx="52" cy="50" r="33" fill="rgb(255 255 255 / 0.08)" stroke="url(#lens)" strokeWidth="10" />
      <path d="M33 47c2-10 8-15 17-17" stroke="#fff" strokeWidth="4" opacity="0.5" />
    </svg>
  )
}
