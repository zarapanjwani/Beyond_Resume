import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const axis = { stroke: 'rgb(var(--muted))', fontSize: 11, fontFamily: 'Public Sans Variable, system-ui, sans-serif' };
const tooltipStyle = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--border))', borderRadius: 10, fontSize: 12, color: 'rgb(var(--fg))', boxShadow: '0 12px 28px -10px rgb(var(--shadow) / 0.25)' } as const;
const grid = { stroke: 'rgb(var(--border))', strokeDasharray: '2 4' };

export function ScoreLine({ data, height = 240 }: { data: Array<{ label: string; score: number; tip?: string }>; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`Score trend: ${data.map((d) => `${d.label} ${d.score}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="score-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(var(--gilt))" stopOpacity={0.28} />
              <stop offset="100%" stopColor="rgb(var(--gilt))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 100]} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${v}/100`, 'Score']} labelFormatter={(_, p) => (p?.[0]?.payload as { tip?: string } | undefined)?.tip ?? ''} cursor={{ stroke: 'rgb(var(--gilt))', strokeDasharray: '3 3' }} />
          <Area type="monotone" dataKey="score" stroke="rgb(var(--primary))" strokeWidth={2.25} fill="url(#score-fill)"
            dot={{ r: 3.5, fill: 'rgb(var(--surface))', stroke: 'rgb(var(--gilt))', strokeWidth: 2 }} activeDot={{ r: 6, fill: 'rgb(var(--gilt))', stroke: 'rgb(var(--surface))', strokeWidth: 2 }} animationDuration={900} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

const barColor = (v: number) => (v >= 70 ? 'rgb(var(--success))' : v >= 45 ? 'rgb(var(--warning))' : 'rgb(var(--danger))');

/** Horizontal percentage bars (topic, category, criteria breakdowns). */
export function PercentBars({ data, height }: { data: Array<{ name: string; value: number }>; height?: number }) {
  const h = height ?? Math.max(120, data.length * 38 + 20);
  return (
    <div style={{ height: h }} role="img" aria-label={data.map((d) => `${d.name} ${Math.round(d.value)} percent`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid {...grid} horizontal={false} />
          <XAxis type="number" domain={[0, 100]} tick={axis} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" width={130} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${Math.round(v)}%`, 'Score']} cursor={{ fill: 'rgb(var(--surface-2))' }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={14} background={{ fill: 'rgb(var(--surface-2))', radius: 4 }} animationDuration={800}>{data.map((d) => <Cell key={d.name} fill={barColor(d.value)} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function RoundBars({ data }: { data: Array<{ name: string; value: number }> }) {
  return (
    <div style={{ height: 220 }} role="img" aria-label={data.map((d) => `${d.name} ${Math.round(d.value)}`).join(', ')}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis dataKey="name" tick={axis} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 100]} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => [`${Math.round(v)}/100`, 'Score']} cursor={{ fill: 'rgb(var(--surface-2))' }} />
          <Bar dataKey="value" radius={[6, 6, 0, 0]} barSize={34} animationDuration={800}>{data.map((d, i) => <Cell key={d.name} fill={i % 2 ? 'rgb(var(--gilt))' : 'rgb(var(--primary))'} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Two daily lines (for example sign-ups and active users). */
export function DailyLines({ data, height = 240, a, b }: { data: Array<{ label: string; a: number; b: number }>; height?: number; a: string; b: string }) {
  return (
    <div style={{ height }} role="img" aria-label={`${a} and ${b} per day for the last ${data.length} days`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
          <CartesianGrid {...grid} vertical={false} />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Line type="monotone" name={a} dataKey="a" stroke="rgb(var(--primary))" strokeWidth={2.25} dot={false} />
          <Line type="monotone" name={b} dataKey="b" stroke="rgb(var(--gilt))" strokeWidth={2.25} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
