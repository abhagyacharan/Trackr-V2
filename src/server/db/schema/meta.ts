import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';

// Small app-wide facts the server keeps between starts, e.g. that a one-off backfill ran
// (src/server/backfill.ts). Never user data.
export const appMeta = pgTable('app_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
