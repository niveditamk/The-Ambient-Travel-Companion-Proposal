import { drizzle as drizzleLibsql } from 'drizzle-orm/libsql';
import { createClient, type Client } from '@libsql/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from './schema.js';
import { ensureDatabaseSchema } from './ensure-schema.js';

export type DrizzleDB = ReturnType<typeof createDatabase>;

const clientMap = new WeakMap<object, Client>();
const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function resolveDefaultDatabasePath(): string {
  return path.resolve(BACKEND_ROOT, 'database', 'atc.db');
}

function normalizeDatabasePath(raw: string): string {
  const trimmed = raw.startsWith('file:') ? raw.slice(5) : raw;
  if (trimmed === ':memory:' || path.isAbsolute(trimmed)) {
    return trimmed;
  }
  const normalized = trimmed.replace(/\\/g, '/').replace(/^(?:\.\.?\/)+/, '');
  if (normalized.startsWith('database/')) {
    return path.resolve(BACKEND_ROOT, normalized);
  }
  return path.resolve(process.cwd(), trimmed);
}

export function createDatabase(dbPath?: string) {
  const raw = dbPath ?? process.env['DATABASE_URL'] ?? resolveDefaultDatabasePath();
  const resolvedPath = normalizeDatabasePath(raw);

  if (resolvedPath !== ':memory:') {
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const client = createClient({
    url: resolvedPath === ':memory:' ? ':memory:' : `file:${resolvedPath}`,
  });
  void client.execute('PRAGMA busy_timeout = 5000;').catch(() => {});
  void client.execute('PRAGMA journal_mode = WAL;').catch(() => {});

  const db = drizzleLibsql(client, { schema });
  clientMap.set(db, client);

  return db;
}

export async function initializeDatabase(db: DrizzleDB): Promise<void> {
  const client = clientMap.get(db);
  if (client) {
    await ensureDatabaseSchema(client);
  }
}

// Default singleton db instance
export const db = createDatabase();
