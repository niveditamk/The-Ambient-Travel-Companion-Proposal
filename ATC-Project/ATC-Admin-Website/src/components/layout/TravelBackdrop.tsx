/**
 * Route-Aware High-Contrast Aviation Operations Backdrop
 * Renders a distinct daylight aviation photograph and matching vector aerospace motif
 * for each functional area of the portal while preserving crisp white-card contrast.
 */
type BackdropMotif = 'network' | 'radar' | 'weather' | 'governance';

interface RouteBackdropTheme {
  imageSrc: string;
  gradient: string;
  motif: BackdropMotif;
}

const DEFAULT_THEME: RouteBackdropTheme = {
  imageSrc: '/images/login-aircraft-sky.jpg',
  gradient:
    'radial-gradient(circle at 84% 10%, rgba(125,211,252,0.55), transparent 50%), radial-gradient(circle at 14% 88%, rgba(37,99,235,0.20), transparent 52%), linear-gradient(160deg, #B2D7F9 0%, #CEE5FB 48%, #A4CEF7 100%)',
  motif: 'network',
};

function resolveRouteTheme(routePath: string): RouteBackdropTheme {
  if (routePath.startsWith('/trips') || routePath.startsWith('/register')) {
    return {
      imageSrc: routePath.startsWith('/register') ? '/images/fleet-terminal-apron.jpg' : '/images/terminal-departure.jpg',
      gradient:
        'radial-gradient(circle at 80% 12%, rgba(125,211,252,0.48), transparent 52%), linear-gradient(155deg, #B7DAFA 0%, #D3E7FC 52%, #ABD3F7 100%)',
      motif: 'network',
    };
  }
  if (routePath.startsWith('/monitoring')) {
    return {
      imageSrc: '/images/atc-control-tower.jpg',
      gradient:
        'radial-gradient(circle at 22% 18%, rgba(56,189,248,0.38), transparent 48%), linear-gradient(160deg, #A9D2F7 0%, #CCE4FC 50%, #9EC9F4 100%)',
      motif: 'radar',
    };
  }
  if (routePath.startsWith('/agents') || routePath.startsWith('/agent-activity')) {
    return {
      imageSrc: '/images/glass-cockpit-sky.jpg',
      gradient:
        'radial-gradient(circle at 75% 15%, rgba(59,130,246,0.32), transparent 52%), linear-gradient(160deg, #A8CDF2 0%, #CBE2FA 48%, #9BC4EE 100%)',
      motif: 'radar',
    };
  }
  if (routePath.startsWith('/risk-probability') || routePath.startsWith('/recovery-plan')) {
    return {
      imageSrc: routePath.startsWith('/recovery-plan')
        ? '/images/fleet-terminal-apron.jpg'
        : '/images/jetliner-wing-clouds.jpg',
      gradient:
        'radial-gradient(circle at 82% 10%, rgba(125,211,252,0.52), transparent 52%), linear-gradient(155deg, #B0D6FA 0%, #D1E7FD 50%, #A3CEF7 100%)',
      motif: 'weather',
    };
  }
  if (routePath.startsWith('/hybrid-workflow')) {
    return {
      imageSrc: '/images/aircraft-takeoff-runway.jpg',
      gradient:
        'radial-gradient(circle at 20% 20%, rgba(59,130,246,0.30), transparent 50%), linear-gradient(160deg, #AED5F8 0%, #CEE5FC 50%, #A1CCF5 100%)',
      motif: 'weather',
    };
  }
  if (routePath.startsWith('/research-evaluation') || routePath.startsWith('/system') || routePath.startsWith('/admin')) {
    return {
      imageSrc: '/images/dispatch-research-office.jpg',
      gradient:
        'radial-gradient(circle at 82% 10%, rgba(125,211,252,0.48), transparent 52%), linear-gradient(160deg, #B4D7F8 0%, #D2E6FB 50%, #A8CEF4 100%)',
      motif: 'governance',
    };
  }
  if (routePath.startsWith('/approvals') || routePath.startsWith('/human-approval') || routePath.startsWith('/account') || routePath.startsWith('/profile') || routePath.startsWith('/settings')) {
    return {
      imageSrc: '/images/business-lounge-hotel.jpg',
      gradient:
        'radial-gradient(circle at 85% 12%, rgba(147,197,253,0.45), transparent 52%), linear-gradient(160deg, #B8D9F8 0%, #D4E7FC 50%, #AACFF4 100%)',
      motif: 'governance',
    };
  }
  if (routePath.startsWith('/decisions')) {
    return {
      imageSrc: '/images/atc-control-tower.jpg',
      gradient:
        'radial-gradient(circle at 80% 15%, rgba(125,211,252,0.45), transparent 50%), linear-gradient(160deg, #B0D5F8 0%, #CEE4FC 50%, #A3CCF5 100%)',
      motif: 'governance',
    };
  }
  if (routePath.startsWith('/verification')) {
    return {
      imageSrc: '/images/aircraft-takeoff-runway.jpg',
      gradient:
        'radial-gradient(circle at 78% 15%, rgba(96,165,250,0.35), transparent 50%), linear-gradient(160deg, #B2D7F9 0%, #CEE5FB 50%, #A5CEF6 100%)',
      motif: 'radar',
    };
  }
  if (routePath.startsWith('/notifications')) {
    return {
      imageSrc: '/images/terminal-departure.jpg',
      gradient:
        'radial-gradient(circle at 82% 14%, rgba(125,211,252,0.48), transparent 52%), linear-gradient(160deg, #B5D9FA 0%, #D2E8FC 50%, #A7CEF6 100%)',
      motif: 'network',
    };
  }
  return DEFAULT_THEME;
}

export function TravelBackdrop({
  variant = 'portal',
  routePath = '/',
}: Readonly<{ variant?: 'portal' | 'auth' | 'analytics'; routePath?: string }>) {
  const theme = resolveRouteTheme(routePath);

  const hubs = [
    { code: 'SFO', x: 205, y: 268 },
    { code: 'ORD', x: 295, y: 235 },
    { code: 'JFK', x: 368, y: 252 },
    { code: 'LHR', x: 665, y: 215 },
    { code: 'FRA', x: 718, y: 222 },
    { code: 'DXB', x: 865, y: 305 },
    { code: 'DEL', x: 968, y: 295 },
    { code: 'MAA', x: 985, y: 368 },
    { code: 'NRT', x: 1235, y: 258 },
  ];

  const bgGradient =
    variant === 'analytics' && theme === DEFAULT_THEME
      ? 'radial-gradient(circle at 82% 10%, rgba(125,211,252,0.52), transparent 52%), linear-gradient(160deg, #B5D9FA 0%, #D3E8FC 50%, #A9D1F7 100%)'
      : theme.gradient;

  return (
    <div
      data-testid="travel-backdrop"
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      style={{ background: bgGradient }}
    >
      {/* Page-specific high-contrast aviation/operations photograph */}
      <img
        src={theme.imageSrc}
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.26] mix-blend-multiply transition-opacity duration-300"
      />

      {/* Crisp coordinate grid */}
      <div
        className="absolute inset-0 opacity-70"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(16,42,67,0.10) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,42,67,0.10) 1px, transparent 1px)',
          backgroundSize: '68px 68px',
        }}
      />

      {/* Route-matched aviation vector chart overlay */}
      <svg
        viewBox="0 0 1440 820"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full opacity-90"
      >
        {theme.motif === 'network' && (
          <>
            <g fill="#8BBEEB" fillOpacity="0.44" stroke="#2563EB" strokeOpacity="0.52" strokeWidth="1.4">
              <path d="M120 180 L255 150 L360 190 L385 265 L315 335 L250 385 L210 345 L155 280 Z" />
              <path d="M295 425 L385 445 L435 520 L385 655 L335 675 L305 565 Z" />
              <path d="M625 165 L750 145 L805 190 L775 255 L685 265 L625 225 Z" />
              <path d="M635 305 L765 295 L830 375 L790 520 L710 570 L660 475 L620 385 Z" />
              <path d="M815 150 L1065 135 L1235 195 L1255 295 L1145 365 L995 375 L880 315 L810 250 Z" />
              <path d="M1115 495 L1245 485 L1285 560 L1215 615 L1130 575 Z" />
            </g>
            <g fill="none" stroke="#1E40AF" strokeOpacity="0.6" strokeWidth="1.8" strokeDasharray="6 6">
              <path d="M 205 268 Q 286 190 368 252" />
              <path d="M 368 252 Q 515 132 665 215" />
              <path d="M 665 215 Q 785 236 865 305" />
              <path d="M 865 305 Q 925 280 968 295" />
              <path d="M 968 295 Q 980 335 985 368" />
              <path d="M 968 295 Q 1105 220 1235 258" />
            </g>
            {hubs.map((hub) => (
              <g key={hub.code}>
                <circle cx={hub.x} cy={hub.y} r="5" fill="#FFFFFF" stroke="#0B2239" strokeWidth="2.2" />
                <text x={hub.x + 8} y={hub.y + 3} fill="#0B2239" fillOpacity="0.82" fontSize="9.5" fontFamily="monospace" fontWeight="800">
                  {hub.code}
                </text>
              </g>
            ))}
          </>
        )}

        {theme.motif === 'radar' && (
          <g transform="translate(1160, 420)" opacity="0.72">
            <circle cx="0" cy="0" r="140" fill="none" stroke="#1E40AF" strokeOpacity="0.38" strokeWidth="1.5" />
            <circle cx="0" cy="0" r="240" fill="none" stroke="#1E40AF" strokeOpacity="0.32" strokeWidth="1.5" strokeDasharray="6 6" />
            <circle cx="0" cy="0" r="340" fill="none" stroke="#0B2239" strokeOpacity="0.24" strokeWidth="1.4" />
            <line x1="-380" y1="0" x2="380" y2="0" stroke="#1E40AF" strokeOpacity="0.35" strokeWidth="1.2" />
            <line x1="0" y1="-380" x2="0" y2="380" stroke="#1E40AF" strokeOpacity="0.35" strokeWidth="1.2" />
            <circle cx="-110" cy="-95" r="6" fill="#2563EB" />
            <circle cx="95" cy="-145" r="6" fill="#0B2239" />
            <circle cx="-170" cy="115" r="6" fill="#2563EB" />
          </g>
        )}

        {theme.motif === 'weather' && (
          <g fill="none" stroke="#1E40AF" strokeOpacity="0.48">
            <path d="M -40 580 Q 320 430 740 520 T 1480 390" strokeWidth="2" />
            <path d="M -40 640 Q 360 490 780 575 T 1480 450" strokeWidth="1.5" strokeDasharray="8 6" />
            <path d="M -40 700 Q 400 560 820 630 T 1480 510" strokeWidth="1.2" />
            <path d="M 180 650 C 480 360, 880 320, 1290 210" stroke="#0B2239" strokeOpacity="0.45" strokeWidth="2.2" strokeDasharray="5 7" />
          </g>
        )}

        {theme.motif === 'governance' && (
          <g transform="translate(1250, 620)" opacity="0.65">
            <circle cx="0" cy="0" r="105" fill="none" stroke="#1E40AF" strokeOpacity="0.48" strokeWidth="1.6" strokeDasharray="4 6" />
            <circle cx="0" cy="0" r="68" fill="none" stroke="#0B2239" strokeOpacity="0.40" strokeWidth="1.3" />
            <line x1="0" y1="-116" x2="0" y2="116" stroke="#1E40AF" strokeOpacity="0.42" strokeWidth="1.2" />
            <line x1="-116" y1="0" x2="116" y2="0" stroke="#1E40AF" strokeOpacity="0.42" strokeWidth="1.2" />
            <text x="0" y="-122" textAnchor="middle" fill="#0B2239" fontSize="10" fontFamily="monospace" fontWeight="800">
              OPS 000°
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
