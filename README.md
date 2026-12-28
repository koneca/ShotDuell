# ShotDuell — v1.0.1

Eine eigenständige, deutschsprachige, self-hosted Webanwendung zur neutralen Erfassung von Shots bzw. alkoholfreien Getränken pro Team bei Veranstaltungen. Originales Neon-Design, vertikale Shotglas-Diagramme, Live-Statistiken und eine touchoptimierte Bar-Oberfläche. Das Projekt verwendet keine Dateien, Grafiken oder Implementierungsdetails des als Inspiration genannten GitHub-Projekts.

> Freiwillige Teilnahme, auch mit alkoholfreien Getränken. Keine Trinkziele, Siegeranimationen oder Belohnungen für hohen Alkoholkonsum.
>
> Alle Daten und Medien verbleiben auf deinem Server. Zur Laufzeit werden keine externen Dienste, Schriftarten oder CDNs benötigt.

## Schnellstart mit Docker Compose

Voraussetzung: Docker Engine oder Docker Desktop mit Compose v2.

```bash
docker compose up -d --build
docker compose logs shotduell
```

1. [http://localhost:8080/admin](http://localhost:8080/admin) öffnen.
2. Im Log steht beim ersten Start der **Setup-Code**. Diesen im Einrichtungsformular eingeben.
3. Ein Admin-Passwort (mindestens 12 Zeichen) und eine Bar-PIN (6–12 Ziffern) vergeben.
4. Unter **Events** ein Event erstellen, unter **Teams** die Teams anlegen, danach Event starten.
5. [Bar](http://localhost:8080/bar) am Eingabegerät und [Dashboard](http://localhost:8080/dashboard) am Bildschirm öffnen.

Für andere Geräte dieselbe Adresse mit der LAN-IP des Servers verwenden, z. B. `http://192.168.1.50:8080/dashboard`. Die IP ist ein Beispiel. Im Browser am Fernseher ggf. Vollbild aktivieren.

Optional `.env.example` nach `.env` kopieren. Für Port 80 `HOST_PORT=80` setzen.

**Wichtig:** Das Docker-Volume `shotduell_data` hält Datenbank und Bilder persistent. `docker compose down` behält es; `docker compose down -v` löscht es. Nicht ohne Sicherung ausführen.

## Seiten

| Pfad | Funktion | Zugriff |
|---|---|---|
| `/` | Navigation | Öffentlich |
| `/dashboard` | Automatischer Wechsel zwischen Teamübersicht und Statistik, optional Zusammenfassung | Öffentlich |
| `/leaderboard` | Feste Teamansicht | Öffentlich |
| `/statistics` | Aktuelle sowie vergangene Eventstatistiken, Zeit- und Teamfilter | Öffentlich |
| `/bar` | Team hinzufügen, antippen, speichern, eigene letzte Buchung rückgängig machen | Bar-PIN oder Admin |
| `/admin` | Übersicht und Verwaltung | Admin |
| `/admin/teams` | Teams inkl. Upload, Archivierung, Reaktivierung und Korrektur | Admin |
| `/admin/events` | Events vorbereiten, kopieren, starten, beenden und archivieren | Admin |
| `/admin/dashboard` | Layout, Top-X, Sortierung, Rotation, Ansichtstitel und Linienstärke | Admin |
| `/admin/branding` | Name, Logo, Favicon, Hintergrund/Rahmen, Farben, Effekte und Vorschau | Admin |
| `/admin/history` | Historie, Korrekturen, CSV und JSON | Admin |
| `/admin/security` | Passwort und PIN ändern | Admin |
| `/admin/backup` | ZIP-Sicherung, Wiederherstellung und automatische Backups | Admin |

## Top-X und Gläser

Standardmäßig werden **6 aktive Teams** visualisiert. Bei mehr Teams wählt die Anzeige die X höchsten gespeicherten Werte, mit stabiler ID-Reihenfolge bei Gleichstand. Die sichtbaren Teams werden nach der gewählten Sortierung angeordnet (standardmäßig manuell; alternativ Name oder Wert). Im Admin-Panel sind X = 1–100 oder „Alle Teams“ einstellbar. Statistik, Bar und Administration behalten unabhängig davon alle zugehörigen Datensätze.

Alle SVG-Gläser verwenden dieselbe Skala; die Y-Achse erhält mindestens 15 % Freiraum oberhalb des höchsten Wertes. Sie erhöht sich sofort, sinkt mit kurzer Verzögerung und reagiert auf die verfügbare Fläche per ResizeObserver. Bei großen X-Werten werden Beschriftungen verkürzt; für gute Lesbarkeit aus der Entfernung empfiehlt sich eine kleine Top-X-Anzahl. Die vier Layouts sind Shotgläser, vertikale Balken, horizontale Balken und Kacheln.

## Entwicklung ohne Docker

Node.js 24 LTS und npm erforderlich; native Abhängigkeiten benötigen ggf. Compiler, Python 3 und Make.

```bash
npm ci
npm run dev
# http://localhost:5173 (Vite) – API läuft auf Port 8080
```

Alternativ produktionsnah lokal:
```bash
npm ci
npm run build
npm start
# http://localhost:8080
```

Standardmäßig liegt der lokale Datenordner im Projekt unter `data/`. Optional können `DATA_DIR`, `PORT` und weitere Variablen als Umgebungsvariablen gesetzt werden. Node liest nicht automatisch die Compose-Datei `.env`.

## Tests

```bash
npm test                    # Vitest, gemeinsame Logik und echte HTTP-/SQLite-Integration
npm run typecheck          # TypeScript Frontend + Backend
npm run build              # Vite Produktionsbuild und TypeScript-Prüfung
npx playwright install chromium
npm run test:e2e           # Chromium, getrennte Bar- und Dashboard-Sitzungen
```

E2E startet einen separaten Server mit isoliertem, temporärem Datenordner und festen **Test-Zugangsdaten**. Der Testordner wird vor jedem Lauf automatisch erstellt/entfernt. Für einen bereits installierten Chromium-Browser optional `CHROMIUM_PATH=/pfad/zu/chromium` setzen.

## Projektstruktur

```
shotduell/
├── apps/
│   ├── frontend/               # React, Vite, Tailwind, Motion, Recharts
│   │   ├── public/
│   │   └── src/
│   │       ├── components/      # SVG-Gläser, Charts, gemeinsame UI
│   │       ├── pages/           # Home, Dashboard, Statistik, Bar, Admin
│   │       ├── services/        # API, Zustand, Socket.IO
│   │       └── styles/
│   └── backend/                # Express, Socket.IO und TypeScript
│       └── src/
│           ├── database/        # SQLite, Drizzle, SQL-Migrationen
│           ├── middleware/      # Authentifizierung, Sitzungen, CSRF
│           ├── services/        # Events, Teams, Buchungen, Backups
│           ├── app.ts          # REST-Routen und Middleware
│           └── server.ts       # HTTP-Server, Socket.IO, Shutdown
├── packages/shared/            # Typen, Zod-Schemas, Top-X, Statistik
├── tests/                      # Unit-, Integrations- und E2E-Tests
├── docs/                       # Installation, API, Architektur, Betrieb
├── .github/workflows/          # CI für GitHub
├── Dockerfile
├── docker-compose.yml
├── package-lock.json
└── .env.example
```

## Dokumentation

- [Update von Version 1.0.0 auf 1.0.1](docs/UPDATE-v1.0.1.md)
- [Änderungsprotokoll](CHANGELOG.md)
- [Installation und Netzwerk](docs/INSTALLATION.md)
- [Konfiguration und Bedienung](docs/CONFIGURATION.md)
- [Architektur und Datenmodell](docs/ARCHITECTURE.md)
- [REST-API und Ereignisse](docs/API.md)
- [Backup und Wiederherstellung](docs/BACKUP.md)
- [Test- und Abnahmebericht](docs/TESTING.md)
- [Git und Mitarbeit](CONTRIBUTING.md)

## Updates

Für bestehende Installationen: [Update-Anleitung für v1.0.1](docs/UPDATE-v1.0.1.md). Die neue Version benötigt keine Änderung an den SQLite-Tabellen; vorhandene Einstellungen werden um Standardwerte ergänzt.

Nach Änderung des Quellcodes: zuerst Backup erstellen, anschließend `docker compose up -d --build`. Datenbankmigrationen laufen beim Start. Änderungen an Datenbank/API benötigen bei späteren Versionen neue Migrationen bzw. Tests.

**Lizenz:** MIT. Siehe [LICENSE](LICENSE).
