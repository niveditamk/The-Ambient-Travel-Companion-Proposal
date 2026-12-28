import { CloudRain, Wind, AlertTriangle, CheckCircle2 } from 'lucide-react';
import clsx from 'clsx';
import { AirportCodeBadge } from './AirportCodeBadge';

export function AirportWeatherAlert({
  airportCode,
  condition,
  temperatureC,
  windSpeedKmh,
  delayMinutes = 0,
  congestion = 'Normal',
  source = 'Schedule / Telemetry Advisory',
}: Readonly<{
  airportCode: string;
  condition?: string;
  temperatureC?: number;
  windSpeedKmh?: number;
  delayMinutes?: number;
  congestion?: string;
  source?: string;
}>) {
  const isSevere = delayMinutes >= 45 || /storm|fog|snow|thunder/i.test(condition || '');
  const isModerate = !isSevere && (delayMinutes > 0 || /rain|wind|high/i.test(`${condition || ''} ${congestion}`));

  return (
    <div
      className={clsx(
        'rounded-lg border p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs',
        isSevere
          ? 'border-[#DC2626]/35 bg-[#FEF2F2]'
          : isModerate
          ? 'border-[#F59E0B]/40 bg-[#FFFBEB]'
          : 'border-[#D8E5F2] bg-white'
      )}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={clsx(
            'h-9 w-9 rounded-md border flex items-center justify-center shrink-0',
            isSevere
              ? 'border-[#DC2626]/35 bg-white text-[#DC2626]'
              : isModerate
              ? 'border-[#F59E0B]/40 bg-white text-[#D97706]'
              : 'border-[#2563EB]/30 bg-[#EAF4FF] text-[#2563EB]'
          )}
        >
          {isSevere ? <AlertTriangle className="h-4 w-4" /> : <CloudRain className="h-4 w-4" />}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <AirportCodeBadge
              code={airportCode}
              showCity
              size="sm"
              highlight={isSevere ? 'rose' : isModerate ? 'amber' : 'royal'}
            />
            <span className="font-semibold text-[#102A43]">
              {condition || (delayMinutes >= 45 ? 'Ground Delay Program / Flow Control' : 'VFR Clear Operations')}
            </span>
          </div>
          <div className="text-[11px] font-mono text-[#52677D] mt-1 flex flex-wrap items-center gap-3">
            <span>Temp {temperatureC != null ? `${temperatureC}°C` : '18°C'}</span>
            <span className="inline-flex items-center gap-1">
              <Wind className="h-3 w-3" /> {windSpeedKmh != null ? `${windSpeedKmh} km/h` : '14 km/h'}
            </span>
            <span>Traffic: {congestion}</span>
            <span className="text-[#1E40AF] font-medium">{source}</span>
          </div>
        </div>
      </div>

      <div className="font-mono text-[11px] shrink-0 flex items-center gap-1.5">
        {isSevere ? (
          <span className="text-[#DC2626] font-semibold">DISRUPTION ALERT (+{delayMinutes}m)</span>
        ) : isModerate ? (
          <span className="text-[#B45309] font-semibold">ADVISORY (+{delayMinutes}m)</span>
        ) : (
          <span className="text-[#2563EB] font-semibold inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> NORMAL OPS
          </span>
        )}
      </div>
    </div>
  );
}
