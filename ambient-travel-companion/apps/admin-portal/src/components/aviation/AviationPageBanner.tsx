import { Plane } from 'lucide-react';

export function AviationPageBanner({
  imageSrc,
  imageAlt,
  eyebrow,
  title,
  subtitle,
  badgeText,
  origin = 'MAA',
  destination = 'DEL',
}: Readonly<{
  imageSrc: string;
  imageAlt: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  badgeText?: string;
  origin?: string;
  destination?: string;
}>) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-[#E4DCF0] bg-[#302B36] shadow-sm min-h-[126px]">
      <img
        src={imageSrc}
        alt={imageAlt}
        className="absolute inset-0 w-full h-full object-cover object-center opacity-50"
      />
      <div className="relative bg-gradient-to-r from-[#302B36] via-[#302B36]/88 to-[#762197]/45 px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#FFBC12] font-semibold">
              <Plane className="h-3.5 w-3.5" /> {eyebrow}
            </span>
            {badgeText && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#762197] text-white font-semibold">
                {badgeText}
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">{title}</h2>
          <p className="text-xs text-[#FFF9F1]/90 leading-relaxed">{subtitle}</p>
        </div>

        <div className="inline-flex items-center gap-2.5 self-start lg:self-center rounded-lg border border-white/20 bg-white/10 backdrop-blur-xs px-3.5 py-2 text-xs font-mono text-white shrink-0">
          <span className="font-bold">{origin}</span>
          <span className="flex items-center gap-1 text-[#FFBC12]">
            <span className="w-4 border-b border-dotted border-[#FFBC12]" />
            <Plane className="h-3.5 w-3.5" />
            <span className="w-4 border-b border-dotted border-[#FFBC12]" />
          </span>
          <span className="font-bold">{destination}</span>
        </div>
      </div>
    </div>
  );
}
