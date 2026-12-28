import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
test('Administration, Live-Dashboard und Bar auf getrennten Geräten', async ({ browser, page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/admin/login');
  await page.getByLabel('Admin-Passwort').fill('Testpasswort-fuer-E2E');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Übersicht', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Event verwalten' }).click();
  const eventName = 'E2E-' + randomUUID().slice(0, 8);
  await page.getByLabel('Eventname').fill(eventName);
  await page.getByRole('button', { name: 'Erstellen', exact: true }).click();
  await expect(page.getByText('Event erstellt', { exact: true })).toBeVisible();
  const row = page.locator('.event-row').filter({ hasText: eventName });
  await row.getByRole('button', { name: 'Starten' }).click();
  await expect(page.getByText('Event gestartet', { exact: true })).toBeVisible();
  await row.getByRole('link', { name: 'Teams', exact: true }).click();
  for (const [name, color, emoji] of [
    ['Test Rot', '#ff3864', '🦊'],
    ['Test Blau', '#36cfff', '🐺'],
    ['Test Grün', '#39ff88', '🐸'],
  ]) {
    await page.getByRole('button', { name: 'Team erstellen' }).click();
    const modal = page.locator('.modal');
    await modal.getByLabel('Name', { exact: true }).fill(name);
    await modal.getByLabel('Farbe', { exact: true }).fill(color);
    await modal.getByLabel('Emoji', { exact: true }).fill(emoji);
    await modal.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(modal).toBeHidden();
  }
  await page.locator('nav').getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByLabel('Anzahl der sichtbaren Teams').fill('2');
  await page.getByRole('button', { name: 'Einstellungen speichern' }).click();
  await expect(page.getByText('Dashboard gespeichert', { exact: true })).toBeVisible();
  // Unabhängige Browser-Sitzungen wie an Bar und TV.
  const tv = await browser.newContext({
      baseURL: 'http://127.0.0.1:8792',
      viewport: { width: 1280, height: 720 },
    }),
    bar = await browser.newContext({
      baseURL: 'http://127.0.0.1:8792',
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
  const screen = await tv.newPage(),
    tablet = await bar.newPage();
  screen.on('pageerror', (e) => errors.push(e.message));
  tablet.on('pageerror', (e) => errors.push(e.message));
  await screen.goto('/leaderboard');
  await expect(screen.getByText('2 von 3 aktiven Teams')).toBeVisible();
  await tablet.goto('/bar');
  await tablet.getByLabel('Bar-PIN').fill('123456');
  await tablet.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(tablet.getByRole('heading', { name: 'Bar · Erfassung' })).toBeVisible();
  await expect(tablet.locator('.bar-team')).toHaveCount(3);
  await tablet.locator('.bar-team').filter({ hasText: 'Test Grün' }).click();
  await expect(tablet.getByText('Test Grün · gespeichert')).toBeVisible();
  await expect(screen.locator('svg title').filter({ hasText: 'Test Grün: 1' })).toHaveCount(1);
  await expect(screen.locator('.display-count strong')).toHaveText('1');
  await tablet.getByRole('button', { name: 'Letzte eigene Erfassung rückgängig' }).click();
  await expect(screen.locator('.display-count strong')).toHaveText('0');
  // Change branding and scale live via authenticated API request from admin page.
  const auth = await page.evaluate(async () => await (await fetch('/api/v1/auth')).json());
  const snapshot = await page.evaluate(async () => await (await fetch('/api/v1/snapshot')).json());
  const team = snapshot.teams.find((t: { name: string }) => t.name === 'Test Blau');
  const result = await page.evaluate(
    async ({ csrf, id, requestId }) => {
      const r = await fetch('/api/v1/teams/' + id + '/correction', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify({ delta: 950, note: 'Skalierungstest', requestId }),
      });
      return r.status;
    },
    { csrf: auth.csrf, id: team.id, requestId: randomUUID() },
  );
  expect(result).toBe(200);
  await expect(screen.locator('svg title').filter({ hasText: 'Test Blau: 950' })).toHaveCount(1);
  const glass = screen.locator('path[data-glass="' + team.id + '"]');
  await expect
    .poll(async () => await glass.evaluate((node: SVGPathElement) => node.getBBox().height))
    .toBeGreaterThan(100);
  await screen.waitForTimeout(500); // Inspect chart after the intentional transition.
  const inside = await glass.evaluate((node: SVGPathElement) => {
    const svg = node.ownerSVGElement!,
      b = node.getBoundingClientRect(),
      s = svg.getBoundingClientRect();
    return b.top >= s.top && b.bottom <= s.bottom && b.left >= s.left && b.right <= s.right;
  });
  expect(inside).toBe(true);
  await screen.screenshot({ path: 'test-results/dashboard-preview.png' });
  await tablet.screenshot({ path: 'test-results/bar-preview.png' });
  await page.screenshot({ path: 'test-results/admin-preview.png' });
  const settings = {
    ...snapshot.dashboard,
    rotation: [
      { view: 'teams', seconds: 5, enabled: true },
      { view: 'statistics', seconds: 5, enabled: true },
      { view: 'summary', seconds: 5, enabled: false },
    ],
  };
  await page.evaluate(
    async ({ csrf, id, settings }) => {
      const r = await fetch('/api/v1/settings?eventId=' + id, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrf },
        body: JSON.stringify(settings),
      });
      if (!r.ok) throw new Error('Settings failed');
    },
    { csrf: auth.csrf, id: snapshot.event.id, settings },
  );
  await page.locator('nav').getByRole('link', { name: 'Branding', exact: true }).click();
  await page.getByLabel('Anwendungsname').fill('Neon Test');
  await page.getByRole('button', { name: 'Branding speichern' }).click();
  await expect(screen.getByText('Neon Test', { exact: true })).toBeVisible();
  await screen.goto('/dashboard');
  await expect(screen.getByRole('heading', { name: 'Zeitverlauf' })).toBeVisible({ timeout: 10000 });
  await screen.goto('/statistics');
  await expect(screen.getByRole('heading', { name: 'Kumulierter Zeitverlauf' })).toBeVisible();
  expect(errors).toEqual([]);
  await tv.close();
  await bar.close();
});
