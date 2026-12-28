# Backup und Wiederherstellung

## Manuelles Backup

Admin → Backup → ZIP herunterladen. Ein Backup enthält manifest.json, eine über die SQLite-Backup-API erzeugte konsistente database.db und die vorhandenen WebP-Uploads. Während der kurzen Sicherung wird die API in Wartung versetzt. Vor dem Download Bar-Bediener informieren.

Sicherungen enthalten auch vertrauliche Passwort-/PIN-Hashes und Eventdaten. Geschützt aufbewahren. Nicht öffentlich in GitHub hochladen.

## Automatische Backups

Option im Admin aktivieren. Der Server prüft stündlich, ob für den aktuellen UTC-Kalendertag bereits eine automatische Sicherung existiert, und hält die sieben neuesten Dateien im Ordner /data/backups. Nach Aktivierung wird die erste Sicherung spätestens bei der nächsten stündlichen Prüfung erstellt. Auto-Backups liegen im selben Volume: Für Schutz vor einem Festplattenausfall regelmäßig auf ein anderes Medium kopieren.

## Restore

1. Laufende Eingaben stoppen und aktuelle Daten sichern.
2. Admin → Backup, gültige ZIP aus dieser Anwendung wählen (max. 150 MiB, auch entpackt).
3. Kontrollkästchen aktivieren und Bestätigung durchführen.
4. Der Server validiert Manifest, Pfade, Schema-Version, SQLite-Integrität und die vorhandenen Medien, legt Rollback-Kopien an, ersetzt die Daten und invalidiert bestehende Sitzungen.
5. Mit dem im Backup gespeicherten Admin-Passwort erneut anmelden. Dashboard synchronisiert automatisch.

Verwende ausschließlich selbst erstellte vertrauenswürdige Backups; die ZIP-Datei ist nicht als Import allgemeiner SQLite-Datenbanken gedacht. Dateisystem und Datenbank müssen denselben Datenträger für die atomaren Rename-Operationen verwenden. Bei einem Stromausfall genau während eines Restores kann manuelle Wiederherstellung der Rollback-Dateien erforderlich werden; sichere die Ausgangsdaten separat.

## Export

Admin → Verlauf bietet CSV (UTF-8 BOM, semikolongetrennt, UTC-Zeitstempel und Korrekturwerte) und JSON (Event, Teams, Branding, Einstellungen, Buchungshistorie). Exportiert wird das ausgewählte Event. CSV/JSON sind Auswertungsformate, keine Restore-Dateien.

## Löschen des Docker-Volumes

docker compose down -v entfernt die Datenbank, Uploads und lokalen automatischen Backups endgültig. Vorher ZIP außerhalb des Hosts sichern.
