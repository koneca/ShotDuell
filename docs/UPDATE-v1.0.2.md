# Update auf ShotDuell 1.0.2

Diese Version ergänzt die Einstellungsseiten um eine sichere Auswahl des aktiven Events und Rücksetzfunktionen, aktualisiert die README und enthält die GHCR-Veröffentlichung. Datenbankstruktur, bestehende Daten, Medien und Docker-Volume bleiben erhalten.

## 1. Vor dem Update sichern

In der bisherigen Installation in der Admin-Oberfläche unter Backup einen ZIP-Export erstellen und außerhalb des Datenvolumes aufbewahren. Eigene Quellcodeänderungen und die bisherige `.env` bei Bedarf separat sichern.

## 2. Repository aus dem gelieferten ZIP aktualisieren

Das neue Archiv in ein **separates** Verzeichnis entpacken (Beispiel WSL2):

```bash
unzip ~/ShotDuell-v1.0.2.zip -d ~/shotduell-v1.0.2-release
cd ~/shotduell
git status --short
```

Der folgende Befehl extrahiert nur die vom neuen Repository getrackten Dateien in das bestehende Projekt. Eigene Änderungen an gleichnamigen Dateien werden überschrieben. Daher erst ausführen, wenn die bisherigen Dateien und lokalen Änderungen gesichert sind und das Update übernommen werden soll:

```bash
git -C ~/shotduell-v1.0.2-release/shotduell archive HEAD | tar -x -C "$PWD"
git status --short
git diff --stat
```

Die bestehende `.git`, `.env` und das Datenvolume werden nicht ersetzt. Prüfe die Änderungen vor einem Commit, insbesondere wenn dein Repository eigene Änderungen enthält. Falls Git unter WSL2 lediglich Unterschiede am Ausführbarkeitsbit anzeigt, kann `git config --local core.fileMode false` gesetzt werden. Keine fremde Historie erzwingen und nicht über eine modifizierte Arbeitskopie entpacken.

Alternativ kann die neue Version in einer eigenen frischen Quellcode-Installation verwendet werden; dabei übernimmt ein anderer Compose-Projektname das alte Volume nicht automatisch.

## 3. Bestehende lokale Instanz aktualisieren

Im gleichen Projektverzeichnis und mit derselben Compose-Projektidentität wie vorher:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=80 shotduell
```

**Nicht** `docker compose down -v` ausführen. Die vorhandene Datenbank, Events, Teams und Medien bleiben im persistenten Volume. Lade danach das Admin-Panel im Browser neu.

## 4. Alternative: aus dem veröffentlichten GHCR-Image aktualisieren

Wenn das Image tatsächlich veröffentlicht und öffentlich ist, kann `docker-compose.ghcr.yml` genutzt werden. Die Version ist auf 1.0.2 gepinnt; ggf. den auf dem eigenen Namespace veröffentlichten Image-Namen in `.env` einstellen. In derselben bestehenden Installation:

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
```

Details stehen in [PUBLISH-GHCR.md](PUBLISH-GHCR.md). Ein öffentliches Image wurde durch das ZIP allein noch nicht veröffentlicht.

## 5. Neue Funktionen prüfen

- Branding und Dashboard öffnen bzw. neu laden: Das aktive Event ist ausgewählt und eindeutig gekennzeichnet.
- Globalen Standard manuell wählen. Änderungen betreffen nur Events, die ihn erben.
- „Standard übernehmen“ (Event): Rückfrage bestätigen, um den Event-Override zu entfernen.
- „Werkseinstellungen“ (global): Rückfrage bestätigen, um nur den jeweiligen globalen Bereich zurückzusetzen.
- Bei Abbruch der Rückfrage muss die bestehende Konfiguration unverändert bleiben.

Die Rücksetzknöpfe ändern keine Buchungen, Teamdaten oder Zugangsdaten. Ein vorhandener Design-Override eines abgeschlossenen Events bleibt unverändert.
