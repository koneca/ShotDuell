import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { defaultBranding, defaultDashboard } from '../../packages/shared/src/index.ts';

test('Aktives Event vorauswählen, Einstellungen speichern und beide Ebenen sicher zurücksetzen', async ({
  page,
  browser,
}) => {
  await page.goto('/admin/login');
  await page.getByLabel('Admin-Passwort').fill('Testpasswort-fuer-E2E');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Übersicht', exact: true })).toBeVisible();

  const eventId = await page.evaluate(
    async ({ branding, dashboard, requestId }) => {
      const auth = await (await fetch('/api/v1/auth')).json();
      const active = await (await fetch('/api/v1/events/active')).json();
      const send = async (path: string, method: string, body: unknown) => {
        const result = await fetch('/api/v1' + path, {
          method,
          headers: { 'content-type': 'application/json', 'x-csrf-token': auth.csrf },
          body: JSON.stringify(body),
        });
        if (!result.ok) throw Error(await result.text());
        return result.json();
      };
      if (active) await send('/events/' + active.id + '/end', 'POST', {});
      const event = await send('/events', 'POST', { name: 'Aktives Branding-Testevent' });
      const team = await send('/teams', 'POST', {
        eventId: event.id,
        name: 'Testteam',
        color: '#36cfff',
        emoji: '🦊',
      });
      await send('/events/' + event.id + '/start', 'POST', {});
      await send('/teams/' + team.id + '/correction', 'POST', {
        delta: 5,
        note: 'Synthetische Testdaten',
        requestId,
      });
      await send('/branding?eventId=' + event.id, 'PATCH', branding);
      await send('/settings?eventId=' + event.id, 'PATCH', dashboard);
      return event.id;
    },
    {
      branding: {
        ...defaultBranding,
        name: 'Aktiver Name',
        showName: true,
        showClock: true,
        showLogo: true,
        reflections: true,
      },
      dashboard: {
        ...defaultDashboard,
        rotation: [
          { view: 'teams', enabled: true, seconds: 5 },
          { view: 'statistics', enabled: true, seconds: 5 },
          { view: 'summary', enabled: false, seconds: 10 },
        ],
      },
      requestId: randomUUID(),
    },
  );

  // Independent, already-open public display (no admin cookies).
  const tv = await browser.newContext({
    baseURL: 'http://127.0.0.1:8792',
    viewport: { width: 1280, height: 720 },
  });
  const screen = await tv.newPage();
  const rotating = await tv.newPage();
  await screen.goto('/leaderboard');
  await rotating.goto('/dashboard');
  await expect(screen.locator('.brand-title')).toHaveText('Aktiver Name');
  await expect(screen.locator('.clock')).toBeVisible();
  await expect(screen.locator('.brand-symbol')).toBeVisible();
  await expect(screen.locator('path[stroke="white"][stroke-width="2"]')).toHaveCount(1);

  await page.goto('/admin/branding');
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);
  await expect(page.getByRole('region', { name: 'Bearbeitungsbereich' })).toContainText(
    'Live-Dashboard',
  );
  await expect(page.getByLabel('Anwendungsname', { exact: true })).toHaveValue('Aktiver Name');
  for (const label of [
    'Uhrzeit anzeigen',
    'Anwendungsname anzeigen',
    'Logo anzeigen',
    'Glasreflexionen',
  ]) {
    await page.getByLabel(label, { exact: true }).uncheck();
  }
  await page.getByRole('button', { name: 'Branding speichern', exact: true }).click();
  await expect(page.getByText('Branding gespeichert', { exact: true })).toBeVisible();
  for (const display of [screen, rotating]) {
    await expect(display.locator('.clock')).toHaveCount(0);
    await expect(display.locator('.brand-title')).toHaveCount(0);
    await expect(display.locator('.brand-symbol, .brand-logo')).toHaveCount(0);
  }
  await expect(screen.locator('path[stroke="white"][stroke-width="2"]')).toHaveCount(0);
  const saved = await screen.evaluate(async () => (await fetch('/api/v1/snapshot')).json());
  expect(saved.event.id).toBe(eventId);
  expect(saved.branding).toMatchObject({
    showClock: false,
    showName: false,
    showLogo: false,
    reflections: false,
  });

  await page.goto('/admin/dashboard');
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);
  await expect(page.getByRole('region', { name: 'Bearbeitungsbereich' })).toContainText(
    'Live-Dashboard',
  );
  await expect(page.getByLabel('Titel Teamübersicht')).toHaveValue('Teamübersicht');
  await page.getByLabel('Titel Teamübersicht').fill('Live Teamtitel');
  await page.getByLabel('Titel Zeitverlauf').fill('Live Statistiktitel');
  await page.getByRole('button', { name: 'Einstellungen speichern', exact: true }).click();
  await expect(page.getByText('Dashboard gespeichert', { exact: true })).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Live Teamtitel' })).toBeVisible();
  await expect(rotating.getByRole('heading', { name: 'Live Statistiktitel' })).toBeVisible({
    timeout: 12000,
  });
  await screen.reload();
  await expect(screen.getByRole('heading', { name: 'Live Teamtitel' })).toBeVisible();
  await expect(screen.locator('.clock')).toHaveCount(0);
  // Global scope is explicit; saving it cannot modify existing overrides.
  await page.goto('/admin/branding');
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);
  await page.getByLabel('Veranstaltung').selectOption('');
  await expect(page.getByText('Bearbeitet: Globaler Standard', { exact: true })).toBeVisible();
  await page.getByLabel('Anwendungsname', { exact: true }).fill('Globales Testdesign');
  await page.getByRole('button', { name: 'Branding speichern', exact: true }).click();
  await expect(page.getByText('Branding gespeichert', { exact: true })).toBeVisible();
  await expect(screen.locator('.brand-title')).toHaveCount(0);

  // The quick action switches to the active event. Cancelling leaves the live values intact.
  await page.getByRole('button', { name: 'Aktives Event bearbeiten' }).click();
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);
  await expect(page.getByLabel('Anwendungsname', { exact: true })).toHaveValue('Aktiver Name');
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Standard übernehmen', exact: true }).click();
  await expect(screen.locator('.brand-title')).toHaveCount(0);
  await page.getByLabel('Anwendungsname', { exact: true }).fill('Nicht speichern');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Standard übernehmen', exact: true }).click();
  await expect(page.getByText('Globaler Standard übernommen', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Anwendungsname', { exact: true })).toHaveValue('Globales Testdesign');
  await expect(screen.locator('.brand-title')).toHaveText('Globales Testdesign');
  await expect(screen.locator('.clock')).toBeVisible();
  await expect(screen.locator('.brand-symbol')).toBeVisible();
  await expect(screen.locator('path[stroke="white"][stroke-width="2"]')).toHaveCount(1);

  // Factory reset restores only global branding and refreshes the inherited event.
  await page.getByLabel('Veranstaltung').selectOption('');
  await expect(page.getByLabel('Anwendungsname', { exact: true })).toHaveValue('Globales Testdesign');
  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.getByRole('button', { name: 'Werkseinstellungen', exact: true }).click();
  await expect(screen.locator('.brand-title')).toHaveText('Globales Testdesign');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Werkseinstellungen', exact: true }).click();
  await expect(
    page.getByText('Branding auf Werkseinstellungen zurückgesetzt', { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Anwendungsname', { exact: true })).toHaveValue(defaultBranding.name);
  await expect(screen.locator('.brand-title')).toHaveText(defaultBranding.name);
  await page.reload();
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);

  // Dashboard resets use their own scope; branding is unchanged.
  await page.goto('/admin/dashboard');
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);
  await page.getByLabel('Veranstaltung').selectOption('');
  await page.getByLabel('Titel Teamübersicht').fill('Globale Übersicht');
  await page.getByLabel('Titel Zeitverlauf').fill('Globaler Verlauf');
  await page.getByRole('button', { name: 'Einstellungen speichern', exact: true }).click();
  await expect(page.getByText('Dashboard gespeichert', { exact: true })).toBeVisible();
  await expect(screen.getByRole('heading', { name: 'Live Teamtitel' })).toBeVisible();
  await page.getByRole('button', { name: 'Aktives Event bearbeiten' }).click();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Standard übernehmen', exact: true }).click();
  await expect(screen.getByRole('heading', { name: 'Globale Übersicht' })).toBeVisible();
  await page.getByLabel('Veranstaltung').selectOption('');
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Werkseinstellungen', exact: true }).click();
  await expect(
    page.getByText('Dashboard auf Werkseinstellungen zurückgesetzt', { exact: true }),
  ).toBeVisible();
  await expect(screen.getByRole('heading', { name: defaultDashboard.teamTitle })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Veranstaltung')).toHaveValue(eventId);
  const reset = await screen.evaluate(async () => (await fetch('/api/v1/snapshot')).json());
  expect(reset.branding).toEqual(defaultBranding);
  expect(reset.dashboard).toEqual(defaultDashboard);
  expect(reset.event.id).toBe(eventId);
  expect(reset.teams).toHaveLength(1);
  expect(reset.teams[0].count).toBe(5);
  await tv.close();
});
