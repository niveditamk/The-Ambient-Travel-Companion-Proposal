-- Dual Website Isolation & Customer Automation Preferences Migration (0002_dual_websites)
ALTER TABLE users ADD COLUMN phone TEXT;
ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN verification_token_hash TEXT;
ALTER TABLE sessions ADD COLUMN portal_scope TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE travellers ADD COLUMN automation_mode TEXT NOT NULL DEFAULT 'AI_ASSISTED';
