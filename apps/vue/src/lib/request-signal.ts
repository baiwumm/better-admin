export const REQUEST_TIMEOUT_MS = 30_000;

/** 合并调用方取消信号与业务请求超时；任一触发即中止请求。 */
export function createRequestSignal(
  signal?: AbortSignal | null,
  timeoutMs = REQUEST_TIMEOUT_MS,
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);

  return signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
}
