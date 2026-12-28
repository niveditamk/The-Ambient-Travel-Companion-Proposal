import { beforeAll } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDatabase, initializeDatabase } from '../../ATC-Backend/server/src/db/connection.js';
import { ensureDefaultUsers } from '../../ATC-Backend/server/src/middleware/auth.js';
import { ensureSampleTripData } from '../../ATC-Backend/server/src/db/ensure-sample-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const testDbPath = path.resolve(__dirname, '../../ATC-Backend/database/atc-test.db');

process.env.DATABASE_URL = testDbPath;

let initialized = false;

beforeAll(async () => {
  if (initialized) return;
  const db = createDatabase(testDbPath);
  await initializeDatabase(db);
  await ensureDefaultUsers(db);
  await ensureSampleTripData(db);
  initialized = true;
});
