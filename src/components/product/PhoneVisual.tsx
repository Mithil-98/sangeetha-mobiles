interface PhoneVisualProps {
  /** Body colour, e.g. "#BFA48F" */
  colorHex: string
  lensCount?: 2 | 3
  className?: string
}

/**
 * Stylised, original illustration of the back of a phone, drawn with CSS.
 * A placeholder until real product photography and 3D models are added.
 * Decorative only, so it is hidden from screen readers.
 */
export function PhoneVisual({ colorHex, lensCount = 2, className = '' }: PhoneVisualProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative aspect-[9/19] rounded-[18%/8.5%] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.35)] ring-1 ring-black/10 ${className}`}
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
