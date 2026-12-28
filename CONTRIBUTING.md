# Git und Mitarbeit

Dieses Projekt ist als eigenständiges Git-Repository für GitHub vorbereitet. Für lokale Änderungen zunächst Tests ausführen, dann einen Branch erstellen:

```bash
git checkout -b feature/meine-erweiterung
npm ci
npm test
npm run build
git add .
git commit -m "feat: meine Erweiterung"
```

Wenn du ein leeres GitHub-Repository erstellt hast:

```bash
git remote add origin https://github.com/DEIN-NAME/shotduell.git
git push -u origin main
```

Wenn du nur die Quellen ohne .git-Verzeichnis erhalten hast, zuvor:

```bash
git init -b main
git add .
git commit -m "Initial release"
```

Keine .env, echte Datenbank, Uploads, Backups, node_modules oder dist einchecken. .gitignore schließt sie aus. package-lock.json einchecken, npm ci verwenden.

CI: TypeScript, Vitest, Produktionsbuild, Playwright Chromium und separater Docker-Build mit Smoke-Test. PRs bitte klein halten und insbesondere Idempotenz und Rollenprüfungen nicht umgehen. Neue Datenbankversionen müssen inkrementelle Migrationen mit Tests enthalten.

Quellcode-Formatierung: npm run format. Vor einem PR npm run format:check ausführen.
