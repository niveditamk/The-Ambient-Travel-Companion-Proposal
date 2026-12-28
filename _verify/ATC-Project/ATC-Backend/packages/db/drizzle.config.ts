import type { Config } from 'drizzle-kit';

export default {
  dialect: 'sqlite',
  schema: './src/schema.ts',
  out: '../../migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '../../database/atc.db',
  },
} satisfies Config;
