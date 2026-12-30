const PALETTES = [
  { bg1: '#fde68a', bg2: '#f472b6', ring: '#1e1b2e', accent: '#0284c7', chip: '#fef3c7' },
  { bg1: '#bae6fd', bg2: '#818cf8', ring: '#1e293b', accent: '#db2777', chip: '#e0f2fe' },
  { bg1: '#bbf7d0', bg2: '#2dd4bf', ring: '#064e3b', accent: '#0f766e', chip: '#dcfce7' },
  { bg1: '#fed7aa', bg2: '#fb7185', ring: '#431407', accent: '#ea580c', chip: '#ffedd5' },
  { bg1: '#e9d5ff', bg2: '#38bdf8', ring: '#2e1065', accent: '#7c3aed', chip: '#f3e8ff' },
  { bg1: '#fef08a', bg2: '#4ade80', ring: '#14532d', accent: '#16a34a', chip: '#fef9c3' },
];

const FALLBACK_FACES = ['😊', '🤓', '😄', '😎', '🧑‍🚀', '🧑‍🎨', '🧑‍🍳', '🧑‍🔬', '🦊', '🦉', '🤖', '🌟'];

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickEmoji(name, look) {
  const l = (look || '').toLowerCase();
  if (l.includes('chef') || l.includes('apron') || l.includes('cook') || l.includes('whisk')) return '🧑‍🍳';
  if (l.includes('glass') || l.includes('spectacle') || l.includes('book') || l.includes('nerd')) return '🤓';
  if (l.includes('robot') || l.includes('visor') || l.includes('gadget') || l.includes('circuit')) return '🤖';
  if (l.includes('space') || l.includes('helmet') || l.includes('astro') || l.includes('star')) return '🧑‍🚀';
  if (l.includes('paint') || l.includes('brush') || l.includes('artist') || l.includes('scarf')) return '🧑‍🎨';
  if (l.includes('lab') || l.includes('goggle') || l.includes('science')) return '🧑‍🔬';
  if (l.includes('owl')) return '🦉';
  if (l.includes('fox')) return '🦊';
  if (l.includes('headphone') || l.includes('music')) return '🎧';
  if (l.includes('sunglass') || l.includes('cool') || l.includes('jacket')) return '😎';
  return FALLBACK_FACES[hashString(name || 'tutor') % FALLBACK_FACES.length];
}

export function TutorAvatar({ character, size = 104 }) {
  const name = character?.name || 'Saga Guide';
  const look = character?.look || '';
  const seed = hashString(`${name}|${look}`);
  const palette = PALETTES[seed % PALETTES.length];
  const emoji = pickEmoji(name, look);
  const gradId = `tutor-grad-${seed}`;
  const hasHatDot = seed % 2 === 0;

  return (
    <div
      className="relative shrink-0 select-none"
      style={{ width: size, height: size }}
      title={look ? `${name}: ${look}` : name}
      aria-hidden="true"
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 120 120"
        fill="none"
        className="w-full h-full drop-shadow-sm"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={palette.bg1} />
            <stop offset="100%" stopColor={palette.bg2} />
          </linearGradient>
        </defs>

        {/* Outer halo ring */}
        <circle
          cx="60"
          cy="60"
          r="56"
          fill={`url(#${gradId})`}
          stroke="var(--border)"
          strokeWidth="4"
        />

        {/* Subtle geometric backdrop shapes */}
        <circle cx="28" cy="30" r="9" fill="rgba(255,255,255,0.42)" />
        <circle cx="94" cy="88" r="11" fill="rgba(255,255,255,0.34)" />
        {hasHatDot ? (
          <path d="M90 22 L93 30 L101 33 L93 36 L90 44 L87 36 L79 33 L87 30 Z" fill="rgba(255,255,255,0.82)" />
        ) : (
          <circle cx="90" cy="30" r="6" fill={palette.accent} opacity="0.6" />
        )}

        {/* Inner portrait disc */}
        <circle
          cx="60"
          cy="62"
          r="38"
          fill="rgba(255,255,255,0.9)"
          stroke="var(--border)"
          strokeWidth="2.5"
        />

        {/* Expressive emoji character */}
        <text
          x="60"
          y="76"
          textAnchor="middle"
          fontSize="44"
          style={{ fontFamily: 'system-ui, Apple Color Emoji, Segoe UI Emoji, sans-serif' }}
        >
          {emoji}
        </text>
      </svg>
    </div>
  );
}
