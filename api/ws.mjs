import { createGameServer } from '../server.mjs';

const service = createGameServer({
  serveStatic: false,
  distributed: true,
  reconnectGrace: Number(process.env.RECONNECT_GRACE_MS) || 90000,
  snapshotInterval: Number(process.env.ROOM_SNAPSHOT_INTERVAL_MS) || 1000
});

export default service.http;
