/**
 * Subtle Global Travel Intelligence Ambient Backdrop
 * Pure CSS + lightweight SVG vector world contours & great-circle flight arcs.
 * Strictly non-interactive (pointer-events-none) and reduced-motion friendly.
 */
export function TravelBackdrop({ variant = 'portal' }: { variant?: 'portal' | 'auth' | 'analytics' }) {
  return (
    <div
      data-testid="travel-backdrop"
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{
        background:
          variant === 'auth'
            ? 'radial-gradient(circle at 18% 20%, rgba(32,199,183,0.11), transparent 45%), radial-gradient(circle at 82% 80%, rgba(85,169,255,0.10), transparent 50%), linear-gradient(160deg, #0B1220 0%, #111E30 55%, #0B1220 100%)'
            : variant === 'analytics'
            ? 'radial-gradient(circle at 75% 12%, rgba(85,169,255,0.09), transparent 45%), radial-gradient(circle at 22% 85%, rgba(32,199,183,0.08), transparent 48%), linear-gradient(180deg, #0B1220 0%, #101C2E 100%)'
            : 'radial-gradient(circle at 85% 10%, rgba(32,199,183,0.09), transparent 42%), radial-gradient(circle at 15% 88%, rgba(85,169,255,0.08), transparent 46%), linear-gradient(180deg, #0B1220 0%, #0F1A2B 100%)',
      }}
    >
      {/* Subtle geographic latitude / longitude grid */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #293B50 1px, transparent 1px), linear-gradient(to bottom, #293B50 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />

      {/* Minimalist Global Map Contours, Route Arcs & Glowing Hub Nodes */}
      <svg
        viewBox="0 0 1440 820"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-40"
      >
        <defs>
          <radialGradient id="hubGlowTeal" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#20C7B7" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#20C7B7" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hubGlowBlue" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#55A9FF" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#55A9FF" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Simplified subtle continental outlines */}
        <g fill="#16263A" fillOpacity="0.32" stroke="#293B50" strokeWidth="1" strokeOpacity="0.55">
          {/* North America */}
          <path d="M120 180 L255 150 L360 190 L385 265 L315 335 L250 385 L210 345 L155 280 Z" />
          {/* South America */}
          <path d="M295 425 L385 445 L435 520 L385 655 L335 675 L305 565 Z" />
          {/* Europe */}
          <path d="M625 165 L750 145 L805 190 L775 255 L685 265 L625 225 Z" />
          {/* Africa */}
          <path d="M635 305 L765 295 L830 375 L790 520 L710 570 L660 475 L620 385 Z" />
          {/* Asia */}
          <path d="M815 150 L1065 135 L1235 195 L1255 295 L1145 365 L995 375 L880 315 L810 250 Z" />
          {/* Oceania */}
          <path d="M1115 495 L1245 485 L1285 560 L1215 615 L1130 575 Z" />
        </g>

        {/* Great-circle international flight arcs */}
        <g fill="none" strokeLinecap="round">
          <path
            d="M 215 265 Q 290 205 368 252"
            stroke="#20C7B7"
            strokeOpacity="0.35"
            strokeWidth="1.25"
            strokeDasharray="4 5"
            className="atc-route-animate"
          />
          <path
            d="M 368 252 Q 515 140 665 215"
            stroke="#55A9FF"
            strokeOpacity="0.38"
            strokeWidth="1.35"
            strokeDasharray="5 5"
            className="atc-route-animate"
          />
          <path
            d="M 665 215 Q 785 245 865 305"
            stroke="#20C7B7"
            strokeOpacity="0.35"
            strokeWidth="1.25"
            strokeDasharray="4 6"
            className="atc-route-animate"
          />
          <path
            d="M 865 305 Q 1005 320 1110 410"
            stroke="#55A9FF"
            strokeOpacity="0.35"
            strokeWidth="1.25"
            strokeDasharray="4 5"
            className="atc-route-animate"
          />
          <path
            d="M 1110 410 Q 1185 330 1235 258"
            stroke="#20C7B7"
            strokeOpacity="0.3"
            strokeWidth="1.2"
            strokeDasharray="4 6"
          />
        </g>

        {/* Global Airport Hub Indicators (SFO, JFK, LHR, DXB, SIN, NRT) */}
        {[
          { x: 215, y: 265, teal: true },
          { x: 368, y: 252, teal: false },
          { x: 665, y: 215, teal: true },
          { x: 865, y: 305, teal: false },
          { x: 1110, y: 410, teal: true },
          { x: 1235, y: 258, teal: false },
        ].map((hub, idx) => (
          <g key={idx}>
            <circle cx={hub.x} cy={hub.y} r="16" fill={hub.teal ? 'url(#hubGlowTeal)' : 'url(#hubGlowBlue)'} />
            <circle cx={hub.x} cy={hub.y} r="2.6" fill={hub.teal ? '#20C7B7' : '#55A9FF'} fillOpacity="0.85" />
          </g>
        ))}
      </svg>
    </div>
  );
}
