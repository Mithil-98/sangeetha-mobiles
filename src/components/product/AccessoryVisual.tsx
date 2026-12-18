import type { AccessoryKind } from '../../config/placeholderArt'
import type { PhoneView } from './PhoneVisual'

interface AccessoryVisualProps {
  kind: AccessoryKind
  /** Product colour, e.g. "#F5F5F5" */
  colorHex: string
  /** "front" shows a second angle where it makes sense */
  view?: PhoneView
  className?: string
}

/**
 * Original, simple SVG drawings of accessories, tinted with the product
 * colour. They sit in the same tall frame as PhoneVisual, so every card,
 * Quick View, Cart and Checkout layout stays the same size. Decorative only.
 */
export function AccessoryVisual({ kind, colorHex, view = 'back', className = '' }: AccessoryVisualProps) {
  const id = `acc-${kind}-${colorHex.slice(1)}-${view}`
  const light = `color-mix(in oklab, ${colorHex} 80%, white)`
  const dark = `color-mix(in oklab, ${colorHex} 72%, black)`
  const alt = view === 'front'

  return (
    <div aria-hidden="true" className={`relative aspect-[9/19] ${className}`}>
      <svg viewBox="0 0 90 190" className="absolute inset-0 size-full overflow-visible drop-shadow-[0_18px_22px_rgba(0,0,0,0.22)]">
        <defs>
          <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={light} />
            <stop offset="55%" stopColor={colorHex} />
            <stop offset="100%" stopColor={dark} />
          </linearGradient>
        </defs>
        {kind === 'charger' && <Charger id={id} dark={dark} alt={alt} />}
        {kind === 'earbuds' && <Earbuds id={id} dark={dark} light={light} alt={alt} />}
        {kind === 'case' && <Case id={id} colorHex={colorHex} dark={dark} alt={alt} />}
        {kind === 'screen-protector' && <Glass colorHex={colorHex} alt={alt} />}
        {kind === 'power-bank' && <PowerBank id={id} dark={dark} alt={alt} />}
        {kind === 'cable' && <Cable colorHex={colorHex} dark={dark} light={light} alt={alt} />}
      </svg>
    </div>
  )
}

interface PartProps {
  id: string
  dark: string
  alt: boolean
}

function Charger({ id, dark, alt }: PartProps) {
  if (alt) {
    // Port side: the USB-C socket
    return (
      <g>
        <rect x="10" y="62" width="70" height="70" rx="16" fill={`url(#${id}-body)`} stroke="rgba(0,0,0,0.12)" />
        <rect x="31" y="92" width="28" height="9" rx="4.5" fill={dark} />
        <rect x="36" y="95" width="18" height="3" rx="1.5" fill="rgba(0,0,0,0.55)" />
      </g>
    )
  }
  return (
    <g>
      <rect x="35" y="34" width="6" height="26" rx="2" fill="#c9c9cc" />
      <rect x="49" y="34" width="6" height="26" rx="2" fill="#c9c9cc" />
      <rect x="14" y="56" width="62" height="86" rx="16" fill={`url(#${id}-body)`} stroke="rgba(0,0,0,0.12)" />
      <rect x="20" y="62" width="14" height="74" rx="7" fill="rgba(255,255,255,0.28)" />
      <rect x="33" y="126" width="24" height="7" rx="3.5" fill={dark} />
    </g>
  )
}

function Earbuds({ id, dark, light, alt }: PartProps & { light: string }) {
  return (
    <g>
      {/* Charging case */}
      <rect x="10" y={alt ? 70 : 92} width="70" height="58" rx="24" fill={`url(#${id}-body)`} stroke="rgba(0,0,0,0.12)" />
      <line x1="12" y1={alt ? 92 : 112} x2="78" y2={alt ? 92 : 112} stroke="rgba(0,0,0,0.18)" strokeWidth="1.2" />
      <circle cx="45" cy={alt ? 112 : 132} r="2" fill={dark} />
      {!alt && (
        <>
          {/* Two buds above the case */}
          <g transform="translate(22 30) rotate(-12)">
            <ellipse cx="10" cy="12" rx="10" ry="11" fill={light} stroke="rgba(0,0,0,0.14)" />
            <rect x="6" y="18" width="8" height="34" rx="4" fill={light} stroke="rgba(0,0,0,0.14)" />
            <ellipse cx="10" cy="9" rx="5" ry="4" fill={dark} />
          </g>
          <g transform="translate(48 26) rotate(12)">
            <ellipse cx="10" cy="12" rx="10" ry="11" fill={light} stroke="rgba(0,0,0,0.14)" />
            <rect x="6" y="18" width="8" height="34" rx="4" fill={light} stroke="rgba(0,0,0,0.14)" />
            <ellipse cx="10" cy="9" rx="5" ry="4" fill={dark} />
          </g>
        </>
      )}
    </g>
  )
}

function Case({ id, colorHex, dark, alt }: PartProps & { colorHex: string }) {
  return (
    <g>
      <rect x="6" y="4" width="78" height="182" rx="16" fill={`url(#${id}-body)`} fillOpacity="0.55" stroke={dark} strokeOpacity="0.5" strokeWidth="2.5" />
      <rect x="11" y="9" width="68" height="172" rx="12" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1" />
      {alt ? (
        // Inside view: the button cut-outs along the side
        <>
          <rect x="3" y="44" width="4" height="22" rx="2" fill={colorHex} stroke={dark} strokeOpacity="0.4" />
          <rect x="83" y="52" width="4" height="34" rx="2" fill={colorHex} stroke={dark} strokeOpacity="0.4" />
        </>
      ) : (
        // Camera opening
        <rect x="12" y="11" width="36" height="36" rx="9" fill="rgba(255,255,255,0.4)" stroke={dark} strokeOpacity="0.45" />
      )}
      <rect x="14" y="14" width="10" height="160" rx="5" fill="rgba(255,255,255,0.22)" />
    </g>
  )
}

function Glass({ colorHex, alt }: { colorHex: string; alt: boolean }) {
  return (
    <g>
      {/* Two sheets: it is a 2-pack */}
      {!alt && <rect x="16" y="14" width="70" height="166" rx="14" fill={colorHex} fillOpacity="0.35" stroke="rgba(0,0,0,0.18)" />}
      <rect x="6" y="6" width="70" height="166" rx="14" fill={colorHex} fillOpacity="0.55" stroke="rgba(0,0,0,0.22)" />
      <rect x="28" y="12" width="26" height="4" rx="2" fill="rgba(0,0,0,0.25)" />
      <path d="M14 150 L58 18 L68 18 L24 150 Z" fill="rgba(255,255,255,0.55)" />
      <path d="M30 160 L64 60 L68 60 L34 160 Z" fill="rgba(255,255,255,0.35)" />
    </g>
  )
}

function PowerBank({ id, dark, alt }: PartProps) {
  return (
    <g>
      <rect x="12" y="20" width="66" height="150" rx="14" fill={`url(#${id}-body)`} stroke="rgba(0,0,0,0.12)" />
      <rect x="18" y="26" width="12" height="138" rx="6" fill="rgba(255,255,255,0.22)" />
      {alt ? (
        // Top edge: ports
        <>
          <rect x="24" y="30" width="16" height="6" rx="3" fill={dark} />
          <rect x="44" y="30" width="16" height="6" rx="3" fill={dark} />
          <rect x="64" y="29" width="8" height="8" rx="1.5" fill={dark} />
        </>
      ) : (
        // Charge level lights
        [0, 1, 2, 3].map((i) => (
          <circle key={i} cx={34 + i * 8} cy="150" r="2.4" fill={i < 3 ? '#4ade80' : dark} />
        ))
      )}
    </g>
  )
}

function Cable({ colorHex, dark, light, alt }: { colorHex: string; dark: string; light: string; alt: boolean }) {
  const plug = (x: number, y: number, rotate: number) => (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect x="-7" y="-14" width="14" height="24" rx="4" fill={light} stroke="rgba(0,0,0,0.15)" />
      <rect x="-5" y="-24" width="10" height="11" rx="3" fill="#c9c9cc" stroke="rgba(0,0,0,0.15)" />
    </g>
  )
  return (
    <g>
      {/* Braided cable coil */}
      <path
        d={alt ? 'M45 40 C 10 60, 80 90, 45 110 S 10 150, 45 160' : 'M24 36 C 24 80, 72 60, 70 100 S 20 120, 26 150 S 66 170, 66 150'}
        fill="none"
        stroke={colorHex}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d={alt ? 'M45 40 C 10 60, 80 90, 45 110 S 10 150, 45 160' : 'M24 36 C 24 80, 72 60, 70 100 S 20 120, 26 150 S 66 170, 66 150'}
        fill="none"
        stroke={dark}
        strokeWidth="7"
        strokeDasharray="2 3"
        strokeOpacity="0.45"
        strokeLinecap="round"
      />
      {alt ? (
        <>
          {plug(45, 40, 0)}
          {plug(45, 166, 180)}
        </>
      ) : (
        <>
          {plug(24, 36, 0)}
          {plug(66, 156, 180)}
        </>
      )}
    </g>
  )
}
