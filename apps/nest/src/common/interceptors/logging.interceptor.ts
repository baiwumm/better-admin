import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { Request, Response } from 'express';
import { LogsService } from '@/modules/logs/logs.service';

/**
 * 全局 API 日志拦截器（type=api）。
 *
 * 在所有请求响应完成后，异步记录一条 api 日志：
 * action = `${method} ${path}`，detail 含 status / 耗时。
 *
 * 开关：环境变量 LOG_API_ENABLED（默认 'true'）；
 * LOG_API_SKIP_GET=true 时 GET 请求不记录（演示环境降噪，非 GET 照记），默认 false 全记。
 * 为避免自引用噪声，跳过对 /api/logs 的读取型请求记录；/api/health 存活探针一律不记。
 * best-effort：失败仅打印，不影响主流程。
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  constructor(private readonly logsService: LogsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const enabled = (process.env.LOG_API_ENABLED ?? 'true') !== 'false';
    if (!enabled) {
      return next.handle();
    }

    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const path = req.originalUrl ?? req.url;

    // 演示环境 GET 降噪：只读请求量大且无审计价值，按开关跳过
    const skipGet = (process.env.LOG_API_SKIP_GET ?? 'false') === 'true';
    if (skipGet && req.method.toUpperCase() === 'GET') {
      return next.handle();
    }

    // 跳过对日志接口自身的记录，避免自引用噪声
    if (path.startsWith('/api/logs')) {
      return next.handle();
    }

    // 跳过存活探针：外部定时器每 5-10 分钟 ping 一次，写库既污染审计日志
    // 也违背 health 端点「零依赖、不碰数据库」的保活语义
    if (path.startsWith('/api/health')) {
      return next.handle();
    }

    const start = Date.now();
    const userId = (req.user as { id?: string } | undefined)?.id ?? null;
    // 行级 ip 统一取 req.ip（trust proxy 3 解析后的客户端 IP），与限流同口径；
    // 不要取 XFF[0]——最左条目由客户端自行写入，可伪造，审计记录不可信。
    const ip = req.ip || null;
    const userAgent = (req.headers['user-agent'] as string) ?? null;

    // 响应完成后异步写日志（不阻塞响应）
    res.on('finish', () => {
      // 限流 429 不记 api 日志（契约 v1.14.1）：被 AuthThrottlerGuard 拒绝的请求
      // 属预期拦截，逐条记录等于为刷量流量开放新的刷库通道（与 error 日志的
      // TOO_MANY_REQUESTS 排除口径一致）
      if (res.statusCode === 429) {
        return;
      }
      const durationMs = Date.now() - start;
      void this.logsService.recordApi({
        method: req.method,
        path,
        status: res.statusCode,
        durationMs,
        userId,
        ip,
        userAgent,
      });
    });

    return next.handle();
  }
}
