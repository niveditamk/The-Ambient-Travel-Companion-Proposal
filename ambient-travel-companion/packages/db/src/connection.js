import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as schema from './schema/index.js';
export function createDatabase(dbPath) {
    const resolvedPath = dbPath ?? process.env.DATABASE_URL ?? './data/atc.db';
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
//# sourceMappingURL=connection.js.map