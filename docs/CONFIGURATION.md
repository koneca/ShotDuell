# Konfiguration und Bedienung

## Event-Lebenszyklus

1. **Entwurf:** Name und Teams vorbereiten. Optional ein früheres Event einschließlich aktiver Teamdefinitionen und effektivem Design kopieren; keine historischen Buchungen werden übernommen.
2. **Aktiv:** Höchstens ein Event gleichzeitig. Bar und öffentliche aktuelle Ansichten zeigen dieses Event.
3. **Beendet:** Bar-Lese-/Schreibvorgänge für dieses Event gesperrt; Daten und die dann geltenden Branding-/Dashboard-Einstellungen bleiben erhalten.
4. **Archiviert:** Historische Daten bleiben in Statistik und Export zugänglich. Auch ungenutzte Entwürfe können archiviert werden.

Ein beendetes Event wird nicht erneut gestartet. Ein neues Event aus dessen Vorlage erstellen. Teams mit Buchungen können nicht endgültig gelöscht werden; stattdessen archivieren. Die Historie bleibt in Statistik und Export erhalten.

## Teams

Name (max. 70 Zeichen), Kurzname (24), HEX-Farbe, Unicode-Emoji, optionales Logo und numerische Reihenfolge. Die Sortierreihenfolge kann über die Zahl verändert werden. Bei fehlendem Logo wird Emoji/Initiale verwendet. Archivierte Teams sind nicht mehr in der Bar und im Top-X-Dashboard, aber in historischen Daten verfügbar.

Zum Korrigieren als Admin die Differenz eingeben (z. B. von 12 auf 10: -2) und einen Grund angeben. Korrekturen werden nicht als Löschen alter Daten implementiert. Zähler können nicht negativ werden. Für einen Reset auf null die Differenz -aktueller Wert buchen.

## Dashboard

Über Admin → Dashboard wahlweise den globalen Standard oder ein bestimmtes aktives/Entwurf-Event bearbeiten. Events ohne Override erben die globale Konfiguration. „Globalen Standard übernehmen“ löscht den Override.

- Standard: Shotgläser, Top-X = 6, manuelle Sortierung.
- Begrenzung: X = 1 bis 100 oder Alle Teams. Bei Top-X wird die Auswahl nach Wert absteigend bestimmt, Gleichstand per ID. Die Anzeige selbst kann manuell, nach Namen oder nach Wert sortiert sein.
- Skalierung: gemeinsame Y-Achse, Mindestskala 10, Mindestfreiraum ca. 15 %, sinnvolle Zahlenintervalle.
- Standardrotation: 30 s Teamübersicht, 20 s Statistik; 10 s Eventübersicht optional. Jede Ansicht ist ein-/ausschaltbar; mindestens eine aktiv. Reihenfolge frei wählbar.
- Feste Teamansicht /leaderboard ohne Rotation.
- Animationen, Fortschrittsbalken, Mauszeiger und Zeitzone konfigurierbar.

Dashboard und Bar reagieren auf Socket.IO-Invalidierungen. Bei Netzwerkabbruch werden die letzten Daten sichtbar gehalten und gekennzeichnet; die Bar blockiert neue Buchungen.

## Branding

Standardmäßig dunkler Hintergrund, Magenta/Cyan/Violett und Systemschrift. Global sowie pro Event:
- Name, Untertitel, Eventname (unter Events), Footer, Logo, Hintergrundbild, Favicon.
- Primär-, Sekundär-, Akzent-, Hintergrund- und Textfarbe.
- Drei lokal vorhandene Schriftfamilien, Neon-Intensität, Glasfüllung, Reflexionen, Uhrzeit und Logo.

Bilder: PNG, JPEG, WebP, GIF, AVIF bis 5 MiB. Serverseitig in WebP bis 1920 × 1920 umgewandelt; animierte Dateien werden als Standbild verarbeitet. SVG nicht als Upload zulässig. Keine externen Bild-URLs; Uploads befinden sich in /data/uploads. Nicht verwendete Bilder werden absichtlich nicht automatisch gelöscht, damit Referenzen historischer Events nicht verloren gehen.

## Umgebungsvariablen

| Variable | Standard | Zweck |
|---|---|---|
| HOST_PORT | 8080 | Compose Host-Port |
| PORT | 8080 | Express-Port (Container fest 8080) |
| DATA_DIR | ../../data | Lokaler Pfad relativ zum Backend; im Container /data |
| DATABASE_PATH | DATA_DIR/database/shotduell.db | Optional DB-Überschreibung |
| TZ | Europe/Berlin | Prozess-/Container-Zeitzone |
| COOKIE_SECURE | false | Secure-Cookie nur bei HTTPS |
| PUBLIC_ORIGIN | leer | Expliziter öffentlicher Ursprung für CSRF |
| TRUST_PROXY | false | Genau ein Reverse-Proxy-Hop |
| ADMIN_INITIAL_PASSWORD | leer | Optionaler Erststart |
| BAR_INITIAL_PIN | leer | Optionaler Erststart |

Dashboard-Zeitzone wird unabhängig über Admin eingestellt. Zeitstempel in der DB sind Unix-Millisekunden (UTC). Zeitfilter im öffentlichen Statistikformular verwenden die lokale Zeitzone des Browsers; Diagramme verwenden die konfigurierte Dashboard-Zeitzone.
