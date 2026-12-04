import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { pool } from './client';

let poolEndPromise: Promise<void> | null = null;

/** 多个 Nest 应用实例顺序关闭时，共享连接池只结束一次。 */
function endPool(): Promise<void> {
  poolEndPromise ??= pool.end();
  return poolEndPromise;
}

/** 应用关闭前释放 PostgreSQL 连接池，避免进程退出后由 TCP 超时回收。 */
@Injectable()
export class DatabaseShutdownService implements OnApplicationShutdown {
  async onApplicationShutdown(): Promise<void> {
    await endPool();
  }
}
