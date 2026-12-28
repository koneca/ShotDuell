import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  LineChart,
  Customized,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { niceMax, selectTeams, timeline, mediaUrl } from '@shotduell/shared';
import type { Snapshot, Team, TimelinePeak } from '@shotduell/shared';
import { Empty, TeamMark } from './Common.tsx';
function useDimensions() {
  const ref = useRef<HTMLDivElement>(null),
    [size, setSize] = useState({ width: 900, height: 460 });
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([entry]) =>
      setSize({
        width: Math.max(300, entry.contentRect.width),
        height: Math.max(220, entry.contentRect.height),
      }),
    );
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}
function useScale(max: number) {
  const target = niceMax(max),
    [scale, setScale] = useState(target);
  useEffect(() => {
    if (target > scale) setScale(target);
    else if (target < scale) {
      const t = setTimeout(() => setScale(target), 2500);
      return () => clearTimeout(t);
    }
  }, [target, scale]);
  return Math.max(target, scale);
}
export function ShotGlassChart({ snapshot, teams }: { snapshot: Snapshot; teams: Team[] }) {
  const { ref, width, height } = useDimensions(),
    { branding: b, dashboard: d } = snapshot;
  const max = useScale(Math.max(0, ...teams.map((t) => t.count)));
  const left = 48,
    right = 18,
    top = 46,
    bottom = Math.min(112, Math.max(70, height * 0.23)),
    plotH = Math.max(80, height - top - bottom),
    base = top + plotH,
    plotW = width - left - right,
    slot = plotW / Math.max(1, teams.length),
    half = Math.min(86, slot * 0.34),
    font = Math.min(21, Math.max(8, slot * 0.14)),
    numberFont = Math.min(42, Math.max(10, slot * 0.24)),
    markSize = Math.min(34, slot * 0.35, bottom * 0.38);
  return (
    <div ref={ref} className="glass-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Vertikales Diagramm der erfassten Werte"
        width="100%"
        height="100%"
      >
        <defs>
          {teams.map((team, i) => (
            <linearGradient key={team.id} id={'fill' + i} x1="0" x2="1">
              <stop offset="0" stopColor={team.color} stopOpacity={b.opacity / 180} />
              <stop offset=".48" stopColor={team.color} stopOpacity={b.opacity / 100} />
              <stop offset="1" stopColor={team.color} stopOpacity={b.opacity / 180} />
            </linearGradient>
          ))}
        </defs>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const v = (max * i) / 5,
            y = base - (plotH * i) / 5;
          return (
            <g key={i}>
              <line
                x1={left}
                x2={width - right}
                y1={y}
                y2={y}
                stroke="currentColor"
                opacity=".12"
                strokeDasharray={i ? '3 7' : undefined}
              />
              <text
                x={left - 9}
                y={y + 4}
                textAnchor="end"
                fill="currentColor"
                opacity=".58"
                fontSize="12"
              >
                {new Intl.NumberFormat('de-DE', {
                  maximumFractionDigits: 1,
                  notation: 'compact',
                }).format(v)}
              </text>
            </g>
          );
        })}
        {teams.map((t, i) => {
          const x = left + slot * (i + 0.5),
            h = (plotH * t.count) / max,
            y = base - h,
            zero = t.count === 0,
            glassH = zero ? Math.min(24, plotH) : Math.max(1, h),
            rimHalf = zero ? Math.min(half, 23) : half,
            glassY = base - glassH,
            bottomX = rimHalf * 0.69,
            ellipse = Math.min(5, rimHalf * 0.078, glassH * 0.23),
            shape = `M ${-rimHalf} ${glassY} L ${-bottomX} ${base - ellipse} Q ${-bottomX} ${base} ${-bottomX * 0.75} ${base} L ${bottomX * 0.75} ${base} Q ${bottomX} ${base} ${bottomX} ${base - ellipse} L ${rimHalf} ${glassY} Z`;
          const plain = d.layout === 'vertical';
          const label = t.shortName || t.name,
            chars = Math.max(3, Math.floor(slot / (font * 0.57))),
            clipped = label.length > chars ? label.slice(0, chars - 1) + '…' : label;
          const duration = d.animation ? 0.45 : 0;
          return (
            <g key={t.id} transform={`translate(${x},0)`}>
              <title>
                {t.name}: {t.count}
              </title>
              {plain ? (
                <motion.rect
                  animate={{ y: base - h, height: h }}
                  initial={false}
                  transition={{ duration }}
                  x={-half}
                  width={half * 2}
                  rx="6"
                  fill={t.color}
                  opacity=".82"
                />
              ) : (
                <>
                  <motion.path
                    data-glass={t.id}
                    animate={{ d: shape }}
                    initial={false}
                    transition={{ duration }}
                    fill={zero ? 'none' : `url(#fill${i})`}
                    stroke={t.color}
                    strokeWidth={Math.min(2, half * 0.2)}
                    style={{ filter: `drop-shadow(0 0 ${b.glow / 8}px ${t.color}55)` }}
                    opacity={zero ? 0.5 : 1}
                  />
                  <motion.ellipse
                    animate={{ cy: glassY, rx: rimHalf, ry: ellipse }}
                    initial={false}
                    transition={{ duration }}
                    cx="0"
                    stroke={t.color}
                    fill={b.background}
                    strokeWidth="1.5"
                    opacity=".95"
                  />
                  {b.reflections && (
                    <motion.path
                      animate={{
                        d: `M ${-rimHalf * 0.77} ${glassY + Math.min(9, glassH * 0.2)} L ${-bottomX * 0.72} ${base - Math.min(9, glassH * 0.2)}`,
                        opacity: zero || glassH <= 18 ? 0 : 0.4,
                      }}
                      initial={false}
                      transition={{ duration }}
                      stroke="white"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  )}
                </>
              )}
              <motion.text
                animate={{ y: Math.min(y, glassY) - 12 }}
                initial={false}
                transition={{ duration }}
                x="0"
                fill={t.color}
                fontSize={numberFont}
                fontWeight="800"
                textAnchor="middle"
              >
                {t.count}
              </motion.text>
              {t.logoId ? (
                <image
                  href={mediaUrl(t.logoId)}
                  x={-markSize / 2}
                  y={base + 11}
                  height={markSize}
                  width={markSize}
                  preserveAspectRatio="xMidYMid meet"
                />
              ) : (
                <text x="0" y={base + markSize + 10} fontSize={markSize} textAnchor="middle">
                  {t.emoji || '●'}
                </text>
              )}
              <text
                x="0"
                y={base + bottom - 10}
                fill="currentColor"
                fontWeight="650"
                fontSize={font}
                textAnchor="middle"
              >
                {clipped}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
export function TeamChart({ snapshot }: { snapshot: Snapshot }) {
  const { dashboard: d } = snapshot,
    teams = selectTeams(snapshot.teams, d),
    max = niceMax(Math.max(0, ...teams.map((t) => t.count)));
  if (!snapshot.event)
    return (
      <Empty
        title="Bereit für das nächste Event"
        description="Sobald eine Veranstaltung gestartet wurde, erscheint hier die Live-Übersicht."
      />
    );
  if (!teams.length)
    return (
      <Empty
        title="Noch keine Teams"
        description="Teams können in der Administration hinzugefügt werden."
      />
    );
  if (d.layout === 'tiles')
    return (
      <div
        className="tile-grid"
        style={{
          gridTemplateColumns: `repeat(${Math.min(teams.length, Math.max(2, Math.ceil(Math.sqrt(teams.length))))},minmax(0,1fr))`,
        }}
      >
        {teams.map((t) => (
          <div key={t.id} className="score-tile" style={{ borderColor: t.color + '55' }}>
            <TeamMark team={t} />
            <strong style={{ color: t.color }}>{t.count}</strong>
            <span>{t.name}</span>
          </div>
        ))}
      </div>
    );
  if (d.layout === 'horizontal')
    return (
      <div className="horizontal-chart">
        {teams.map((t) => (
          <div key={t.id} className="horizontal-line">
            <TeamMark team={t} size={34} />
            <span>{t.shortName || t.name}</span>
            <div className="horizontal-track">
              <motion.div
                initial={false}
                animate={{ width: `${(t.count / max) * 100}%` }}
                style={{ background: t.color }}
                transition={{ duration: d.animation ? 0.4 : 0 }}
              />
            </div>
            <b style={{ color: t.color }}>{t.count}</b>
          </div>
        ))}
      </div>
    );
  return <ShotGlassChart snapshot={snapshot} teams={teams} />;
}
type PeakChartState = {
  xAxisMap?: Record<string, { scale: (value: number) => number }>;
  yAxisMap?: Record<string, { scale: (value: number) => number }>;
  offset?: { left: number; top: number; width: number; height: number };
};
type Bubble = { x: number; y: number; w: number; h: number };
/** Place compact labels around the true data points. Shift nearby labels
 * rather than letting them overlap in the usual small-team dashboard.
 * Leader lines retain the connection when a label needs to move. */
function PeakOverlay({
  peaks,
  teams,
  timezone,
  background,
  text,
  xAxisMap,
  yAxisMap,
  offset,
}: PeakChartState & {
  peaks: TimelinePeak[];
  teams: Team[];
  timezone: string;
  background: string;
  text: string;
}) {
  const xScale = xAxisMap?.['0']?.scale,
    yScale = yAxisMap?.['0']?.scale;
  if (!xScale || !yScale || !offset || offset.width < 5 || offset.height < 5) return null;
  const formatter = new Intl.DateTimeFormat('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    timeZone: timezone,
  });
  const w = Math.min(68, offset.width),
    h = 22;
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  const minX = offset.left,
    maxX = offset.left + offset.width - w;
  const minY = Math.max(2, offset.top - 28),
    maxY = Math.max(minY, offset.top + offset.height - h);
  const used: Bubble[] = [];
  const overlaps = (a: Bubble, b: Bubble) =>
    a.x < b.x + b.w + 4 && a.x + a.w + 4 > b.x && a.y < b.y + b.h + 4 && a.y + a.h + 4 > b.y;
  return (
    <g className="peak-bubbles" pointerEvents="none">
      {peaks.map((peak) => {
        const team = teams.find((t) => t.id === peak.teamId);
        if (!team) return null;
        const cx = xScale(peak.time),
          cy = yScale(peak.value);
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) return null;
        const candidates: Bubble[] = [];
        const add = (x: number, y: number) =>
          candidates.push({ x: clamp(x, minX, maxX), y: clamp(y, minY, maxY), w, h });
        add(cx - w / 2, cy - h - 10);
        add(cx - w / 2, cy + 10);
        for (let ring = 1; ring <= 6; ring++) {
          for (const v of [-1, 1])
            for (const u of [0, -1, 1, -2, 2])
              add(cx - w / 2 + u * (w / 2 + 4) * ring, cy + (v < 0 ? -h - 10 : 10) + v * ring * (h + 4));
        }
        const candidate =
          candidates.find((c) => used.every((u) => !overlaps(c, u))) ??
          candidates.reduce(
            (best, c) =>
              used.filter((u) => overlaps(c, u)).length < used.filter((u) => overlaps(best, u)).length
                ? c
                : best,
            candidates[0],
          );
        used.push(candidate);
        const time = formatter.format(peak.time);
        const endX = clamp(cx, candidate.x, candidate.x + w),
          endY = clamp(cy, candidate.y, candidate.y + h);
        return (
          <g
            key={team.id}
            data-peak-team={team.id}
            aria-label={team.name + ': ' + peak.value + ' um ' + time}
          >
            <title>
              {team.name}: {peak.value} um {time}
            </title>
            <line
              x1={cx}
              y1={cy}
              x2={endX}
              y2={endY}
              stroke={team.color}
              strokeWidth={1.2}
              opacity={0.8}
            />
            <circle cx={cx} cy={cy} r={3.5} fill={team.color} stroke={background} strokeWidth={1.5} />
            <rect
              x={candidate.x}
              y={candidate.y}
              width={w}
              height={h}
              rx={h / 2}
              fill={background}
              stroke={team.color}
              strokeWidth={1.5}
            />
            <text
              x={candidate.x + w / 2}
              y={candidate.y + h / 2}
              dominantBaseline="central"
              textAnchor="middle"
              fill={text}
              fontSize={Math.min(11.5, w / 6)}
              fontWeight={650}
            >
              {time}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function StatsChart({
  snapshot,
  selected,
  from,
  to,
}: {
  snapshot: Snapshot;
  selected?: string[];
  from?: number;
  to?: number;
}) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const { points: data, peaks } = useMemo(
    () =>
      timeline(
        snapshot,
        from,
        to ??
          snapshot.event?.endedAt ??
          snapshot.shots.reduce((last, shot) => Math.max(last, shot.timestamp), now),
      ),
    [snapshot, from, to, now],
  );
  const teams = snapshot.teams.filter((t) => !selected || selected.includes(t.id));
  const fmt = (v: number) =>
    new Intl.DateTimeFormat('de-DE', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: snapshot.dashboard.timezone,
    }).format(v);
  if (!snapshot.event || !teams.length)
    return (
      <Empty
        title="Keine Statistik verfügbar"
        description="Die Zeitreihe entsteht aus den gespeicherten Erfassungen."
      />
    );
  return (
    <div className="stats-chart">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 34, right: 25, bottom: 12, left: 2 }}>
          <CartesianGrid stroke="currentColor" strokeOpacity={0.12} strokeDasharray="4 6" />
          <XAxis
            dataKey="time"
            type="number"
            domain={['dataMin', 'dataMax']}
            tickFormatter={fmt}
            stroke="currentColor"
            tick={{ fontSize: 12 }}
            minTickGap={45}
          />
          <YAxis
            allowDecimals={false}
            stroke="currentColor"
            tick={{ fontSize: 12 }}
            width={44}
            domain={[0, 'auto']}
          />
          <Tooltip
            labelFormatter={(v) => fmt(Number(v))}
            contentStyle={{
              background: snapshot.branding.background,
              border: '1px solid #736485',
              borderRadius: 12,
              color: snapshot.branding.text,
            }}
          />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {teams.map((t) => (
            <Line
              key={t.id}
              type="monotoneX"
              dataKey={t.id}
              name={t.name}
              stroke={t.color}
              strokeWidth={snapshot.dashboard.lineWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={false}
              isAnimationActive={false}
              connectNulls
            />
          ))}
          <Customized
            component={
              <PeakOverlay
                peaks={peaks}
                teams={teams}
                timezone={snapshot.dashboard.timezone}
                background={snapshot.branding.background}
                text={snapshot.branding.text}
              />
            }
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Summary({ snapshot }: { snapshot: Snapshot }) {
  const sum = snapshot.teams.reduce((s, t) => s + t.count, 0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const start = snapshot.event?.startedAt;
  const minutes =
    start == null ? null : Math.max(0, Math.floor(((snapshot.event?.endedAt ?? now) - start) / 60000));
  const duration =
    minutes === null
      ? '—'
      : minutes >= 60
        ? Math.floor(minutes / 60) + ' h ' + (minutes % 60) + ' min'
        : minutes + ' min';
  return (
    <div className="summary-grid">
      <div className="metric">
        <span>Erfassungen gesamt</span>
        <strong>{sum}</strong>
      </div>
      <div className="metric">
        <span>Teams</span>
        <strong>{snapshot.teams.length}</strong>
      </div>
      <div className="metric">
        <span>Eventdauer</span>
        <strong className="metric-name">{duration}</strong>
      </div>
    </div>
  );
}
