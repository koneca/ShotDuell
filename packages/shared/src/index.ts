import { z } from 'zod';

export const color = z.string().regex(/^#[0-9a-f]{6}$/i, 'HEX-Farbe erforderlich');
export const brandingSchema = z.object({
  name: z.string().trim().min(1).max(60),
  subtitle: z.string().max(100),
  primary: color,
  secondary: color,
  accent: color,
  background: color,
  text: color,
  logoId: z.string().uuid().nullable(),
  backgroundId: z.string().uuid().nullable(),
  faviconId: z.string().uuid().nullable(),
  font: z.enum(['system', 'rounded', 'mono']),
  glow: z.number().int().min(0).max(100),
  opacity: z.number().int().min(10).max(100),
  reflections: z.boolean(),
  footer: z.string().max(140),
  showClock: z.boolean(),
  showLogo: z.boolean(),
  // Defaults are also applied when reading existing v1.0.0 JSON configurations.
  showName: z.boolean().default(true),
  backgroundTransparency: z.number().int().min(0).max(100).default(80),
  backgroundFit: z.enum(['cover', 'contain', 'fill']).default('cover'),
  backgroundLayer: z.enum(['background', 'frame']).default('background'),
  frameInset: z.number().int().min(0).max(20).default(5),
});
export const dashboardSchema = z.object({
  layout: z.enum(['glasses', 'vertical', 'horizontal', 'tiles']),
  teamLimit: z.number().int().min(1).max(100).nullable(),
  rotation: z
    .array(
      z.object({
        view: z.enum(['teams', 'statistics', 'summary']),
        seconds: z.number().int().min(5).max(600),
        enabled: z.boolean(),
      }),
    )
    .length(3)
    .refine(
      (a) => new Set(a.map((x) => x.view)).size === 3 && a.some((x) => x.enabled),
      'Mindestens eine Ansicht aktivieren',
    ),
  animation: z.boolean(),
  progress: z.boolean(),
  hideCursor: z.boolean(),
  teamTitle: z.string().max(80).default('Teamübersicht'),
  statisticsTitle: z.string().max(80).default('Zeitverlauf'),
  lineWidth: z.number().min(1).max(12).default(3),
  sort: z.enum(['name', 'manual', 'count']),
  timezone: z
    .string()
    .max(80)
    .refine((t) => {
      try {
        new Intl.DateTimeFormat('de-DE', { timeZone: t });
        return true;
      } catch {
        return false;
      }
    }, 'Ungültige Zeitzone'),
});
export const teamSchema = z.object({
  name: z.string().trim().min(1).max(70),
  shortName: z.string().max(24).default(''),
  color,
  emoji: z.string().max(20).default(''),
  logoId: z.string().uuid().nullable().default(null),
  sortOrder: z.number().int().min(0).max(10000).default(0),
});
export const defaultBranding: Branding = {
  name: 'ShotDuell',
  subtitle: '',
  primary: '#e879f9',
  secondary: '#36cfff',
  accent: '#a78bfa',
  background: '#0c0817',
  text: '#f7f3ff',
  logoId: null,
  backgroundId: null,
  faviconId: null,
  font: 'system',
  glow: 55,
  opacity: 44,
  reflections: true,
  footer: '',
  showClock: true,
  showLogo: true,
  showName: true,
  backgroundTransparency: 80,
  backgroundFit: 'cover',
  backgroundLayer: 'background',
  frameInset: 5,
};
export const defaultDashboard: DashboardSettings = {
  layout: 'glasses',
  teamLimit: 6,
  rotation: [
    { view: 'teams', seconds: 30, enabled: true },
    { view: 'statistics', seconds: 20, enabled: true },
    { view: 'summary', seconds: 10, enabled: false },
  ],
  animation: true,
  progress: true,
  hideCursor: true,
  teamTitle: 'Teamübersicht',
  statisticsTitle: 'Zeitverlauf',
  lineWidth: 3,
  sort: 'manual',
  timezone: 'Europe/Berlin',
};
export type Branding = z.infer<typeof brandingSchema>;
export type DashboardSettings = z.infer<typeof dashboardSchema>;
export type TeamInput = z.infer<typeof teamSchema>;
export type Team = TeamInput & { id: string; eventId: string; active: boolean; count: number };
export type EventRecord = {
  id: string;
  name: string;
  status: 'draft' | 'active' | 'ended' | 'archived';
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
};
export type Shot = {
  id: string;
  teamId: string;
  teamName: string;
  timestamp: number;
  delta: number;
  requestId: string;
  reverseOf: string | null;
  sessionId?: string;
  note: string;
};
export type Snapshot = {
  event: EventRecord | null;
  teams: Team[];
  shots: Shot[];
  branding: Branding;
  dashboard: DashboardSettings;
  revision: number;
};
export type Role = 'admin' | 'bar';
export type Auth = { role: Role | null; csrf: string | null; setupRequired: boolean };
export const mediaUrl = (id: string | null) => (id ? '/api/v1/media/' + id : undefined);
export function selectTeams(teams: Team[], settings: DashboardSettings): Team[] {
  // Determine the displayed set by count only when a limit is configured.
  // Stable ID tie-break, then optional configured arrangement (no podium or winner labels).
  const active = teams.filter((t) => t.active);
  const selected =
    settings.teamLimit === null
      ? active
      : [...active]
          .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
          .slice(0, settings.teamLimit);
  return selected.sort((a, b) =>
    settings.sort === 'count'
      ? b.count - a.count || a.id.localeCompare(b.id)
      : settings.sort === 'name'
        ? a.name.localeCompare(b.name, 'de') || a.id.localeCompare(b.id)
        : a.sortOrder - b.sortOrder || a.id.localeCompare(b.id),
  );
}
export function niceMax(max: number): number {
  const target = Math.max(10, Math.max(0, max) * 1.15);
  const exp = 10 ** Math.floor(Math.log10(target));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10].find((n) => n * exp >= target) ?? 10) * exp;
}
export type TimelinePeak = { teamId: string; time: number; value: number };
/**
 * Calculate each team's actual cumulative maximum from the original entries,
 * not from an interpolated chart or a sampled bucket. The first occurrence
 * wins a tie. Entries at the same timestamp are applied together.
 * Zero-only curves have no recorded positive peak.
 */
export function timeline(snapshot: Snapshot, from?: number, to?: number) {
  const { event, shots, teams } = snapshot;
  const start = from ?? event?.startedAt ?? event?.createdAt ?? Date.now();
  const end = Math.max(start, to ?? event?.endedAt ?? Date.now());
  const step = Math.max(1000, Math.ceil((end - start) / 240));
  const sorted = [...shots].sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  const emptyTotals = () => Object.fromEntries(teams.map((t) => [t.id, 0])) as Record<string, number>;
  let totals = emptyTotals();
  let i = 0;
  const peaks = new Map<string, TimelinePeak>();
  const samples = new Map<number, number>();
  const consume = (time: number) => {
    const changed = new Set<string>();
    while (i < sorted.length && sorted[i].timestamp <= time) {
      const shot = sorted[i++];
      if (!(shot.teamId in totals)) continue;
      totals[shot.teamId] += shot.delta;
      changed.add(shot.teamId);
    }
    return changed;
  };
  const consider = (teamId: string, time: number) => {
    const value = totals[teamId];
    if (value > 0 && value > (peaks.get(teamId)?.value ?? 0)) peaks.set(teamId, { teamId, time, value });
  };
  consume(start);
  for (const team of teams) consider(team.id, start);
  while (i < sorted.length && sorted[i].timestamp <= end) {
    const time = sorted[i].timestamp;
    for (const teamId of consume(time)) consider(teamId, time);
    // Keep an actual timestamp per bucket, rather than inventing timestamps.
    samples.set(Math.floor((time - start) / step), time);
  }
  // Always retain exact peaks even if they fall inside a downsampled bucket.
  const times = [
    ...new Set([start, end, ...samples.values(), ...Array.from(peaks.values(), (p) => p.time)]),
  ].sort((a, b) => a - b);
  totals = emptyTotals();
  i = 0;
  const points = times.map((time) => {
    consume(time);
    return { time, ...totals };
  });
  return { points, peaks: teams.flatMap((t) => (peaks.has(t.id) ? [peaks.get(t.id)!] : [])) };
}

export function series(snapshot: Snapshot, from?: number, to?: number) {
  return timeline(snapshot, from, to).points;
}
