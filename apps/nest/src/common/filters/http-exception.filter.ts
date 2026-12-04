import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { db } from '@/db/client';
import { logs } from '@/db/schema';

/**
 * 全局异常过滤器。
 * 统一输出 { code, message } 结构（与 openapi.yaml Error schema 一致）。
 *
 * - HttpException：取 HTTP 状态码，message 透传；若 exception 携带业务 code 则优先使用。
 * - 校验异常（class-validator）：400，code = VALIDATION_ERROR。
 * - 其余未捕获异常：500，code = INTERNAL_ERROR。
 *
 * 同时：除预期拦截外，异常（status >= 400）best-effort 写入 logs（type=error），
 * 用于审计与排查；写入失败不影响响应。
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = '服务器内部错误';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();

      if (typeof res === 'string') {
        message = res;
      } else if (typeof res === 'object' && res !== null) {
        const r = res as Record<string, unknown>;
        // 业务 code 优先（如 { code: 'USER_NOT_FOUND', message: '...' }）
        if (typeof r.code === 'string') {
          code = r.code;
        }
        if (typeof r.message === 'string') {
          message = r.message;
        } else if (Array.isArray(r.message) && r.message.length > 0) {
          // class-validator 返回字符串数组
          message = (r.message as unknown[]).join('; ');
        }
      }

      // 校验异常：class-validator 与框架管道（如 ParseArrayPipe）抛出的
      // BadRequestException 统一使用 VALIDATION_ERROR；已有业务 code 时保留。
      const resObj = res as Record<string, unknown>;
      if (
        status === HttpStatus.BAD_REQUEST &&
        (code === 'INTERNAL_ERROR' ||
          Array.isArray(resObj.message) ||
          'validationErrors' in resObj)
      ) {
        code = 'VALIDATION_ERROR';
      }

      // 资源不存在：统一 code 为 NOT_FOUND（契约 404 通用码）
      if (status === HttpStatus.NOT_FOUND) {
        code = code === 'INTERNAL_ERROR' ? 'NOT_FOUND' : code;
      }

      // 未认证/令牌无效：统一 code 为 UNAUTHORIZED（契约 401 通用码）
      if (status === HttpStatus.UNAUTHORIZED) {
        code = code === 'INTERNAL_ERROR' ? 'UNAUTHORIZED' : code;
        if (message === 'Unauthorized') {
          message = '未登录或 token 无效';
        }
      }
    }

    // 记录未捕获的服务端异常堆栈，便于排查
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `[${code}] ${message}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    // best-effort：写入 error 日志（type=error）
    this.recordErrorLog(request, status, code, message, exception);

    response.status(status).json({ code, message });
  }

  private recordErrorLog(
    request: Request,
    status: number,
    code: string,
    message: string,
    exception: unknown,
  ) {
    // 演示只读拦截不落 error 日志（契约 v1.10.0）：访客误触写操作属预期交互，
    // 若逐条记录会在演示站持续刷库
    // auth 限流 429 不落 error 日志（契约 v1.14.1）：同理由——被限流拒绝的请求
    // 属预期拦截，逐条记录等于为刷量流量开放新的刷库通道（防线在 AuthThrottlerGuard）。
    // 未携带 Authorization 的 401 同为预期鉴权门槛，不落库；携带无效令牌的 401 仍保留，
    // 便于排查凭据滥用与令牌异常。
    const isUnauthenticated401 =
      status === HttpStatus.UNAUTHORIZED && !request.headers.authorization;
    if (
      code === 'DEMO_READONLY' ||
      code === 'TOO_MANY_REQUESTS' ||
      isUnauthenticated401
    ) {
      return;
    }

    try {
      const ip =
        (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        request.ip ||
        null;
      const userAgent = (request.headers['user-agent'] as string) ?? null;
      const userId = (request.user as { id?: string } | undefined)?.id ?? null;
      void db
        .insert(logs)
        .values({
          type: 'error',
          action: `error.${status}`,
          userId,
          ip,
          userAgent,
          detail: {
            code,
            message,
            path: request.originalUrl ?? request.url,
            method: request.method,
            // trust proxy 解析后的客户端 IP 本体（区别于行级 ip 取 XFF[0]）：
            // 排查限流（AuthThrottlerGuard 按 req.ip 分桶）是否命中预期 IP 的唯一取证位；
            // xff / reqIps 记录原始转发链与 trust 解析中间值，用于核实代理跳数配置
            clientIp: request.ip,
            xff: request.headers['x-forwarded-for'],
            reqIps: request.ips,
            stack: exception instanceof Error ? exception.message : String(exception),
          },
        })
        .catch(() => undefined);
    } catch {
      /* best-effort，忽略 */
    }
  }
}
