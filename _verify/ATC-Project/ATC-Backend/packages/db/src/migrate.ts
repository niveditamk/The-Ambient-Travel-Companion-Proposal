import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { createDatabase } from './connection.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, '../../../migrations');

async function main() {
  const targetDb = process.env.DATABASE_URL ?? path.resolve(__dirname, '../../../database/atc.db');
  const db = createDatabase(targetDb);
  await migrate(db, { migrationsFolder });
  console.log(`Migrations from ${migrationsFolder} applied cleanly to ${targetDb}`);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
