import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { makeApp } from './app.ts';
/** Each committed mutation invalidates snapshots. Clients never write via Socket.IO. */
export function createLiveServer() {
  const http = createServer(
    makeApp((type, revision) => io.emit('state:invalidated', { type, revision })),
  );
  const io = new Server(http, {
    serveClient: false,
    allowRequest: (req, cb) => {
      const origin = req.headers.origin,
        host = req.headers.host;
      cb(
        null,
        !origin ||
          origin === process.env.PUBLIC_ORIGIN ||
          origin === 'http://' + host ||
          origin === 'https://' + host,
      );
    },
  });
  io.on('connection', (socket) => socket.emit('state:invalidated', { type: 'connected' }));
  return { http, io };
}
