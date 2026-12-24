import { createGameServer } from '../server.mjs';

const service = createGameServer({ serveStatic: false, distributed: true });

export default service.http;
