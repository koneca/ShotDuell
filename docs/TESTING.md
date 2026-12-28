# Test- und Abnahmebericht — Version 1.0.2

Stand: 29.12.2026. Getestet mit Node.js 24.24.0, npm 11.21.3 und einem tatsächlich gestarteten Chromium-Headless-Browser unter Linux. Die Browsertests verwendeten einen temporär verfügbaren Chromium-Binary, da der normale Playwright-Browserdownload in der Erstellungsumgebung blockiert war. Er ist nicht Teil dieses Repositories.

## Erfolgreich ausgeführt

| Prüfung | Ergebnis |
|---|---|
| npm ci --dry-run | Lockfile konsistent |
| npm run format:check | Erfolgreich |
| npm run typecheck | Frontend und Backend erfolgreich |
| npm run build | Vite-Produktionsbundle erfolgreich |
| npm test | 16 von 16 Unit- und HTTP-/SQLite-Integrationstests bestanden |
| npm run test:e2e | 2 umfassende Browser-Szenarien bestanden |
| Direktstart Node/Express | HTTP-Server, SPA und API erreichbar |
| Visuelle Prüfung | Dashboard 1280 × 720 mit Rahmen, Peak-Bubbles, mobile Bar 390 × 844 und Admin-Desktop im Browser geprüft; sechs README-Screenshots mit Demodaten erzeugt |

### Unit- und Integrationstests

- Top-X, archivierte Teams, Gleichstand und unveränderte Eingabedaten.
- Automatische gemeinsame Skala mit Sicherheitsabstand.
- Validierung von Rotation und Begrenzung.
- Zeitreihe einschließlich Korrekturbuchung und Startwert nach Zeitfilter.
- Erstinstallation und Anmeldung; Zugriffsschutz und CSRF.
- Event- und Teamverwaltung; höchstens ein aktives Event.
- Parallele HTTP-Buchungen und eindeutige Anfrage-IDs; Socket.IO-Invalidierung.
- Einmalige Rückgängig-Funktion; Verweigerung negativer Gesamtwerte.
- Origin-Prüfung, Bild-Upload, lokale WebP-Auslieferung.
- Branding/Dashboard-Einstellungen, Archivierung, Erhalt der Historie.
- ZIP-Backup und Restore, inklusive Medien und Invalidierung alter Sessions.
- Rückwärtskompatibilität von globalen und Event-Einstellungen aus 1.0.0.
- Team-Erstellung an der Bar mit Rollenprüfung, aktivem Event und Wiederholschutz.
- Korrekturbuchungen und exakte Höchstwertzeitpunkte in verdichteten Zeitreihen; transparente Medien.

- Rücksetzaktionen: Event-Override entfernen, globale Standardwerte wiederherstellen, Archivdaten, Bilddateien, Zugangsdaten und Buchungen erhalten; Rollenprüfung und Schutz abgeschlossener Events.

### End-to-End

Der Test erstellt ein Event und drei Teams über das Admin-Panel, setzt Top-X auf zwei, verwendet unabhängig angemeldete Browser-Sitzungen für TV und Bar, prüft sichtbare Teamzahl, Buchung, Live-Update und Rückgängig-Funktion. Eine große synthetische Korrektur testet die SVG-Autoskalierung und dass das Glas innerhalb der Diagrammfläche bleibt. Er überprüft außerdem Live-Branding und den automatischen Wechsel zur Statistik. Version 1.0.1 prüft die Team-Erstellung in der Bar, Uhrzeit mit Sekunden, frei konfigurierbare Titel, ausgeblendeten Namen und Logo, hochgeladenen transparenten Bildrahmen samt Innenabstand, Linienstärke, alle vier Kurven trotz Top-2-Begrenzung, Peak-Bubbles und den manuellen Statistikfilter.

Der zweite Browser-Test prüft die Vorauswahl des aktiven Events beim Öffnen und Neuladen beider Einstellungsseiten, die bewusste Auswahl des globalen Standards, die direkte Übernahme ins Live-Dashboard und beide Reset-Aktionen einschließlich Abbruch. Bestehende Buchungen bleiben erhalten.

## Nicht in dieser Umgebung ausführbar

- Ein echter Docker-Engine-Build / Compose-Betrieb (Docker CLI/Engine nicht vorhanden).
- Tatsächliche Veröffentlichung in GitHub Container Registry (Workflow vorbereitet, aber nicht ausgeführt).
- Native ARM64/Raspberry-Pi-Tests, physische Fernseher und Tablets.
- Langlauf-/Lasttests mit sehr großen Datenbanken, Penetrationstest oder Produktions-Sicherheitsaudit.

Der Docker-Build und ein Healthcheck sind als separater GitHub-Actions-Job enthalten. Vor einer Veranstaltung wird ein Probelauf mit der konkreten Hardware und dem WLAN empfohlen.

## Eigener Abnahmelauf

```bash
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
docker compose up -d --build
docker compose ps
```

Danach zwei Browser (ggf. Inkognito) öffnen, Event anlegen, Top-X einstellen, Bar-PIN nutzen, mehrere Testbuchungen erfassen, Rotation und Branding prüfen, Backup herunterladen und die Wiederherstellung mit einer separaten Testinstallation ausprobieren.

Hardware-/Betriebsabnahme bitte durchführen, bevor das System bei einer echten Veranstaltung verwendet wird.
