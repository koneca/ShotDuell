# Konfiguration und Bedienung

## Event-Lebenszyklus

1. **Entwurf:** Name und Teams vorbereiten. Optional ein früheres Event einschließlich aktiver Teamdefinitionen und effektivem Design kopieren; keine historischen Buchungen werden übernommen.
2. **Aktiv:** Höchstens ein Event gleichzeitig. Bar und öffentliche aktuelle Ansichten zeigen dieses Event.
3. **Beendet:** Bar-Lese-/Schreibvorgänge für dieses Event gesperrt; Daten und die dann geltenden Branding-/Dashboard-Einstellungen bleiben erhalten.
4. **Archiviert:** Historische Daten bleiben in Statistik und Export zugänglich. Auch ungenutzte Entwürfe können archiviert werden.

Ein beendetes Event wird nicht erneut gestartet. Ein neues Event aus dessen Vorlage erstellen. Teams mit Buchungen können nicht endgültig gelöscht werden; stattdessen archivieren. Die Historie bleibt in Statistik und Export erhalten.

## Teams

Name (max. 70 Zeichen), Kurzname (24), HEX-Farbe, Unicode-Emoji, optionales Logo und numerische Reihenfolge. Die Sortierreihenfolge kann über die Zahl verändert werden. Bei fehlendem Logo wird Emoji/Initiale verwendet. Archivierte Teams sind nicht mehr in der Bar und im Top-X-Dashboard, aber in historischen Daten verfügbar.

In der Bar-Ansicht können eingeloggte Bar-Mitarbeitende über „Team hinzufügen“ neue Teams im laufenden Event anlegen (Name, Kurzname, Farbe, Emoji). Neue Teams beginnen bei null und werden am Ende der manuellen Reihenfolge einsortiert. Teamlogos, nachträgliche Bearbeitung, Archivierung und Löschung bleiben Admin-Aufgaben.

Zum Korrigieren als Admin die Differenz eingeben (z. B. von 12 auf 10: -2) und einen Grund angeben. Korrekturen werden nicht als Löschen alter Daten implementiert. Zähler können nicht negativ werden. Für einen Reset auf null die Differenz -aktueller Wert buchen.

## Dashboard

Über Admin → Dashboard wahlweise den globalen Standard oder ein bestimmtes aktives/Entwurf-Event bearbeiten. Beim Öffnen und Neuladen der Admin-Einstellungen ist automatisch das aktive Event ausgewählt. Die Auswahl des globalen Standards ist pro Einstellungsseite bis zum Neuladen bewusst möglich. Die Kennzeichnung „Bearbeitet“ zeigt Ziel und Live-Auswirkung. Events ohne Override erben die globale Konfiguration.

- Standard: Shotgläser, Top-X = 6, manuelle Sortierung.
- Begrenzung: X = 1 bis 100 oder Alle Teams. Bei Top-X wird die Auswahl nach Wert absteigend bestimmt, Gleichstand per ID. Die Anzeige selbst kann manuell, nach Namen oder nach Wert sortiert sein.
- Skalierung: gemeinsame Y-Achse, Mindestskala 10, Mindestfreiraum ca. 15 %, sinnvolle Zahlenintervalle.
- Standardrotation: 30 s Teamübersicht, 20 s Statistik; 10 s Eventübersicht optional. Jede Ansicht ist ein-/ausschaltbar; mindestens eine aktiv. Reihenfolge frei wählbar.
- Feste Teamansicht /leaderboard ohne Rotation.
- Animationen, Fortschrittsbalken, Mauszeiger und Zeitzone konfigurierbar. Die eingeblendete Dashboard-Uhr zeigt Stunden, Minuten und Sekunden.
- Titel der Teamübersicht und des Zeitverlaufs frei editierbar (maximal 80 Zeichen); ein leerer Titel blendet ihn aus.
- Zeitverlauf: geglättete, monotone Linien, Linienstärke 1–12 px (Standard 3 px). Alle Teams des Events werden unabhängig von Top-X berücksichtigt. Auf /statistics bleibt der manuelle Team- und Zeitfilter verfügbar.
- Je Team zeigt eine kleine farblich passende Bubble den Zeitpunkt des ersten tatsächlich erreichten positiven Höchstwertes (in der eingestellten Dashboard-Zeitzone, einschließlich Sekunden). Korrekturen und Rückbuchungen fließen in diese Berechnung ein. Teams ohne positiven Wert erhalten keine Bubble; bei Zeitfilter zählt der sichtbare Zeitraum einschließlich des Anfangsbestands.

Dashboard und Bar reagieren auf Socket.IO-Invalidierungen. Bei Netzwerkabbruch werden die letzten Daten sichtbar gehalten und gekennzeichnet; die Bar blockiert neue Buchungen.

## Branding

Standardmäßig dunkler Hintergrund, Magenta/Cyan/Violett und Systemschrift. Global sowie pro Event:
- Name, Untertitel, Eventname (unter Events), Footer, Logo, Hintergrundbild, Favicon. Name und Logo sind unabhängig voneinander ein-/ausblendbar; Untertitel bleibt separat eingestellt.
- Primär-, Sekundär-, Akzent-, Hintergrund- und Textfarbe.
- Drei lokal vorhandene Schriftfamilien, Neon-Intensität, Glasfüllung, Reflexionen, Uhrzeit und Logo.

Hintergrundbild/Rahmen:
- Bildtransparenz: 0 % = vollständig sichtbar, 100 % = unsichtbar (Standard 80 %, ähnlich der bisherigen Darstellung).
- Anpassung: bildschirmfüllend (ggf. Beschnitt), vollständig sichtbar (Seitenverhältnis erhalten) oder gestreckt.
- Ebene: Hintergrund oder Vordergrund-Rahmen. Für einen Rahmen ein PNG oder WebP mit transparentem Zentrum verwenden. Der Innenabstand (0–20 %, Standard 5 %) hält den Dashboard-Inhalt von den Bildschirmrändern fern; je nach Grafik anpassen. Branding-Vorschau kontrollieren.
- Rahmen liegt über dem Bildschirm ohne Eingaben abzufangen; diese Option gilt für Dashboard- und feste Teamansicht.

Bilder: PNG, JPEG, WebP, GIF, AVIF bis 5 MiB. Serverseitig in WebP bis 1920 × 1920 umgewandelt; animierte Dateien werden als Standbild verarbeitet. SVG nicht als Upload zulässig. Keine externen Bild-URLs; Uploads befinden sich in /data/uploads. Nicht verwendete Bilder werden absichtlich nicht automatisch gelöscht, damit Referenzen historischer Events nicht verloren gehen.

## Einstellungen zurücksetzen (v1.0.2)

Beide Admin-Seiten bieten die passende Aktion am Ende des Formulars an:

| Auswahl | Aktion | Wirkung |
| --- | --- | --- |
| Aktives oder Entwurf-Event | Standard übernehmen | Entfernt die individuelle Konfiguration des jeweiligen Bereichs. Das Event erbt anschließend den globalen Standard, auch bei späteren Änderungen. |
| Globaler Standard | Werkseinstellungen | Speichert die ursprünglichen ShotDuell-Standardwerte des jeweiligen globalen Bereichs. Nur Events ohne eigene Konfiguration folgen diesen Änderungen. |

Vor dem Speichern ist eine Sicherheitsabfrage erforderlich. Bei Abbruch bleibt die bisherige Konfiguration bestehen. Die Rücksetzaktion speichert sofort; ein weiterer Klick auf Speichern ist nicht notwendig. Nicht gespeicherte Entwürfe im jeweiligen Formular gehen bei Bestätigung verloren. Historische Veranstaltungen sind nicht bearbeitbar. Bildreferenzen des globalen Brandings können entfernt werden, die zugehörigen Bilddateien bleiben erhalten. Teams, Erfassungen, Events, Benutzerzugänge und Backups werden nicht gelöscht.

## Kompatibilität

Die ab 1.0.1 eingeführten Standardwerte ergänzen ältere gespeicherte Branding- und Dashboard-Einstellungen beim Lesen. Das gilt auch für Event-Overrides und historische Events. v1.0.2 benötigt keine neuen Tabellen oder Einstellungsfelder; Buchungen und bestehende Zugangsdaten bleiben unverändert.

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
