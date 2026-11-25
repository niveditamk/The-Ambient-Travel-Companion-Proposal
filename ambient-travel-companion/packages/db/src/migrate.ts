import migrate from 'drizzle-kit/migrate';

 migrate({
    out: './dist/',
    schema: './index.ts',
    pretty: true,
    // strict: false,
    // useSingleTransaction: false,
    // ignoreGoals: false,
    // warnOnly: true,
}).then(() => {
    console.log('Migration completed successfully');
}).catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
});