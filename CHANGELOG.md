# Änderungsprotokoll

## 1.0.1

- Dashboard-Uhr mit Sekunden.
- Teams an der Bar ohne Admin-Anmeldung hinzufügen (Bar-PIN erforderlich).
- Anwendungsname und Logo unabhängig voneinander ausblendbar.
- Individuelle, optional ausgeblendete Titel für Teamübersicht und Zeitverlauf.
- Glattere Zeitverlaufslinien mit einstellbarer Dicke; alle Teams unabhängig vom Top-X-Limit.
- Farblich passende Zeit-Bubbles am ersten positiven Höchstwert jedes Teams, auf Basis gespeicherter Buchungen inklusive Korrekturen.
- Einstellbare Transparenz und Anpassung des Hintergrundbildes. Optionaler transparenter Vordergrund-Rahmen mit Innenabstand und Vorschau.
- Neue Einstellungen global und pro Event, kompatible Standardwerte für Daten aus v1.0.0.
- Ergänzte automatische Tests und Dokumentation; keine Datenbankmigration notwendig.

## 1.0.0

- Erste Version mit Team-, Event- und Archivverwaltung, Bar-PIN, Admin-Passwort, Live-Dashboard und Zeitverlauf.
- Skalierende Shotglas-Diagramme, Top-X, konfigurierbare Rotation und Branding.
- Docker Compose, lokale SQLite-Datenbank sowie Backup und Wiederherstellung.
