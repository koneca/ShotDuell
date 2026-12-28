# Update von ShotDuell 1.0.0 auf 1.0.1

Die vorhandene Installation wird weiterverwendet. Es sind keine neuen Container-Datenvolumes oder Änderungen an der Datenbankstruktur erforderlich.

## 1. Daten sichern

In der bestehenden Installation über Admin → Backup einen ZIP-Export erstellen und außerhalb des Docker-Volumes speichern. Falls eigene Quellcode-Änderungen bestehen, diese ebenfalls sichern.

## 2. Git-Patch anwenden

Den mitgelieferten Patch nach `~/ShotDuell-v1.0.1.patch` kopieren. In WSL in das **bestehende** Projektverzeichnis wechseln (Beispiel):

```bash
cd ~/shotduell
git status --short
git apply --check ~/ShotDuell-v1.0.1.patch
git am ~/ShotDuell-v1.0.1.patch
git tag v1.0.1
```

Der Patch basiert auf dem ursprünglichen Commit von 1.0.0. `git status --short` sollte keine ungesicherten Änderungen anzeigen. Wird beim Commit eine Git-Identität verlangt, `git config user.name "Dein Name"` und `git config user.email "Deine E-Mail"` im Repository setzen. Falls der Patch aufgrund eigener Änderungen nicht anwendbar ist, nicht erzwingen. Bei einem abgebrochenen `git am`-Vorgang kann `git am --abort` genutzt werden.

Alternativ steht ein vollständiger Repository-Export mit Git-Historie und Tag bereit. Diesen nicht über eine modifizierte Installation entpacken; der Patch ist für ein reguläres Update vorzuziehen.

## 3. Container aktualisieren

Im gleichen Projektverzeichnis, mit derselben Compose-Projektidentität wie bei der bisherigen Installation:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=80 shotduell
```

Das bestehende Datenvolume bleibt bestehen. **Nicht** `docker compose down -v` ausführen und keinen neuen Compose-Projektnamen verwenden. Events, Teams, Buchungen, Zugangsdaten und Medien werden weiterverwendet. Eine kurze Unterbrechung während des Containerwechsels ist normal.

## 4. Neue Einstellungen ausprobieren

- Admin → Dashboard: Ansichtstitel, Linienstärke, Vorschau; Top-X gilt nur für die Teamansicht.
- Admin → Branding: Name und Logo unabhängig ein-/ausblenden, Transparenz, Bildanpassung und Rahmen-Ebene.
- Bar: Team direkt hinzufügen; Logos und spätere Änderungen weiterhin im Admin-Panel.
- Dashboard: Uhr mit Sekunden, neue Zeitverlaufslinien und Höchstwert-Bubbles.

Ein zuvor exportiertes Backup sicher aufbewahren. Bei einem unerwarteten Problem zuerst die Container-Logs kontrollieren, bevor Daten geändert werden.
