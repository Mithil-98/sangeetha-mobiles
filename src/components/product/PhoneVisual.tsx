import type { AccessoryKind } from '../../config/placeholderArt'
import { AccessoryVisual } from './AccessoryVisual'

export type PhoneView = 'back' | 'front'

interface PhoneVisualProps {
  /** Body colour, e.g. "#BFA48F" */
  colorHex: string
  lensCount?: 2 | 3
  /** Which side of the phone to draw. */
  view?: PhoneView
  /** Accessories: draw this accessory instead of a phone (same frame size) */
  kind?: AccessoryKind
  className?: string
}

const frameClasses =
  'relative aspect-[9/19] rounded-[18%/8.5%] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.35)] ring-1 ring-black/10'

/**
 * Stylised, original illustration of a phone, drawn with CSS.
 * A placeholder until real product photography and 3D models are added.
 * Decorative only, so it is hidden from screen readers.
 */
export function PhoneVisual({
  colorHex,
  lensCount = 2,
  view = 'back',
  kind,
  className = '',
}: PhoneVisualProps) {
  if (kind) return <AccessoryVisual kind={kind} colorHex={colorHex} view={view} className={className} />

  if (view === 'front') {
    return (
      <div
        aria-hidden="true"
        className={`${frameClasses} p-[3.5%] ${className}`}
        style={{ background: `color-mix(in oklab, ${colorHex} 70%, black)` }}
      >
        {/* Screen with a wallpaper tinted by the body colour */}
        <div
          className="relative size-full overflow-hidden rounded-[15%/7%] bg-neutral-950"
          style={{
            background: `radial-gradient(120% 80% at 20% 15%, color-mix(in oklab, ${colorHex} 85%, white) 0%, transparent 55%), radial-gradient(100% 70% at 85% 90%, color-mix(in oklab, ${colorHex} 60%, black) 0%, transparent 60%), #0b0b0c`,
          }}
        >
          {/* Camera cut-out at the top of the screen */}
          <div className="absolute top-[2.5%] left-1/2 h-[3.2%] w-[32%] -translate-x-1/2 rounded-full bg-black" />
          {/* Glass reflection */}
          <div className="absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-transparent" />
        </div>
      </div>
    )
  }

  return (
    <div
      aria-hidden="true"
      className={`${frameClasses} ${className}`}
      style={{
        background: `linear-gradient(150deg, color-mix(in oklab, ${colorHex} 88%, white) 0%, ${colorHex} 45%, color-mix(in oklab, ${colorHex} 78%, black) 100%)`,
      }}
    >
      {/* Soft reflection along the left edge */}
      <div className="absolute inset-0 rounded-[inherit] bg-gradient-to-r from-white/25 via-transparent to-transparent" />

      {/* Camera module */}
      <div
        className="absolute top-[4%] left-[7%] grid aspect-square w-[44%] grid-cols-2 gap-[8%] rounded-[24%] p-[9%] ring-1 ring-black/10"
        style={{ background: `color-mix(in oklab, ${colorHex} 85%, black)` }}
      >
        {Array.from({ length: lensCount }, (_, index) => (
          <span
            key={index}
            className={`aspect-square rounded-full bg-neutral-900 ring-[3px] ring-black/30 ${
              lensCount === 2 && index === 1 ? 'col-start-1' : ''
            }`}
          >
            <span className="block size-full rounded-full bg-[radial-gradient(circle_at_35%_35%,rgba(255,255,255,0.35),transparent_45%)]" />
          </span>
        ))}
      </div>
    </div>
  )
}
