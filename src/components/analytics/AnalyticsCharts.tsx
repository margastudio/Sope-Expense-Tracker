import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import type { Currency, ExchangeRates } from '../../types/finance';
import type {
  CategoryDonutDatum,
  DailyCumulativeDatum,
  MonthlyComparisonDatum,
} from '../../utils/analytics';
import { convertCurrency, formatMoney } from '../../utils/finance';

function formatCompactAxis(value: number, currency: Currency): string {
  const sym = currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : 'ARS ';
  if (Math.abs(value) >= 1_000_000) return `${sym}${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1000) return `${sym}${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return `${sym}${Math.round(value)}`;
}

interface SharedChartProps {
  currency: Currency;
  exchangeRates: ExchangeRates;
}

interface MonthlyBarProps extends SharedChartProps {
  data: MonthlyComparisonDatum[];
}

export const MonthlyComparisonBarChart: React.FC<MonthlyBarProps> = ({
  data,
  currency,
  exchangeRates,
}) => {
  const converted = React.useMemo(
    () =>
      data.map((d) => ({
        ...d,
        incomeVal: convertCurrency(d.income, 'CNY', currency, exchangeRates),
        expensesVal: convertCurrency(d.expenses, 'CNY', currency, exchangeRates),
        netVal: convertCurrency(d.netBalance, 'CNY', currency, exchangeRates),
      })),
    [data, currency, exchangeRates]
  );

  return (
    <div className="w-full h-[235px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={converted}
          margin={{ top: 12, right: 12, left: 4, bottom: 8 }}
          barGap={6}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#663A29" strokeOpacity={0.09} vertical={false} />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#663A29', fontSize: 12 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={62}
            tickFormatter={(v) => formatCompactAxis(Number(v), currency)}
            tick={{ fill: '#8E6554', fontSize: 11 }}
          />
          <Tooltip
            cursor={{ fill: '#663A29', fillOpacity: 0.05 }}
            content={({ active, payload, label }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0]?.payload as {
                incomeVal: number;
                expensesVal: number;
                netVal: number;
              };
              const isPositive = row.netVal >= 0;
              return (
                <div className="bg-[#FFFDF8] border border-[#663A29]/20 rounded-xl p-3 shadow-lg text-xs tabular-nums min-w-[185px]">
                  <p className="font-semibold text-[#46261A] pb-2 mb-2 border-b border-[#663A29]/10">
                    {label}
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5 text-[#663A29]">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#2F6B4F] inline-block" />
                        Ingresos
                      </span>
                      <span className="font-semibold text-[#215A3E]">
                        {formatMoney(row.incomeVal, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-1.5 text-[#663A29]">
                        <span className="w-2.5 h-2.5 rounded-xs bg-[#B96B74] inline-block" />
                        Gastos
                      </span>
                      <span className="font-semibold text-[#8F2F39]">
                        {formatMoney(row.expensesVal, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4 pt-1.5 mt-1.5 border-t border-[#663A29]/10">
                      <span className="font-semibold text-[#46261A]">Balance neto</span>
                      <span
                        className={`font-bold ${
                          isPositive ? 'text-[#215A3E]' : 'text-[#8F2F39]'
                        }`}
                      >
                        {row.netVal > 0 ? '+' : ''}
                        {formatMoney(row.netVal, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }}
          />
          <Bar
            dataKey="incomeVal"
            name="Ingresos"
            fill="#2F6B4F"
            radius={[6, 6, 0, 0]}
            maxBarSize={38}
          />
          <Bar
            dataKey="expensesVal"
            name="Gastos"
            fill="#B96B74"
            radius={[6, 6, 0, 0]}
            maxBarSize={38}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

interface DonutProps extends SharedChartProps {
  items: CategoryDonutDatum[];
  totalCNY: number;
}

export const CategoryDonutChart: React.FC<DonutProps> = ({
  items,
  totalCNY,
  currency,
  exchangeRates,
}) => {
  const totalConverted = convertCurrency(totalCNY, 'CNY', currency, exchangeRates);
  const convertedItems = React.useMemo(
    () =>
      items.map((item) => ({
        ...item,
        valueConverted: convertCurrency(item.amount, 'CNY', currency, exchangeRates),
      })),
    [items, currency, exchangeRates]
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
      <div className="md:col-span-6 relative h-[220px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={convertedItems}
              dataKey="valueConverted"
              nameKey="category"
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={90}
              paddingAngle={2}
              stroke="#FFFDF8"
              strokeWidth={2}
            >
              {convertedItems.map((entry) => (
                <Cell key={entry.key} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0].payload as (typeof convertedItems)[number];
                return (
                  <div className="bg-[#FFFDF8] border border-[#663A29]/20 rounded-xl px-3 py-2 shadow-lg text-xs tabular-nums">
                    <p className="font-semibold text-[#46261A]">{d.category}</p>
                    <p className="text-[#8E6554] text-[11px]">{d.group}</p>
                    <p className="mt-1 font-bold text-[#46261A]">
                      {formatMoney(d.valueConverted, currency)} · {d.percentage}%
                    </p>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center total readout */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#8E6554]">
            Total gastos
          </span>
          <span className="text-lg font-serif-display font-bold text-[#46261A] tabular-nums leading-tight mt-0.5">
            {formatMoney(totalConverted, currency)}
          </span>
        </div>
      </div>

      {/* Clean legend with amounts & percentages */}
      <div className="md:col-span-6 space-y-2.5 max-h-[250px] overflow-y-auto pr-1">
        {convertedItems.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 py-1.5 border-b border-[#663A29]/8 last:border-b-0 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <div className="min-w-0">
                <span className="font-medium text-[#46261A] block truncate">
                  {item.category}
                </span>
                <span className="text-[11px] text-[#8E6554] block truncate">
                  {item.group}
                </span>
              </div>
            </div>
            <div className="text-right shrink-0 tabular-nums">
              <span className="font-semibold text-[#46261A] block">
                {formatMoney(item.valueConverted, currency)}
              </span>
              <span className="text-[11px] text-[#8E6554] block">{item.percentage}%</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface DailyAreaProps extends SharedChartProps {
  data: DailyCumulativeDatum[];
}

export const DailyCumulativeAreaChart: React.FC<DailyAreaProps> = ({
  data,
  currency,
  exchangeRates,
}) => {
  const converted = React.useMemo(
    () =>
      data.map((d) => ({
        ...d,
        cumulativeVal: convertCurrency(d.cumulativeExpense, 'CNY', currency, exchangeRates),
        dailyVal: convertCurrency(d.dailyExpense, 'CNY', currency, exchangeRates),
      })),
    [data, currency, exchangeRates]
  );

  return (
    <div className="w-full h-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={converted} margin={{ top: 12, right: 12, left: 4, bottom: 8 }}>
          <defs>
            <linearGradient id="sopeCumulativeGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#663A29" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#663A29" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#663A29" strokeOpacity={0.09} vertical={false} />
          <XAxis
            dataKey="day"
            axisLine={false}
            tickLine={false}
            tick={{ fill: '#663A29', fontSize: 11 }}
            interval="preserveStartEnd"
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            width={62}
            tickFormatter={(v) => formatCompactAxis(Number(v), currency)}
            tick={{ fill: '#8E6554', fontSize: 11 }}
          />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const d = payload[0].payload as (typeof converted)[number];
              return (
                <div className="bg-[#FFFDF8] border border-[#663A29]/20 rounded-xl p-3 shadow-lg text-xs tabular-nums">
                  <p className="font-semibold text-[#46261A]">{d.label}</p>
                  <div className="mt-1.5 space-y-1">
                    <div className="flex justify-between gap-4">
                      <span className="text-[#8E6554]">Gasto del día</span>
                      <span className="font-medium text-[#663A29]">
                        {formatMoney(d.dailyVal, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#46261A] font-medium">Acumulado</span>
                      <span className="font-bold text-[#46261A]">
                        {formatMoney(d.cumulativeVal, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="cumulativeVal"
            stroke="#663A29"
            strokeWidth={2.5}
            fill="url(#sopeCumulativeGrad)"
            activeDot={{ r: 5, fill: '#46261A', stroke: '#FFFDF8', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};
