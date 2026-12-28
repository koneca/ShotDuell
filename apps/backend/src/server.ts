import { createLiveServer } from './live.ts';
import { initializeCredentials } from './middleware/auth.ts';
import { automaticBackup } from './services/backup.ts';
import { db } from './database/db.ts';
await initializeCredentials();
const { http, io } = createLiveServer();
const port = Number(process.env.PORT ?? 8080);
http.listen(port, '0.0.0.0', () => console.log('ShotDuell läuft auf Port ' + port));
const timer = setInterval(() => void automaticBackup(), 3600000);
timer.unref();
void automaticBackup();
const shutdown = () => {
  clearInterval(timer);
  io.close(() => {
    db.close();
    process.exit(0);
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
