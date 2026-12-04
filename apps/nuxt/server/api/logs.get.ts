import { Permissions } from '../lib/permissions'
import { requireAuthUser } from '../lib/route-auth'
import { listLogs } from '../lib/logs-service'
import { jsonList, handleRouteError } from '../lib/route-helpers'
import { ServerApiError } from '../lib/http'
import { isEnumValue } from '../lib/validation'

/**
 * GET /api/logs（SEARCH 位）：分页列表（type 精确筛选；search 匹配 action；createdAt 倒序）。
 */
export default defineEventHandler(async (event) => {
  try {
    await requireAuthUser(event, Permissions.SEARCH)

    const query = getQuery(event)
    const type = query.type

    if (
      type !== undefined
      && !isEnumValue(type, ['operation', 'login', 'api', 'error'])
    ) {
      throw new ServerApiError(
        400,
        'VALIDATION_ERROR',
        'type 必须为 operation、login、api 或 error'
      )
    }

    const result = await listLogs({
      page: Number(query.page ?? 1),
      pageSize: Number(query.pageSize ?? 10),
      search: typeof query.search === 'string' ? query.search : undefined,
      type
    })

    return jsonList(result.data, result.pagination)
  } catch (error) {
    return handleRouteError(event, error, { path: '/api/logs', method: 'GET' })
  }
})
