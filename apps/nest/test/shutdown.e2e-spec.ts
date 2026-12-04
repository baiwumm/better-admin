import { describe, expect, it } from 'vitest';
import { pool } from '@/db/client';
import { closeTestApp, createTestApp } from './setup/test-app';

describe('graceful shutdown e2e', () => {
  it('app.close() 会执行数据库生命周期并结束共享连接池', async () => {
    const app = await createTestApp();

    try {
      expect(pool.ended).toBe(false);
    } finally {
      await closeTestApp(app);
    }

    expect(pool.ended).toBe(true);
  });
});
