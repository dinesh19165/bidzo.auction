import React from 'react';

function pointsFromData(data: { name: string; value: number }[], width = 300, height = 60) {
  if (!data.length) {
    return [] as Array<[number, number]>;
  }

  const max = Math.max(...data.map((d) => d.value));
  const min = Math.min(...data.map((d) => d.value));
  const len = data.length;
  return data.map((d, i) => {
    const x = len === 1 ? width / 2 : (i / (len - 1)) * width;
    const y = height - ((d.value - min) / (max - min || 1)) * height;
    return [x, y] as [number, number];
  });
}

export function SalesChart({
  width = 300,
  height = 60,
  data = [{ name: 'Revenue', value: 0 }],
  activeIndex = 0,
  onSelect,
}: {
  width?: number;
  height?: number;
  data?: Array<{ name: string; value: number }>;
  activeIndex?: number;
  onSelect?: (index: number) => void;
}) {
  const pts = pointsFromData(data, width, height);
  const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join(' ');

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible" role="group" aria-label="Interactive revenue overview">
      <defs>
        <linearGradient id="vendor-revenue-chart-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#2563eb" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((ratio) => <line key={ratio} x1="0" y1={height * ratio} x2={width} y2={height * ratio} stroke="#e2e8f0" strokeDasharray="3 5" />)}
      <path d={d || `M 0 ${height} L ${width} ${height}`} fill="none" stroke="#2563eb" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d ? `${d} L ${width} ${height} L 0 ${height} Z` : `M 0 ${height} L ${width} ${height} L 0 ${height} Z`} fill="url(#vendor-revenue-chart-fill)" />
      {pts.map(([x, y], index) => (
        <circle
          key={`${data[index]?.name || index}-${index}`}
          cx={x}
          cy={y}
          r={activeIndex === index ? 5 : 3.5}
          fill={activeIndex === index ? '#f97316' : '#2563eb'}
          stroke="white"
          strokeWidth="2"
          role={onSelect ? 'button' : undefined}
          tabIndex={onSelect ? 0 : undefined}
          aria-label={`${data[index]?.name || 'Revenue'} revenue: ${data[index]?.value ?? 0}`}
          onClick={onSelect ? () => onSelect(index) : undefined}
          onKeyDown={onSelect ? (event: React.KeyboardEvent<SVGCircleElement>) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect(index);
            }
          } : undefined}
          className={onSelect ? 'cursor-pointer focus:outline-none' : undefined}
        />
      ))}
    </svg>
  );
}

export default SalesChart;
