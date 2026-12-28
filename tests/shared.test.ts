import { describe, it, expect } from 'vitest';
import {
  defaultDashboard,
  niceMax,
  selectTeams,
  series,
  timeline,
  brandingSchema,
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
  it('ergänzt nur neue Einstellungen beim Laden von v1.0.0 und validiert Grenzen', () => {
    const {
      showName,
      backgroundTransparency,
      backgroundFit,
      backgroundLayer,
      frameInset,
      ...oldBranding
    } = defaultBranding;
    const { teamTitle, statisticsTitle, lineWidth, ...oldDashboard } = defaultDashboard;
    const b = brandingSchema.parse({
      ...oldBranding,
      name: 'Bestehender Name',
      showLogo: false,
      opacity: 77,
    });
    expect(b).toMatchObject({
      name: 'Bestehender Name',
      showLogo: false,
      opacity: 77,
      showName: true,
      backgroundTransparency: 80,
      frameInset: 5,
    });
    expect(dashboardSchema.parse({ ...oldDashboard, teamLimit: 2 })).toMatchObject({
      teamLimit: 2,
      teamTitle: 'Teamübersicht',
      statisticsTitle: 'Zeitverlauf',
      lineWidth: 3,
    });
    expect(brandingSchema.safeParse({ ...b, backgroundTransparency: 101 }).success).toBe(false);
    expect(dashboardSchema.safeParse({ ...defaultDashboard, lineWidth: 0 }).success).toBe(false);
    expect(
      dashboardSchema.parse({ ...defaultDashboard, teamTitle: '', statisticsTitle: '' }).teamTitle,
    ).toBe('');
  });
  it('behält exakte Höchstwerte aller Teams auch in langen, gebündelten Verläufen', () => {
    const start = Date.UTC(2026, 0, 1),
      end = start + 24 * 3600000;
    const events = [
      ['a', 1000, 3],
      ['a', 2000, 5],
      ['a', 3000, -5],
      ['a', 4000, 5],
      ['b', 5000, 2],
      ['b', 6000, -1],
    ] as const;
    const snapshot: Snapshot = {
      event: {
        id: 'e',
        name: 'Test',
        status: 'ended',
        createdAt: start,
        startedAt: start,
        endedAt: end,
      },
      teams: [team('a', 8), team('b', 1), team('c', 0)],
      shots: events.map(([teamId, offset, delta], index) => ({
        id: String(index),
        teamId,
        teamName: teamId,
        timestamp: start + offset,
        delta,
        requestId: '',
        reverseOf: null,
        note: '',
      })),
      branding: defaultBranding,
      dashboard: { ...defaultDashboard, teamLimit: 1 },
      revision: 0,
    };
    const { points, peaks } = timeline(snapshot);
    expect(peaks).toEqual([
      { teamId: 'a', time: start + 2000, value: 8 },
      { teamId: 'b', time: start + 5000, value: 2 },
    ]);
    expect(points.find((p) => p.time === start + 2000)).toMatchObject({ a: 8, b: 0 });
    expect(points.at(-1)).toMatchObject({ a: 8, b: 1, c: 0 });
    expect(timeline(snapshot, start + 3000, end).peaks[0]).toEqual({
      teamId: 'a',
      time: start + 4000,
      value: 8,
    });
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
