import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

interface TrendBadgeProps {
  deltaPercent: number | null;
  label: string;
  /** When true, a decrease is positive (green) — e.g. for Expenses */
  invertPolarity?: boolean;
}

export const TrendBadge: React.FC<TrendBadgeProps> = ({
  deltaPercent,
  label,
  invertPolarity = false,
}) => {
  if (deltaPercent === null || !Number.isFinite(deltaPercent)) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8E6554] tabular-nums">
        <Minus className="w-3 h-3 shrink-0" />
        <span>Sin base previa {label}</span>
      </span>
    );
  }

  if (deltaPercent === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#8E6554] tabular-nums">
        <Minus className="w-3 h-3 shrink-0" />
        <span>0% {label}</span>
      </span>
    );
  }

  const isUp = deltaPercent > 0;
  const isFavorable = invertPolarity ? !isUp : isUp;
  const colorClasses = isFavorable
    ? 'text-[#215A3E] bg-[#ECF5EF]'
    : 'text-[#8F2F39] bg-[#FBEEEF]';

  const Icon = isUp ? ArrowUpRight : ArrowDownRight;
  const formattedPct = Math.abs(deltaPercent) > 999 ? '>999%' : `${Math.abs(deltaPercent)}%`;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums whitespace-nowrap ${colorClasses}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>
        {formattedPct} {label}
      </span>
    </span>
  );
};
