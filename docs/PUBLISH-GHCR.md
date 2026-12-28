# ShotDuell als öffentliches Docker-Image veröffentlichen

Diese Anleitung ergänzt die bestehende ShotDuell-Installation. Quellcode, Datenbank und Standard-`docker-compose.yml` müssen dafür nicht verändert werden.

Nach erfolgreicher Veröffentlichung über GitHub Container Registry (GHCR) ist ein öffentlicher Download ohne GitHub-Anmeldung möglich.

## 1. Dateien ins Git-Repository übernehmen

Im vollständigen Repository ab v1.0.2 sind die folgenden Dateien bereits enthalten:

- `.github/workflows/publish-docker.yml`: Release-Workflow für GitHub Actions
- `docker-compose.ghcr.yml`: Installation mit dem fertigen Docker-Image ohne Quellcode und ohne lokalen Build
- `docs/PUBLISH-GHCR.md`: diese Anleitung

Die Dateien ergänzen den vorhandenen CI-Workflow. Wenn du bereits eine eigene Installation oder ein eigenes Repository hast, übernimm das Release wie in [UPDATE-v1.0.2.md](UPDATE-v1.0.2.md) beschrieben. Überprüfe und committe die übernommenen Projektänderungen, ohne private Konfiguration oder Sicherungen einzuchecken. Im neuen ZIP-Repository sind die Änderungen bereits committed.

Prüfe zunächst, dass das Git-Remote wirklich auf **dein** ShotDuell-Repository zeigt:

```bash
cd ~/shotduell
git status
git remote -v
git push origin main
```

Falls noch kein Remote eingerichtet wurde, erstelle oder verwende ein eigenes Repository auf GitHub. Beispiel für das gewünschte Repository `koneca/ShotDuell` (nur ausführen, wenn die Adresse tatsächlich dein Ziel ist):

```bash
git remote add origin https://github.com/koneca/ShotDuell.git
git push -u origin main
```

Falls bereits eine abweichende Historie existiert, nicht mit `--force` überschreiben. Die Historien erst prüfen. Bei einem anderen Standardbranch den Branchnamen entsprechend anpassen.

## 2. Veröffentlichung (v1.0.2)

1. Auf GitHub dein ShotDuell-Repository öffnen.
2. Unter **Actions** den Workflow **Docker-Image veröffentlichen** auswählen.
3. **Run workflow** anklicken, den Standardbranch (z. B. main) auswählen und starten.
4. Warten, bis beide Jobs erfolgreich abgeschlossen sind.

Manuell wird die stabile Version aus `package.json` des Standardbranches veröffentlicht. Damit ist kein neuer Git-Tag oder Verschieben eines bereits vorhandenen Tags notwendig. Alternativ löst das erstmalige Pushen des im ZIP enthaltenen Release-Tags mit `git push origin v1.0.2` die Veröffentlichung aus. Bei einem manuell in ein bestehendes Repository übernommenen Release muss dessen Tag auf den richtigen Commit zeigen. Verwende nur einen der beiden Wege für dasselbe Release.

Die Image-Adresse wird automatisch aus dem tatsächlichen GitHub-Repository ermittelt und kleingeschrieben. Für `koneca/ShotDuell` entstehen beispielsweise die Tags:

- `ghcr.io/koneca/shotduell:1.0.2`
- `ghcr.io/koneca/shotduell:latest`

Der Workflow prüft zunächst die Versionsnummern, Unit-/Integrationstests, den Produktionsbuild und einen Docker-Healthcheck. Anschließend baut er das Image für `linux/amd64` und `linux/arm64` (inklusive ARM-Build via QEMU). Eine Software Bill of Materials und Herkunftsmetadaten werden beigefügt. Der Docker-Healthcheck in CI läuft auf dem x86-64-Runner; ein ARM-Gerät muss separat abgenommen werden.

Für die Anmeldung an GHCR wird der automatisch von GitHub bereitgestellte `GITHUB_TOKEN` verwendet. Es ist kein persönliches Registry-Passwort oder zusätzlicher Secret erforderlich. Nur der Veröffentlichungsjob besitzt Schreibrechte für Packages.

## 3. Package öffentlich machen

Das Image ist nach dem ersten Push normalerweise zunächst privat. Sichtbarkeit des Repositorys allein garantiert kein öffentliches Package.

1. Im GitHub-Profil (oder unter **Packages** im Repository) das Paket **shotduell** anwählen.
2. Auf der Paket-Seite **Package settings** öffnen.
3. Unter **Danger Zone → Change visibility** die Sichtbarkeit auf **Public** ändern.
4. Die Änderung bestätigen. Vorher prüfen, dass das Paket wirklich öffentlich sein soll: Bei GHCR kann diese Änderung nicht einfach rückgängig gemacht werden.

Nach dem Sichtbarkeitswechsel können Nutzer das Image ohne GitHub-Anmeldung laden:

```bash
docker pull ghcr.io/koneca/shotduell:1.0.2
docker buildx imagetools inspect ghcr.io/koneca/shotduell:1.0.2
```

Bei anderer GitHub-Adresse den Namespace entsprechend anpassen. Falls beim Workflow Fehlermeldungen wie `permission_denied: write_package` erscheinen, die Actions-Richtlinien und den Repository-Zugriff unter **Package settings → Manage Actions access** der vorhandenen Package-Instanz kontrollieren. Keine unnötigen persönlichen Tokens erstellen.

## 4. Installation aus der Registry

Für neue Installationen genügt Docker mit Compose und die Datei `docker-compose.ghcr.yml`. Der gesamte Quellcode wird nicht benötigt. Im Verzeichnis dieser Datei:

```bash
docker compose -f docker-compose.ghcr.yml pull
docker compose -f docker-compose.ghcr.yml up -d
docker compose -f docker-compose.ghcr.yml logs shotduell
```

Danach [http://localhost:8080/admin](http://localhost:8080/admin) öffnen und die Erstinstallation mit dem Setup-Code aus den Logs durchführen.

Die Datei pinnt die Version `1.0.2` für reproduzierbare Installationen. Wird das Image in einem anderen Repository veröffentlicht, muss die Standardadresse im Compose-Beispiel angepasst oder `SHOTDUELL_IMAGE` gesetzt werden. Beispiel in einer optionalen `.env`:

```dotenv
SHOTDUELL_IMAGE=ghcr.io/koneca/shotduell:1.0.2
HOST_PORT=8080
```

Alternativ kann der Tag `latest` verwendet werden; er zeigt auf die zuletzt erfolgreich veröffentlichte Version. Ein expliziter Versionstag ist für produktive Installationen vorzuziehen.

### Bestehende Installation auf das Registry-Image umstellen (optional)

Zuerst ein Backup im Admin-Panel herunterladen. Danach im **gleichen Projektverzeichnis mit demselben Compose-Projektnamen** die oben genannten Compose-Befehle ausführen. Die Service- und Volume-Namen entsprechen der bisherigen Compose-Datei; das vorhandene Volume wird weiterverwendet.

Keine Volumes löschen und insbesondere **nicht** `docker compose down -v` auf der eigenen Installation ausführen. Der gleichnamige Bereinigungsschritt im Workflow läuft ausschließlich auf dem temporären CI-Runner.

Die bisherige Installation per lokalem Build bleibt alternativ nutzbar.

## 5. Künftige Releases

Bei einer neuen stabilen Version die Nummer in allen Workspace-Paketen sowie im Lockfile aktualisieren, Änderungen committen und auf GitHub pushen. Beispiel für Version 1.0.3:

```bash
git push origin main
git tag v1.0.3
git push origin v1.0.3
```

Der Tag muss zur Version in `package.json` passen. Der neue Workflow liegt auf dem getaggten Commit. Er veröffentlicht automatisch die exakte Version und aktualisiert `latest`. Bereits veröffentlichte Versions-Tags nicht verschieben oder nachträglich überschreiben. Neue Releases in der gewünschten Reihenfolge publizieren.

Für ein Update bei Nutzern den gewünschten Image-Tag in `.env` einstellen, sichern, `docker compose -f docker-compose.ghcr.yml pull` und anschließend `docker compose -f docker-compose.ghcr.yml up -d` ausführen.

## 6. Wichtige Hinweise

- Es wird nur das Anwendungsimage veröffentlicht. Persönliche Events, Daten, Zugangsdaten und Uploads gehören in das lokale Volume. Die Dockerfile kopiert ausschließlich die erforderlichen Projektdateien; `.env` und der Datenordner sind aus dem Build-Kontext ausgeschlossen.
- Keinen echten Admin-Code, PIN oder Token in Git speichern. Das zur Installation benötigte Image enthält keine lokale Datenbank.
- Ein öffentliches **Image** ist keine automatisch online betriebene Anwendung. Jeder Nutzer installiert seine eigene Instanz.
- Die tatsächliche Veröffentlichung, Sichtbarkeit und Multi-Arch-Builds müssen im GitHub-Repository geprüft werden; ohne GitHub-Zugang kann die Veröffentlichung nicht vorab bestätigt werden.

Offizielle Dokumentation:
- [Docker-Images mit GitHub Actions veröffentlichen](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images)
- [GHCR verwenden](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)
- [Package-Sichtbarkeit und Zugriff](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility)
