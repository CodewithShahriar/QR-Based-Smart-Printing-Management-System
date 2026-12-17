import http from 'http';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { env } from './config/env';
import { ensureSeeded } from './seed';
import { setSocketIO } from './services/socketService';

async function bootstrap() {
  await mongoose.connect(env.mongodbUri);
  await ensureSeeded();

  const app = createApp();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: {
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(','),
      credentials: true,
    },
  });

  setSocketIO(io);

  server.listen(env.port, () => {
    console.log(`SmartPrint API listening on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start API server:', err);
  process.exit(1);
});
