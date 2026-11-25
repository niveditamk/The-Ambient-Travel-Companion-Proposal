import * as schema from './schema/index.js';
export type DrizzleDB = ReturnType<typeof createDatabase>;
export declare function createDatabase(dbPath?: string): import("drizzle-orm/libsql").LibSQLDatabase<typeof schema> & {
    $client: import("@libsql/client").Client;
};
export declare const db: import("drizzle-orm/libsql").LibSQLDatabase<typeof schema> & {
    $client: import("@libsql/client").Client;
};
//# sourceMappingURL=connection.d.ts.map