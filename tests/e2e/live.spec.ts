import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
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
  await expect(screen.locator('.clock')).toHaveText(/^\d{2}:\d{2}:\d{2}$/);
  // A real bar PIN session can add a team without administrator privileges.
  await tablet.getByRole('button', { name: 'Team hinzufügen' }).click();
  const barModal = tablet.getByRole('dialog', { name: 'Team hinzufügen' });
  await barModal.getByLabel('Name', { exact: true }).fill('Team aus Bar');
  await barModal.getByLabel('Emoji (optional)').fill('🦉');
  await tablet.screenshot({ path: 'test-results/v101-bar-create.png' });
  await barModal.getByRole('button', { name: 'Team anlegen' }).click();
  await expect(barModal).toBeHidden();
  await expect(tablet.locator('.bar-team')).toHaveCount(4);
  await expect(screen.getByText('2 von 4 aktiven Teams')).toBeVisible();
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
  // Titles and line width are editable through the admin form, not just the API.
  await page.locator('nav').getByRole('link', { name: 'Dashboard', exact: true }).click();
  await page.getByLabel('Titel Teamübersicht').fill('');
  await page.getByLabel('Titel Zeitverlauf').fill('');
  await page.getByRole('button', { name: 'Einstellungen speichern' }).click();
  await expect(screen.locator('.display-heading h1')).toHaveCount(0);
  await page.getByLabel('Titel Teamübersicht').fill('Live Teams');
  await page.getByLabel('Titel Zeitverlauf').fill('Live Verlauf');
  const width = page.getByRole('slider', { name: 'Linienstärke des Zeitverlaufs' });
  await width.press('Home');
  for (let i = 0; i < 10; i++) await width.press('ArrowRight');
  await page.getByRole('button', { name: 'Einstellungen speichern' }).click();
  await expect(screen.getByRole('heading', { name: 'Live Teams' })).toBeVisible();
  const updated = await page.evaluate(async () => await (await fetch('/api/v1/snapshot')).json());
  expect(updated.dashboard.lineWidth).toBe(6);
  const settings = {
    ...updated.dashboard,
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
  await page.getByLabel('Anwendungsname', { exact: true }).fill('Neon Test');
  await page.getByRole('button', { name: 'Branding speichern' }).click();
  await expect(screen.getByText('Neon Test', { exact: true })).toBeVisible();
  // Independent brand visibility switches.
  await page.getByLabel('Anwendungsname anzeigen').uncheck();
  await page.getByRole('button', { name: 'Branding speichern' }).click();
  await expect(screen.locator('.brand-title')).toHaveCount(0);
  await expect(screen.locator('.brand-symbol')).toBeVisible();
  await page.getByLabel('Logo anzeigen').uncheck();
  // Transparent raster frame with colored pixels on the edges, no center fill.
  const pixels = Buffer.alloc(192 * 108 * 4);
  for (let y = 0; y < 108; y++)
    for (let x = 0; x < 192; x++) {
      const i = (y * 192 + x) * 4;
      pixels[i] = 208;
      pixels[i + 1] = 105;
      pixels[i + 2] = 245;
      pixels[i + 3] = x < 5 || x >= 187 || y < 5 || y >= 103 ? 255 : 0;
    }
  const png = await sharp(pixels, { raw: { width: 192, height: 108, channels: 4 } })
    .png()
    .toBuffer();
  const backgroundField = page.locator('.field').filter({ hasText: 'Hintergrundbild' });
  await backgroundField
    .locator('input[type=file]')
    .setInputFiles({ name: 'test-frame.png', mimeType: 'image/png', buffer: png });
  await expect(backgroundField.locator('.upload-preview')).toBeVisible();
  await page.getByLabel('Bildebene').selectOption('frame');
  await page.getByLabel('Bildausrichtung').selectOption('fill');
  await page.getByRole('slider', { name: 'Bildtransparenz' }).press('Home');
  const inset = page.getByRole('slider', { name: 'Innenabstand des Rahmens' });
  await inset.press('Home');
  for (let i = 0; i < 8; i++) await inset.press('ArrowRight');
  await page.getByRole('button', { name: 'Branding speichern' }).click();
  await expect(screen.locator('.brand-symbol')).toHaveCount(0);
  await expect(screen.locator('.artwork-frame')).toBeVisible();
  await expect(screen.locator('.artwork-frame')).toHaveCSS('opacity', '1');
  await expect(screen.locator('.artwork-frame')).toHaveCSS('object-fit', 'fill');
  const frameInsets = await screen
    .locator('.display-safe-area')
    .evaluate((el) => ({ top: getComputedStyle(el).top, left: getComputedStyle(el).left }));
  expect(parseFloat(frameInsets.top)).toBeGreaterThan(50);
  expect(parseFloat(frameInsets.left)).toBeGreaterThan(100);
  await page.screenshot({ path: 'test-results/v101-branding-preview.png', fullPage: true });
  await screen.goto('/dashboard');
  await expect(screen.getByRole('heading', { name: 'Live Verlauf' })).toBeVisible({ timeout: 10000 });
  // Top 2 in overview, all 4 in statistics including the team created in the bar.
  await expect(screen.locator('.recharts-line-curve')).toHaveCount(4);
  await expect(screen.locator('.recharts-line-curve').first()).toHaveAttribute('stroke-width', '6');
  await expect(screen.locator('.peak-bubbles [data-peak-team]')).toHaveCount(2);
  await expect(screen.locator('.peak-bubbles [data-peak-team]').first().locator('text')).toHaveText(
    /^\d{2}:\d{2}:\d{2}$/,
  );
  await screen.screenshot({ path: 'test-results/v101-statistics-frame.png' });
  await screen.goto('/statistics');
  await expect(screen.getByRole('heading', { name: 'Live Verlauf' })).toBeVisible();
  await expect(screen.locator('.recharts-line-curve')).toHaveCount(4);
  await screen.getByRole('checkbox', { name: /Team aus Bar/ }).uncheck();
  await expect(screen.locator('.recharts-line-curve')).toHaveCount(3);
  expect(errors).toEqual([]);
  await tv.close();
  await bar.close();
});
