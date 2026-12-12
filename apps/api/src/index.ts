import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { CourtDatabase } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? '0.0.0.0';
const dbPath = process.env.DATABASE_PATH ?? path.resolve(__dirname, '../../../data/commanders-court.db');
const webDistDir = process.env.WEB_DIST_DIR ?? path.resolve(__dirname, '../../web/dist');

const db = new CourtDatabase(dbPath);
const app = createApp({ db, webDistDir });

const server = serve(
  {
    fetch: async (req) => {
      const res = await app.fetch(req);
      const url = new URL(req.url);
      console.log(`${req.method} ${url.pathname}${url.search ? '?...' : ''} -> ${res.status}`);
      return res;
    },
    port,
    hostname,
  },
  (info) => {
    console.log(`Commander's Court server listening on http://${info.address}:${info.port}`);
  },
);

const shutdown = () => {
  server.close();
  db.close();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
