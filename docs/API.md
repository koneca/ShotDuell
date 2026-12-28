# REST API v1

Basis: /api/v1. JSON, außer Multipart-Uploads und Downloads. Fehler: HTTP-Status plus {"error":"Beschreibung"}. Authentifizierung per SameSite/HttpOnly-Cookie. Für mutierende authentifizierte Anfragen den CSRF-Token aus /auth im Header X-CSRF-Token setzen. JSON-Content-Type bei POST/PATCH/DELETE (auch leerer Body). Webanwendung übernimmt die Header automatisch.

| Methode | Pfad | Rolle / Inhalt |
|---|---|---|
| GET | /health | Öffentlich, Serverzustand |
| GET | /auth | Öffentlich, eigene Rolle, csrf, setupRequired |
| POST | /auth/setup | Setup-Code, password, pin |
| POST | /auth/admin | secret = Passwort |
| POST | /auth/bar | secret = PIN |
| POST | /auth/logout | Eigene Sitzung |
| PATCH | /auth/security | Admin, current und optional password, pin |
| GET | /snapshot?eventId=… | Öffentlich (Entwürfe nur Admin), aktuelles Event wenn keine ID |
| GET | /events/active | Öffentlich |
| GET | /events | Öffentlich ohne Entwürfe; Admin alle |
| POST | /events | Admin, name, optional cloneId |
| PATCH | /events/:id | Admin, name |
| POST | /events/:id/start | Admin |
| POST | /events/:id/end | Admin |
| POST | /events/:id/archive | Admin |
| GET | /teams?eventId=… | Öffentlich |
| POST | /teams | Admin, eventId, TeamInput |
| POST | /bar/teams | Bar/Admin, eventId, requestId (UUID), name, shortName, color, emoji |
| PATCH | /teams/:id | Admin, TeamInput |
| DELETE | /teams/:id | Admin, archivieren; ?hard=true nur ohne Historie |
| POST | /teams/:id/reactivate | Admin |
| POST | /teams/:id/shots | Bar/Admin, requestId (UUID) |
| POST | /teams/:id/correction | Admin, requestId, delta (ganzzahlig), note |
| POST | /shots/:id/reverse | Admin/Bar, requestId; Bar nur eigene jüngste +1 |
| GET | /statistics?eventId=… | Öffentlich (Entwürfe nur Admin), Snapshot |
| GET | /history?eventId=… | Admin, Einzelbuchungen |
| GET | /settings/public?eventId=… | Öffentlich, Branding und Dashboard |
| GET | /settings/global | Admin |
| PATCH | /settings?eventId=… | Admin, DashboardSettings (vollständiges Objekt) |
| DELETE | /settings/override?eventId=… | Admin, globalen Standard erben; Antwort enthält effektiven Standard |
| PATCH | /branding?eventId=… | Admin, Branding (vollständig) |
| DELETE | /branding/override?eventId=… | Admin, globalen Standard erben; Antwort enthält effektiven Standard |
| POST | /media | Admin, multipart field file |
| GET | /media/:id | Öffentlich, WebP |
| GET | /export?eventId=…&format=csv/json | Admin, Download |
| GET | /backup | Admin, Auto-Backup-Einstellung/Dateien |
| PATCH | /backup | Admin, enabled |
| POST | /backup/download | Admin, ZIP |
| GET | /backup/files/:name | Admin, automatisches Backup |
| POST | /backup/restore | Admin, multipart file + confirm=RESTORE |
| GET | /audit | Admin, letzte 200 protokollierte Aktionen |

### Snapshot

Gemeinsame Typen und Schemas sind verbindlich in packages/shared/src/index.ts. Snapshot enthält event (oder null), teams (inkl. count/active), shots, branding, dashboard und revision. Öffentliche Einzelbuchungen enthalten keine Sitzungs-ID, Request-ID oder Notiz. Entwürfe sind für nicht angemeldete Geräte nicht sichtbar.

### Rücksetzen der Einstellungen

DELETE /settings/override oder /branding/override mit eventId entfernt ausschließlich den entsprechenden Override eines aktiven/Entwurf-Events. Seit v1.0.2 lautet die Antwort {"ok":true,"value":...}, wobei value die normalisierte globale Konfiguration des jeweiligen Bereichs ist. Beendete oder archivierte Events werden abgelehnt. Die globalen Werkseinstellungen werden über PATCH /settings bzw. PATCH /branding ohne eventId und dem entsprechenden defaultDashboard bzw. defaultBranding aus packages/shared geschrieben. Die bestehende Rollen- und CSRF-Prüfung gilt für beide Operationen. Die übrigen Daten bleiben unangetastet.

### Team in der Bar anlegen

POST /api/v1/bar/teams ist ausschließlich für das aktuell laufende Event verfügbar. Die Anfrage enthält dessen ID, eine zufällige UUID als requestId und die Felder name, shortName, color und emoji. Logo, Reihenfolge und weitere Admin-Felder sind nicht erlaubt. Die neue Team-ID ist die requestId; eine identische Wiederholung liefert 200 statt 201. Bei abweichenden Daten oder inaktivem Event wird die Anfrage abgelehnt. Neue Teams werden am Ende einsortiert.

Neue Branding-Felder (showName, backgroundTransparency, backgroundFit, backgroundLayer, frameInset) und Dashboard-Felder (teamTitle, statisticsTitle, lineWidth) erhalten beim Lesen alter JSON-Konfigurationen die Zod-Standardwerte. Details und Grenzen in packages/shared/src/index.ts.

### Beispiel Buchung

POST /api/v1/teams/<team-uuid>/shots mit Body:

```json
{"requestId":"b96507e3-1bd0-4ba2-a101-fb594b9029a8"}
```

201 bei neuer Buchung bzw. 200 bei identischer Wiederholung, Antwort {"id":"…","duplicate":false}. Bei anderen Parametern mit derselben ID oder ungültigem Event HTTP 409.

### Socket.IO

Ein Server-zu-Client-Kanal state:invalidated mit {type, revision}. type bezeichnet z. B. shots:updated, event:start, teams:updated, branding:updated. Clients behandeln alle Typen als Invalidierung und laden /snapshot erneut. Kein schreibender Socket-Kanal. Bei reconnect erfolgt ein Snapshot-Reload. Unter REVISION ist keine verteilte garantierte Sequenz nach Restore zu verstehen; Restore ersetzt die zugrundeliegende Datenbank.
