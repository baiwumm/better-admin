import { nanoid } from 'nanoid';
import { pgTable, text, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { users } from './users.schema';

/**
 * 日志表（只增不删，无软删除）
 * 清理策略：由 LogCleanupService 每日执行，LOG_RETENTION_DAYS 控制保留天数
 * （默认 30 天），LOG_CLEANUP_ENABLED=false 可关闭；detail.seed=true 的演示
 * 布景日志永久保留。
 */
export const logs = pgTable(
  'logs',
  {
    id: text('id').primaryKey().$defaultFn(() => nanoid()),
    type: text('type').notNull(),
    userId: text('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    detail: jsonb('detail'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('logs_type_idx').on(table.type),
    index('logs_created_idx').on(table.createdAt),
  ],
);
