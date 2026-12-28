import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const config = sqliteTable('config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  status: text('status').notNull(),
  createdAt: integer('created_at').notNull(),
  startedAt: integer('started_at'),
  endedAt: integer('ended_at'),
  branding: text('branding'),
  dashboard: text('dashboard'),
});
export const teams = sqliteTable('teams', {
  id: text('id').primaryKey(),
  eventId: text('event_id')
    .notNull()
    .references(() => events.id),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  color: text('color').notNull(),
  emoji: text('emoji').notNull(),
  logoId: text('logo_id'),
  sortOrder: integer('sort_order').notNull(),
  active: integer('active', { mode: 'boolean' }).notNull(),
});
export const shots = sqliteTable('shots', {
  id: text('id').primaryKey(),
  teamId: text('team_id')
    .notNull()
    .references(() => teams.id),
  timestamp: integer('timestamp').notNull(),
  delta: integer('delta').notNull(),
  requestId: text('request_id').notNull(),
  sessionId: text('session_id').notNull(),
  reverseOf: text('reverse_of'),
  note: text('note').notNull(),
});
