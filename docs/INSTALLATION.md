# Installation und Betrieb

## Voraussetzungen

- Ein Computer im lokalen Netzwerk (Mini-PC, NAS, Linux-/Windows-/macOS-Rechner oder 64-Bit-Raspberry Pi).
- Docker Engine/Desktop mit Compose v2; für lokale Entwicklung Node.js 24 LTS mit npm.
- Festplatte mit genügend Platz für Datenbank, Logos und ggf. 7 automatische ZIP-Backups.
- Erstinstallation bzw. Image-Build benötigt Internetzugriff für das Node-Basisimage und npm-Pakete; der laufende Betrieb nicht.

## Docker Compose

Im Repository-Verzeichnis:

```bash
cp .env.example .env            # optional
docker compose up -d --build
docker compose ps
docker compose logs -f shotduell
```

Der Container läuft als Nicht-Root-User, mit einem gemounteten benannten Volume. Das Image verwendet ein Multi-Stage-Build. Die native Abhängigkeit better-sqlite3 wird für die jeweilige Architektur installiert; die Dockerfile unterstützt prinzipiell AMD64 und ARM64. Die tatsächlichen Images müssen auf den Zielarchitekturen gebaut/getestet werden.

Bei einem bestehenden Volume mit fremden Dateirechten muss der Betreiber dem Container-User (UID 1000) Schreibzugriff auf /data geben. Die Standardinstallation mit neuem benannten Volume übernimmt die Rechte vom Image automatisch.

### Ersteinrichtung

Die Serverkonsole zeigt einen zufälligen Setup-Code. Nur wer diesen kennt, kann das erste Admin-Passwort und die Bar-PIN setzen. Nach Einrichtung wird der Code entwertet. Keine dauerhaften Standardzugänge.

Alternativ beide Werte ADMIN_INITIAL_PASSWORD und BAR_INITIAL_PIN für den ersten Start in .env setzen, anschließend aus .env entfernen und den Container neu erstellen. Diese Variablen sind für automatisierte Installationen gedacht; bei bestehender Konfiguration haben sie keinen Effekt.

### Adressen

| Gerät | URL (Beispiel) |
|---|---|
| TV | http://192.168.1.50:8080/dashboard |
| Bar | http://192.168.1.50:8080/bar |
| Admin | http://192.168.1.50:8080/admin |
| Statistik | http://192.168.1.50:8080/statistics |

Auf dem Server selbst funktioniert http://localhost:8080. Die lokale IP mit den Netzwerkeinstellungen des Hosts prüfen. Firewall nur für das vertrauenswürdige lokale Netz öffnen. Mit HOST_PORT=80 können die URLs ohne Portnummer aufgerufen werden.

### HTTPS/Reverse Proxy

HTTP im LAN schützt Passwort und PIN nicht vor Mitschneiden. In einem nicht vollständig vertrauenswürdigen Netzwerk muss ein Reverse Proxy TLS terminieren. Kein Portforwarding ins Internet ohne TLS und geeignete Zugriffsbeschränkung.

Beispielkonfiguration im lokalen Deployment:

- Docker-Port nur an eine vertrauenswürdige Schnittstelle binden bzw. Firewall auf Proxy beschränken.
- Proxy leitet HTTP und Socket.IO-WebSockets an Port 8080 weiter und setzt Host und X-Forwarded-Proto korrekt.
- In .env COOKIE_SECURE=true und TRUST_PROXY=true setzen; PUBLIC_ORIGIN auf die vollständige HTTPS-Adresse ohne abschließenden Schrägstrich, z. B. https://shotduell.example.test.
- TRUST_PROXY=true vertraut genau dem letzten Proxy-Hop; nur hinter einem kontrollierten Proxy aktivieren.

Die Anwendung verwendet zufällige opaque Session-Tokens, deren SHA-256-Werte in SQLite gespeichert werden; kein JWT und kein zusätzlicher SESSION_SECRET erforderlich.

## Lokal mit Node

```bash
npm ci
npm run dev
```

Vite: http://localhost:5173; Express: http://localhost:8080. Vite leitet /api und /socket.io an Express weiter. Für ein abweichendes Entwicklungs-Backend-Port die Proxy-Konfiguration in apps/frontend/vite.config.ts anpassen.

Produktionsbuild: npm run build, danach npm start. Für lokale Daten außerhalb des Repositories DATA_DIR als **absoluten** Pfad setzen. DATABASE_PATH (optional) kann die Lage der SQLite-Datei überschreiben; für Restore müssen Datenbank und Datenordner auf demselben Dateisystem liegen.

## Updates / Stopp

```bash
docker compose stop
docker compose up -d --build
docker compose logs --tail=80 shotduell
```

Vor jedem Update ZIP-Backup erstellen. docker compose down -v löscht Daten unwiderruflich. Docker Compose erzeugt bei unterschiedlichen Projektnamen unterschiedliche Volumes; beim Verschieben daher Volume-Namen beachten.

## Fehlerbehebung

- **Bar gesperrt/offline:** Server und WLAN prüfen; nach Wiederverbindung synchronisiert sich die Ansicht.
- **Setup-Code fehlt:** Serverlogs prüfen. Ist Setup bereits abgeschlossen, gibt es keinen neuen Code.
- **Port belegt:** HOST_PORT ändern, dann docker compose up -d.
- **Gläser zu klein:** Top-X in Admin reduzieren; für lange Teamnamen einen Kurznamen eintragen.
- **DB-Fehler:** Speicherplatz/Dateirechte prüfen; keine geöffneten DB-Dateien manuell kopieren.
- **Passwort vergessen:** Eine geschützte Sicherung mit bekannten Zugangsdaten wiederherstellen (vorher aktuelle Daten sichern). Es gibt kein öffentliches Reset-Endpoint.
