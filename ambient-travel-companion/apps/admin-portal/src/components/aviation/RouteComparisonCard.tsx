import { ArrowRight, CheckCircle2, Plane, AlertTriangle } from 'lucide-react';
import clsx from 'clsx';
import { RouteCorridorBadge } from './AirportCodeBadge';

export function RouteComparisonCard({
  originalFlight,
  originalRoute,
  originalDelayMin,
  originalEta,
  alternativeLabel,
  alternativeCarrier,
  alternativeFlightNumber,
  alternativeOrigin,
  alternativeDestination,
  alternativeEta,
  costDeltaUsd,
  pArriveOnTime,
  inventoryStateLabel = 'SEARCHED INVENTORY',
  selected = false,
  onSelect,
}: Readonly<{
  originalFlight: string;
  originalRoute: string;
  originalDelayMin: number;
  originalEta?: string;
  alternativeLabel: string;
  alternativeCarrier?: string;
  alternativeFlightNumber?: string;
  alternativeOrigin: string;
  alternativeDestination: string;
  alternativeEta?: string;
  costDeltaUsd?: number;
  pArriveOnTime?: number;
  inventoryStateLabel?: string;
  selected?: boolean;
  onSelect?: () => void;
}>) {
  const costText =
    costDeltaUsd == null ? 'Cost Pending Verification' : costDeltaUsd > 0 ? `+$${costDeltaUsd}` : '$0 Delta';

  return (
    <div
      className={clsx(
        'rounded-lg border p-4 transition-all bg-white',
        selected ? 'border-[#2563EB] shadow-md ring-1 ring-[#2563EB]/25' : 'border-[#D8E5F2] hover:border-[#2563EB]/45'
      )}
    >
      <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
        {/* Original disrupted route */}
        <div className="md:col-span-5 rounded-md border border-[#DC2626]/30 bg-[#FEF2F2] p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#DC2626] font-semibold">
            <span className="flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> Original Flight
            </span>
            <span>+{originalDelayMin}m Delay</span>
          </div>
          <div className="font-mono text-sm font-bold text-[#102A43]">{originalFlight}</div>
          <div className="text-xs font-mono text-[#52677D]">
            {originalRoute}
            {originalEta ? ` · ETA ${originalEta}` : ''}
          </div>
        </div>

        {/* Arrow separator */}
        <div className="md:col-span-1 flex justify-center">
          <div className="h-7 w-7 rounded-full bg-[#EAF4FF] border border-[#D8E5F2] flex items-center justify-center text-[#2563EB]">
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Alternative recovery route */}
        <div className="md:col-span-5 rounded-md border border-[#2563EB]/30 bg-[#EAF4FF] p-3 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#1E40AF] font-semibold">
            <span className="flex items-center gap-1">
              <Plane className="h-3 w-3" /> Proposed Recovery ({inventoryStateLabel})
            </span>
            {pArriveOnTime != null && (
              <span>P(Arr) {Math.round(pArriveOnTime <= 1 ? pArriveOnTime * 100 : pArriveOnTime)}%</span>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-semibold text-xs text-[#102A43]">
              {alternativeFlightNumber || alternativeLabel}
              {alternativeCarrier ? ` · ${alternativeCarrier}` : ''}
            </span>
            <RouteCorridorBadge origin={alternativeOrigin} destination={alternativeDestination} compact />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-[#52677D]">
            <span>{alternativeEta ? `ETA ${alternativeEta}` : alternativeLabel}</span>
            <span className="text-[#1E40AF] font-semibold">{costText}</span>
          </div>
        </div>
      </div>

      {onSelect && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onSelect}
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors',
              selected
                ? 'bg-[#2563EB] text-white'
                : 'border border-[#D8E5F2] bg-[#F3F8FD] text-[#102A43] hover:border-[#2563EB] hover:bg-[#EAF4FF]'
            )}
          >
            {selected && <CheckCircle2 className="h-3.5 w-3.5" />}
            {selected ? 'Selected Recovery Option' : 'Select This Route'}
          </button>
        </div>
      )}
    </div>
  );
}
