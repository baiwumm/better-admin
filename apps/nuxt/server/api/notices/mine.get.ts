import { requireAuthUser } from '../../lib/route-auth'
import { listMyNotices } from '../../lib/notices-service'
import { jsonList, handleRouteError } from '../../lib/route-helpers'
import { ServerApiError } from '../../lib/http'
import { isEnumValue } from '../../lib/validation'

/** GET /api/notices/mine — 我的公告（全员消费端，仅登录态无权限位）。 */
export default defineEventHandler(async (event) => {
  try {
    const user = await requireAuthUser(event)

    const query = getQuery(event)
    const readStatus = query.readStatus

    if (
      readStatus !== undefined
      && !isEnumValue(readStatus, ['all', 'read', 'unread'])
    ) {
      throw new ServerApiError(
        400,
        'VALIDATION_ERROR',
        'readStatus 必须为 all、read 或 unread'
      )
    }

    const result = await listMyNotices(user.id, {
      page: Number(query.page ?? 1),
      pageSize: Number(query.pageSize ?? 10),
      keyword: typeof query.keyword === 'string' ? query.keyword : undefined,
      readStatus
    })

    return jsonList(result.data, result.pagination)
  } catch (error) {
    return handleRouteError(event, error, {
      path: '/api/notices/mine',
      method: 'GET'
    })
  }
})
