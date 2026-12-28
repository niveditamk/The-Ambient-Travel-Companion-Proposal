import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as schema from './schema.js';

export type DrizzleDB = ReturnType<typeof createDatabase>;

const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');

export function createDatabase(dbPath?: string) {
  const raw = dbPath ?? process.env.DATABASE_URL ?? path.resolve(BACKEND_ROOT, 'database', 'atc.db');
  const trimmed = raw.startsWith('file:') ? raw.slice(5) : raw;
  const resolvedPath =
    trimmed === ':memory:' || path.isAbsolute(trimmed)
      ? trimmed
      : trimmed.replace(/\\/g, '/').replace(/^(?:\.\.?\/)+/, '').startsWith('database/')
        ? path.resolve(BACKEND_ROOT, trimmed.replace(/\\/g, '/').replace(/^(?:\.\.?\/)+/, ''))
        : trimmed;

  // Ensure the directory exists
  const dir = path.dirname(resolvedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const client = createClient({
    url: `file:${resolvedPath}`,
  });

  return drizzle(client, { schema });
}

// Default singleton db instance
export const db = createDatabase();
