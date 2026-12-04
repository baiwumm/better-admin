import { Permissions } from '../lib/permissions'
import { requireAuthUser } from '../lib/route-auth'
import { createMenu } from '../lib/menus-service'
import { ServerApiError } from '../lib/http'
import { jsonOk, handleRouteError } from '../lib/route-helpers'
import {
  findInvalidBooleanField,
  isNonNegativeInteger
} from '../lib/validation'

/** POST /api/menus（契约，ADD 位）— 创建顶级/指定父级菜单。 */
export default defineEventHandler(async (event) => {
  try {
    const operator = await requireAuthUser(event, Permissions.ADD)

    let body: Record<string, unknown>

    try {
      body = await readBody(event)
    } catch {
      throw new ServerApiError(400, 'VALIDATION_ERROR', '请求体不是合法 JSON')
    }

    if (
      typeof body?.label !== 'string'
      || body.label.trim().length === 0
      || typeof body?.icon !== 'string'
      || body.icon.trim().length === 0
    ) {
      throw new ServerApiError(400, 'VALIDATION_ERROR', 'label 与 icon 为必填')
    }
    const invalidBoolean = findInvalidBooleanField(body, [
      'keepAlive',
      'hideInMenu',
      'enabled',
      'defaultOpen'
    ])
    if (invalidBoolean) {
      throw new ServerApiError(400, 'VALIDATION_ERROR', `${invalidBoolean} 必须为布尔值`)
    }

    if (body.sort !== undefined && !isNonNegativeInteger(body.sort)) {
      throw new ServerApiError(400, 'VALIDATION_ERROR', 'sort 必须为非负整数')
    }

    const node = await createMenu(
      {
        label: body.label.trim(),
        i18nKey:
          body.i18nKey === undefined
            ? undefined
            : typeof body.i18nKey === 'string' && body.i18nKey.length > 0
              ? body.i18nKey
              : null,
        icon: body.icon.trim(),
        to: typeof body.to === 'string' && body.to.length > 0 ? body.to : null,
        parentId:
          typeof body.parentId === 'string' && body.parentId.length > 0
            ? body.parentId
            : null,
        sort: typeof body.sort === 'number' ? body.sort : undefined,
        keepAlive: body.keepAlive as boolean | undefined,
        hideInMenu: body.hideInMenu as boolean | undefined,
        enabled: body.enabled as boolean | undefined,
        defaultOpen: body.defaultOpen as boolean | undefined,
        permissions:
          typeof body.permissions === 'string' ? body.permissions : '0'
      },
      operator.id
    )

    return jsonOk(node)
  } catch (error) {
    return handleRouteError(event, error, { path: '/api/menus', method: 'POST' })
  }
})
