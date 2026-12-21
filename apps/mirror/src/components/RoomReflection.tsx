/** A stand-in for what the glass reflects, so contrast can be judged on a laptop. */
export function RoomReflection() {
  return (
    <svg viewBox="0 0 1080 1920" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id="room-wall" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor="#4a4038" />
          <stop offset="1" stopColor="#2c2520" />
        </linearGradient>
        <linearGradient id="room-floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#40342a" />
          <stop offset="1" stopColor="#221b16" />
        </linearGradient>
        <linearGradient id="room-curtain" x1="0" x2="1">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <stop key={i} offset={i / 6} stopColor={i % 2 ? '#5e5248' : '#463c34'} />
          ))}
        </linearGradient>
        <radialGradient id="room-lamp">
          <stop offset="0" stopColor="#ffcf8d" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffcf8d" stopOpacity="0" />
        </radialGradient>
        <filter id="room-blur" x="-5%" y="-5%" width="110%" height="110%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      <g filter="url(#room-blur)">
        <rect width="1080" height="1920" fill="url(#room-wall)" />
        <path d="M0 300 380 420H1080V0H0Z" fill="#51463d" opacity="0.5" />
        <path d="M0 1560 420 1470H1080V1920H0Z" fill="url(#room-floor)" />
        <path d="M60 470 250 520V1180L60 1230Z" fill="#7d8f9f" />
        <path d="M60 900 250 880V1180L60 1230Z" fill="#59664c" />
        <path d="M150 494V1206M60 840 250 830" stroke="#30281f" strokeWidth="14" />
        <path d="M0 400 90 430V1400H0ZM230 460 385 500V1380H215Z" fill="url(#room-curtain)" />
        <circle cx="985" cy="1090" r="260" fill="url(#room-lamp)" />
        <path d="M740 1190h360v430H740Z" fill="#54402f" />
        <path d="M740 1190h360v18H740ZM760 1240h320v110H760ZM760 1375h320v110H760Z" fill="#634c38" />
        <path d="M935 1100h100l-16-85h-68Z" fill="#e3bf8f" />
        <path d="M968 1100h34v90h-34Z" fill="#94765a" />
        <path d="M845 1190c-34-24-32-86-8-104h36c24 18 26 80-8 104Z" fill="#8a7768" />
        <path d="M855 1090C850 1010 810 960 790 900M855 1090C860 1000 880 950 900 880M855 1090C865 1030 920 990 960 950M855 1090C840 1030 800 1010 765 990" stroke="#48513e" strokeWidth="16" strokeLinecap="round" fill="none" />
        <path d="M0 1420C160 1370 420 1380 520 1440L560 1640 0 1800Z" fill="#6a5b50" />
        <path d="M0 1480C190 1410 380 1440 470 1500L500 1700 0 1840Z" fill="#594b41" />
        <path d="M380 1790 1080 1700V1850L620 1900Z" fill="#574a3f" />
      </g>
      <rect width="1080" height="1920" fill="#17120f" opacity="0.5" />
    </svg>
  )
}
