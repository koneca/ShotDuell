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
// Exact event timestamps, batched into at most ~240 display buckets for long events.
export function series(snapshot: Snapshot, from?: number, to?: number) {
  const { event, shots, teams } = snapshot;
  const start = from ?? event?.startedAt ?? event?.createdAt ?? Date.now();
  const end = Math.max(start, to ?? event?.endedAt ?? Date.now());
  const step = Math.max(1000, Math.ceil((end - start) / 240 / 1000) * 1000);
  const totals: Record<string, number> = Object.fromEntries(teams.map((t) => [t.id, 0]));
  const sorted = [...shots].sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  let i = 0;
  while (i < sorted.length && sorted[i].timestamp < start) {
    const s = sorted[i++];
    totals[s.teamId] = (totals[s.teamId] ?? 0) + s.delta;
  }
  const points: Record<string, number>[] = [];
  const point = (time: number) => {
    while (i < sorted.length && sorted[i].timestamp <= time) {
      const s = sorted[i++];
      totals[s.teamId] = (totals[s.teamId] ?? 0) + s.delta;
    }
    points.push({ time, ...totals });
  };
  point(start);
  for (let t = start + step; t < end; t += step) point(t);
  if (end > start) point(end);
  return points;
}
