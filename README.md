# ShotDuell

**Live-Dashboard, Team-Erfassung und Eventverwaltung im lokalen Netzwerk.**

`v1.0.1` · React & TypeScript · Node.js · SQLite · Docker Compose · MIT

ShotDuell ist eine deutschsprachige, self-hosted Webanwendung zur neutralen Erfassung von Shots und alkoholfreien Getränken pro Team bei Veranstaltungen. Im Neon-Design visualisieren dynamisch skalierende Shotgläser den aktuellen Stand. Die Bar erfasst neue Buchungen, das Dashboard aktualisiert sich automatisch und das Admin-Panel verwaltet Teams, Events, Statistiken und Branding.

Alle Daten und Medien bleiben auf deinem eigenen Server. Für den laufenden Betrieb sind keine Cloud-Dienste, externen Schriftarten oder CDNs erforderlich.

> Teilnahme ist freiwillig. Auch alkoholfreie Getränke können erfasst werden. ShotDuell enthält keine Trinkziele oder Belohnungen für hohen Alkoholkonsum.

![ShotDuell – Live-Dashboard mit fünf vertikalen Shotgläsern beim Beispielevent Neon Night](docs/screenshots/01-dashboard.png)

## Funktionen

| Bereich | Funktionen |
| --- | --- |
| **Live-Dashboard** | Animierte Shotgläser, automatische Skalierung, Top-X, vier umschaltbare Layouts, Uhrzeit mit Sekunden, Vollbild |
| **Statistik** | Zeitverlauf aller Teams unabhängig von Top-X, geglättete Kurven, einstellbare Linienstärke, Uhrzeit am ersten positiven Höchstwert, Event- und Zeitfilter |
| **Bar** | Touchoptimierte Team-Kacheln, Erfassung per Klick, eigene letzte Buchung rückgängig machen, neue Teams per Bar-PIN anlegen |
| **Administration** | Teams bearbeiten und archivieren, Events anlegen, starten, beenden, kopieren und archivieren; Korrekturen und Historie |
| **Custom Branding** | Name und Logo unabhängig ein-/ausblenden, individuelle Ansichtstitel, Farben, Hintergrundbild, Transparenz, optionaler Vordergrund-Rahmen und Vorschau |
| **Betrieb** | Passwortgeschütztes Admin-Panel, separate Bar-PIN, SQLite, CSV/JSON-Export, ZIP-Backup und Wiederherstellung |

## Screenshots – Neon Night

Die folgenden Aufnahmen zeigen die tatsächlich laufende Version 1.0.1 in einer isolierten Demo-Installation. Das fiktive Event „Neon Night · Demo“ enthält sechs Teams und synthetische, alkoholfreie Testbuchungen. Die Zahlen sind reine Beispieldaten, keine realen Trinkmengen.

### 1. Live-Dashboard · `/dashboard`

Das oben gezeigte Dashboard wechselt automatisch zwischen der Teamübersicht und dem Zeitverlauf. Im Beispielevent sind fünf von sechs Teams sichtbar (Top-5). Die Shotgläser verwenden eine gemeinsame, automatisch angepasste Skala.

### 2. Zeitverlauf · `/dashboard` / `/statistics`

Alle sechs Teams werden berücksichtigt – auch wenn in der Teamübersicht nur fünf angezeigt werden. Die kleinen farbigen Bubbles zeigen die Uhrzeit des jeweiligen zuerst erreichten positiven Höchstwertes. Die eigenständige Statistikseite bietet zusätzlich Filter und Zugriff auf vergangene Events.

![Zeitverlauf mit sechs Teamkurven und farblich passenden Uhrzeit-Bubbles](docs/screenshots/02-zeitverlauf.png)

### 3. Bar-Ansicht · `/bar`

Nach Anmeldung mit der Bar-PIN stehen alle Teams als große, farbige Touch-Kacheln zur Verfügung. Ein Antippen speichert eine Buchung. Neue Teams können direkt in der Bar-Ansicht angelegt werden; vollständige Teamverwaltung und Logo-Uploads erfolgen im Admin-Panel.

![Touchoptimierte Bar-Ansicht mit den sechs Beispielteams](docs/screenshots/03-bar.png)

### 4. Teamverwaltung · `/admin/teams`

Teams lassen sich mit individuellem Namen, Kurzname, Farbe, Emoji und Logo gestalten. Die Administration bietet auch die Verwaltung der Reihenfolge, Archivierung und protokollierte Korrekturen.

![Admin-Panel mit Teamverwaltung des Beispielevents](docs/screenshots/04-admin-teams.png)

### 5. Dashboard-Konfiguration · `/admin/dashboard`

Layout, sichtbare Teamzahl, Sortierung, Rotationsansichten, Anzeigedauer, individuelle Ansichtstitel und Linienstärke sind ohne Quellcodeänderung einstellbar. Einstellungen können als globaler Standard oder pro Event gespeichert werden.

![Admin-Panel mit Einstellungen für Top-X, Ansichtstitel und Linienstärke](docs/screenshots/05-admin-dashboard.png)

## Schnellstart mit Docker Compose

**Voraussetzungen:** Docker Engine oder Docker Desktop mit dem Compose-Plugin (`docker compose`), unter Windows beispielsweise mit WSL2-Integration.

Im Projektverzeichnis:

```bash
docker compose up -d --build
docker compose logs shotduell
```

1. [http://localhost:8080/admin](http://localhost:8080/admin) öffnen.
2. Den **Setup-Code** aus den Container-Logs eingeben.
3. Ein Admin-Passwort (mindestens 12 Zeichen) und eine Bar-PIN (6–12 Ziffern) festlegen.
4. Unter **Events** eine Veranstaltung erstellen und unter **Teams** die Teamdaten hinzufügen. Danach das Event starten.
5. [Bar](http://localhost:8080/bar) am Eingabegerät und [Dashboard](http://localhost:8080/dashboard) am Bildschirm öffnen.

Für weitere Geräte im lokalen Netzwerk die LAN-IP des Servers verwenden, z. B. `http://192.168.1.50:8080/dashboard` (Beispieladresse). Auf dem Großbildschirm bei Bedarf den Vollbildmodus des Browsers aktivieren.

### Port und persistente Daten

Optional `.env.example` nach `.env` kopieren. Für Port 80 `HOST_PORT=80` setzen.

Datenbank und Bilder befinden sich persistent im Compose-Volume `shotduell_data`. Bei einem normalen Neustart oder Update bleiben sie erhalten.

**Achtung:** `docker compose down -v` löscht das Datenvolume. Vor jedem Update ein Backup erstellen.

## Seiten und Zugriff

| Pfad | Funktion | Zugriff |
| --- | --- | --- |
| `/` | Startseite und Navigation | Öffentlich |
| `/dashboard` | Automatisch wechselnde Großbildschirm-Ansicht | Öffentlich |
| `/leaderboard` | Feste Teamansicht ohne Rotation | Öffentlich |
| `/statistics` | Live- und Archivstatistik, Zeit- und Teamfilter | Öffentlich |
| `/bar` | Team hinzufügen, Erfassung und Rückgängig-Funktion | Bar-PIN oder Admin |
| `/admin` | Verwaltungsübersicht | Admin |
| `/admin/teams` | Teamverwaltung, Uploads, Archivierung und Korrekturen | Admin |
| `/admin/events` | Event-Lebenszyklus und Vorlagen | Admin |
| `/admin/dashboard` | Layout, Top-X, Rotation, Ansichtstitel, Linien | Admin |
| `/admin/branding` | Name, Logo, Favicon, Farben, Hintergrund/Rahmen | Admin |
| `/admin/history` | Buchungshistorie, CSV/JSON-Export | Admin |
| `/admin/security` | Admin-Passwort und Bar-PIN ändern | Admin |
| `/admin/backup` | Backup und Wiederherstellung | Admin |

## Dashboard und Branding im Detail

**Top-X:** Standardmäßig werden sechs aktive Teams visualisiert. Bei mehr Teams wählt die Anzeige die X höchsten gespeicherten Werte, mit stabiler ID-Reihenfolge bei Gleichstand. Die sichtbaren Teams werden nach der gewählten Sortierung angeordnet (manuell, Name oder Wert). X ist zwischen 1 und 100 bzw. „Alle Teams“ einstellbar. Statistik, Bar und Administration behalten unabhängig davon alle zugehörigen Datensätze.

**Autoskalierung:** Alle SVG-Shotgläser verwenden dieselbe Skala mit ca. 15 % Freiraum oberhalb des höchsten Wertes. Die Skala passt sich unmittelbar nach oben an und sinkt zeitverzögert; die Darstellung reagiert zudem auf die verfügbare Bildschirmfläche. Für Lesbarkeit auf Entfernung empfiehlt sich ein kleiner Top-X-Wert. Weitere Layouts: vertikale Balken, horizontale Balken und Kacheln.

**Hintergrund/Rahmen:** Das Admin-Panel ermöglicht 0–100 % Bildtransparenz (0 % = vollständig sichtbar), Bildanpassung und freie Farbwahl. Ein PNG oder WebP mit transparentem Zentrum kann als Vordergrund-Rahmen mit einstellbarem Innenabstand dienen.

## Technologiestack

| Ebene | Technologie |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, Motion, Recharts |
| Backend | Node.js 24 LTS, Express, TypeScript, Zod |
| Datenspeicherung | SQLite, better-sqlite3, Drizzle ORM |
| Live-Updates | Socket.IO |
| Authentifizierung | Argon2id, serverseitige Sitzungen, CSRF-Schutz |
| Deployment | Docker Compose, persistentes Datenvolume |
| Qualitätssicherung | Vitest, Playwright, Prettier, GitHub Actions |

## Entwicklung ohne Docker

Node.js 24 LTS und npm erforderlich; native Abhängigkeiten benötigen ggf. Compiler, Python 3 und Make.

```bash
npm ci
npm run dev
# Frontend: http://localhost:5173
# API:      http://localhost:8080
```

Alternativ produktionsnah lokal starten:

```bash
npm ci
npm run build
npm start
# http://localhost:8080
```

Der lokale Datenordner ist standardmäßig `data/`. Weitere Einstellungen stehen in [Konfiguration und Bedienung](docs/CONFIGURATION.md). Node liest die Compose-Datei `.env` nicht automatisch.

### Tests

```bash
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Die E2E-Tests starten einen separaten Server mit isoliertem, temporärem Datenordner. Für einen vorhandenen Chromium-Browser kann `CHROMIUM_PATH=/pfad/zu/chromium` angegeben werden.

## Projektstruktur

```text
shotduell/
├── apps/
│   ├── frontend/               # React, Vite, Tailwind, Motion, Recharts
│   │   ├── public/
│   │   └── src/
│   │       ├── components/     # SVG-Gläser, Charts, gemeinsame UI
│   │       ├── pages/          # Home, Dashboard, Statistik, Bar, Admin
│   │       ├── services/       # API, Zustand, Socket.IO
│   │       └── styles/
│   └── backend/                # Express, Socket.IO und TypeScript
│       └── src/
│           ├── database/       # SQLite, Drizzle, SQL-Migrationen
│           ├── middleware/     # Authentifizierung, Sitzungen, CSRF
│           ├── services/       # Events, Teams, Buchungen, Backups
│           ├── app.ts         # REST-Routen und Middleware
│           └── server.ts      # HTTP-Server, Socket.IO, Shutdown
├── packages/shared/            # Typen, Zod-Schemas, Top-X, Statistik
├── tests/                      # Unit-, Integrations- und E2E-Tests
├── docs/
│   └── screenshots/           # Produkt-Screenshots mit Demodaten
├── .github/workflows/          # GitHub Actions CI
├── Dockerfile
├── docker-compose.yml
├── package-lock.json
└── .env.example
```

## Aktualisierung und Dokumentation

Für ein Update von Version 1.0.0 auf Version 1.0.1 den vorhandenen Datenbestand sichern und die [Update-Anleitung](docs/UPDATE-v1.0.1.md) befolgen. Die Version 1.0.1 benötigt keine Änderung an den SQLite-Tabellen; gespeicherte Einstellungen werden um Standardwerte ergänzt.

Nach einem Code-Update wird die bestehende Installation im gleichen Compose-Projekt neu gebaut:

```bash
docker compose up -d --build
```

| Dokument | Inhalt |
| --- | --- |
| [Installation und Netzwerk](docs/INSTALLATION.md) | Docker, LAN, HTTPS und Betrieb |
| [Konfiguration und Bedienung](docs/CONFIGURATION.md) | Teams, Events, Dashboard, Branding |
| [Architektur und Datenmodell](docs/ARCHITECTURE.md) | Komponenten und Persistenz |
| [REST-API und Ereignisse](docs/API.md) | API-Verträge und Socket.IO |
| [Backup und Wiederherstellung](docs/BACKUP.md) | Datensicherung und Restore |
| [Test- und Abnahmebericht](docs/TESTING.md) | Durchgeführte Tests und Einschränkungen |
| [Git und Mitarbeit](CONTRIBUTING.md) | Entwicklung und Beiträge |
| [Changelog](CHANGELOG.md) | Versionshistorie |

## Lizenz

ShotDuell ist als eigenständige, neu implementierte Webanwendung unter der [MIT-Lizenz](LICENSE) veröffentlicht. Das Projekt verwendet keine Dateien, Grafiken oder Implementierungsdetails des als Inspiration genannten GitHub-Projekts.
