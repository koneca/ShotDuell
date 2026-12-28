# Architektur

## Übersicht

```mermaid
flowchart TD
    TV[Dashboard/TV] -->|HTTP + Socket.IO| S[Express / Node.js]
    B[Bar/Tablet] -->|REST + Socket.IO| S
    A[Admin/PC] -->|REST + Socket.IO| S
    S --> F[React SPA / statische Dateien]
    S --> R[Router · Rollen · Zod]
    R --> X[Store / Backup / Auth]
    X --> D[(SQLite WAL)]
    X --> U[Lokale Medien]
    D --> V[Docker Volume /data]
    U --> V
```

Ein Container, eine origin (kein CORS nötig), eine DB. Frontend und Backend nutzen gemeinsame TypeScript-Typen und Zod-Schemas über npm Workspaces. Node 24 kann die Backend-TypeScript-Dateien direkt ausführen (erasable syntax only); TypeScript überprüft beide Workspaces separat. Vite bündelt React für Produktion.

## Datenmodell

| Tabelle | Felder / Bedeutung |
|---|---|
| config | Key, JSON-Wert; globale Konfiguration, Hashes, Setup-Code, Revision |
| events | ID, Name, Status, created_at, started_at, ended_at, JSON-Overrides |
| teams | ID, event_id, Name, Kurzname, Farbe, Emoji, logo_id, sort_order, active |
| shots | ID, team_id, timestamp, delta, eindeutige request_id, session_id, reverse_of, note |
| sessions | Gehashter Session-Token, Rolle, CSRF, expires |
| media | ID, gespeicherter Dateiname, created_at |
| audit | ID, timestamp, Rolle, Aktion, Ziel |

```mermaid
erDiagram
  EVENTS ||--o{ TEAMS : belongs
  TEAMS ||--o{ SHOTS : records
  MEDIA o|--o{ TEAMS : logo
  SHOTS o|--o| SHOTS : reverse
```

SQLite im WAL-Modus mit Foreign Keys und 5-Sekunden Busy Timeout. Die initiale SQL-Migration liegt unter apps/backend/src/database/migrations/001_initial.sql, Version über PRAGMA user_version. Drizzle wird für typisierte Konfiguration genutzt; vorbereitete better-sqlite3-Statements für transaktionale, aggregierte Abfragen. Der aktuelle Wert ist SUM(shots.delta). Eine Korrektur ist eine positive oder negative Gegenbuchung. Ein eindeutiger Partial Index erzwingt max. ein aktives Event. Die Sitzung-ID in der Buchung ist gehasht; sie erscheint nicht in öffentliche APIs/Exports.

## Erfassungsablauf

```mermaid
sequenceDiagram
    participant Bar
    participant API
    participant DB
    participant TV
    Bar->>API: POST /teams/:id/shots + requestId
    API->>API: Rolle, CSRF, Zod
    API->>DB: Transaktion und Idempotenz
    DB-->>API: Commit
    API-->>Bar: ID (201 oder 200 bei Wiederholung)
    API-->>TV: state:invalidated
    TV->>API: GET /snapshot
    API-->>TV: Aktueller Stand
```

Der Bar-Client erzeugt pro Aktion genau eine UUID (crypto.getRandomValues funktioniert auch über lokales HTTP). Sind Antwort oder Netzwerk unklar, bietet er dieselbe UUID erneut an, statt eine weitere Buchung zu erzeugen. Das Backend akzeptiert dieselbe UUID nur für dieselbe Sitzung und denselben Vorgang. Es prüft, dass der neue Wert niemals negativ ist. Eigene Bar-Buchungen können innerhalb von zwei Minuten einmal rückgängig gemacht werden.

Alle Änderungen werden nach Commit als Socket.IO-Invalidierung angekündigt. Clients rufen einen konsistenten Snapshot ab, statt Events lokal zu addieren; GETs werden clientseitig entprellt. Bei Wiederverbindung erfolgt ein neuer GET. Kein Serverprozess benötigt Internetzugriff.

## Sicherheit

Admin und Bar haben separate Argon2id-Hashes. Zufällige serverseitige Sitzungen (HttpOnly, SameSite=Strict, optional Secure), Admin 12 Stunden, Bar 24 Stunden. CSRF-Token bei authentifizierten Änderungen, Origin-Prüfung bei mutierenden Requests, Login-Rate-Limit, Rollenprüfung im Backend. Bilder in sichere Rasterdateien umgewandelt. SQL-Parameter gebunden. Der Container läuft non-root ohne zusätzliche Capabilities.

Lokales HTTP ist **kein** Transportschutz. Das System ist für ein vertrauenswürdiges LAN konzipiert; für Remotezugriff HTTPS und Reverse-Proxy nutzen. Es enthält keine eingebaute Benutzerverwaltung mit individuellen Admin-Konten oder mehreren unabhängigen Bar-PINs.

## Bewusste Vereinfachungen

- Ein aktives Event, keine zentrale Cloud-Mehrmandantenfähigkeit.
- Der vollständige Snapshot enthält auch die Erfassungshistorie eines Events. Für typische Party-/Eventgrößen geeignet; bei sehr großen/langen Events sollte die Statistik auf serverseitige Aggregation und Pagination erweitert werden.
- Ereigniszeitreihe wird auf ungefähr 240 Zeitintervalle verdichtet. Je Team bleibt der exakte erste positive Höchstwert mit seinem echten Zeitstempel zusätzlich erhalten; die monotone Darstellung und die Peak-Bubbles sind reine Visualisierung. Der Verlauf berücksichtigt alle Teams unabhängig von Top-X; manuelle Statistikfilter bleiben möglich. Die exakten Rohbuchungen sind im Verlauf und Export erhalten.
- Version 1.0.1 erweitert nur das JSON-Einstellungsschema mit abwärtskompatiblen Standardwerten und verwendet weiterhin die initiale Datenbankmigration. Die Bar-Team-Erstellung ist ein separater Endpunkt mit Feld-Allowlist, Event-Prüfung und idempotenter UUID.
- Version 1.0.2 wählt in Branding und Dashboard beim Öffnen das aktive Event als Bearbeitungsziel. Das Löschen eines Event-Overrides setzt die individuelle JSON-Konfiguration des jeweiligen Bereichs auf NULL; die effektiven globalen Werte werden zurückgegeben. Werkseinstellungen ersetzen nur die entsprechende globale Konfiguration mit den ursprünglichen Standardwerten. Beide Aktionen verwenden die reguläre Admin-Autorisierung und Live-Invalidierung, ohne eine Datenbankmigration.
- Audit-Liste enthält administrative Aktionen; Login-/Sicherheitsereignisse sind nicht als eigener vollständiger Security-Audit-Stream implementiert.
- Settings direkt pro Event als JSON (statt eigener Tabellen), credentials in config; API und Trennung der Verantwortlichkeiten bleiben erhalten.
- Backup wird lokal als begrenztes ZIP erstellt und eingelesen (maximal 150 MiB). Kein Streaming großer Archive.
