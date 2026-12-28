import { describe, it, expect } from 'vitest';
import {
  defaultDashboard,
  niceMax,
  selectTeams,
  series,
  dashboardSchema,
} from '../packages/shared/src/index.ts';
import { defaultBranding } from '../packages/shared/src/index.ts';
import type { Team, Snapshot } from '../packages/shared/src/index.ts';
const team = (id: string, count: number, active = true): Team => ({
  id,
  eventId: 'e',
  name: id,
  shortName: '',
  color: '#ffffff',
  emoji: '',
  logoId: null,
  sortOrder: 0,
  active,
  count,
});
describe('Dashboard', () => {
  it('begrenzt auf die höchsten Werte, schließt archivierte Teams aus und löst Gleichstand stabil', () => {
    const teams = [team('z', 10), team('a', 10), team('b', 2), team('c', 99, false)];
    expect(selectTeams(teams, { ...defaultDashboard, teamLimit: 1 }).map((t) => t.id)).toEqual(['a']);
    expect(
      selectTeams(teams, { ...defaultDashboard, teamLimit: 2, sort: 'count' }).map((t) => t.id),
    ).toEqual(['a', 'z']);
    expect(selectTeams(teams, { ...defaultDashboard, teamLimit: null })).toHaveLength(3);
    expect(teams[0].id).toBe('z');
  });
  it('reserviert Sicherheitsabstand bei beliebiger Höhe', () => {
    for (const n of [0, 1, 25, 97, 1000, 1234567]) {
      expect(niceMax(n)).toBeGreaterThanOrEqual(Math.max(10, n * 1.15));
      expect(niceMax(n)).toBeLessThanOrEqual(Math.max(20, n * 2.3));
    }
  });
  it('verweigert ungültige Begrenzung oder leere Rotation', () => {
    expect(dashboardSchema.safeParse({ ...defaultDashboard, teamLimit: 0 }).success).toBe(false);
    expect(
      dashboardSchema.safeParse({
        ...defaultDashboard,
        rotation: defaultDashboard.rotation.map((r) => ({ ...r, enabled: false })),
      }).success,
    ).toBe(false);
  });
  it('berücksichtigt den Startwert und die Korrekturbuchung im Zeitverlauf', () => {
    const snapshot: Snapshot = {
      event: { id: 'e', name: 'Test', status: 'ended', createdAt: 0, startedAt: 0, endedAt: 3000 },
      teams: [team('a', 1)],
      shots: [
        {
          id: 's1',
          teamId: 'a',
          teamName: 'a',
          delta: 2,
          timestamp: 1000,
          requestId: '',
          reverseOf: null,
          note: '',
        },
        {
          id: 's2',
          teamId: 'a',
          teamName: 'a',
          delta: -1,
          timestamp: 2000,
          requestId: '',
          reverseOf: null,
          note: '',
        },
      ],
      branding: defaultBranding,
      dashboard: defaultDashboard,
      revision: 0,
    };
    expect(series(snapshot, 1500, 3000)[0].a).toBe(2);
    expect(series(snapshot, 1500, 3000).at(-1)?.a).toBe(1);
  });
});
