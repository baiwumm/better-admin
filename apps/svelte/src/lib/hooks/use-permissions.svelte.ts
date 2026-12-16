import { createQuery } from '@tanstack/svelte-query';
import { page } from '$app/state';
import { getInstancePathname } from '#lib/route-context.js';
import { fromStore } from 'svelte/store';

import type { PermissionItem } from '#lib/api-types.js';
import { fetchApi } from '#lib/api-client.js';
import { useMenus } from '#lib/hooks/use-menus.js';
import { flattenLeafMenus } from '#lib/menu-utils.js';
import { hasPermission } from '#lib/permission.js';

/* ---------------------------------------------------------------------------
 * 权限点数据源
 * ------------------------------------------------------------------------- */

/** 权限点数据（GET /permissions 唯一下发，前端不硬编码位掩码）。 */
const PERMISSIONS_QUERY_KEY = ['permissions'] as const;

function fetchPermissions() {
	return fetchApi<PermissionItem[]>('/permissions');
}

/** 权限点列表缓存（长 staleTime：权限点枚举为编译期固定值，会话内基本不变）。 */
export function usePermissions() {
	const query = createQuery({
		queryKey: PERMISSIONS_QUERY_KEY,
		queryFn: fetchPermissions,
		staleTime: 5 * 60_000
	});
	const result = fromStore(query);

	return {
		get data(): PermissionItem[] | undefined {
			return result.current.data;
		},
		get isLoading() {
			return result.current.isLoading;
		},
		get isError() {
			return result.current.isError;
		},
		get error() {
			return result.current.error;
		},
		refetch: () => result.current.refetch()
	};
}

/* ---------------------------------------------------------------------------
 * 当前菜单权限位
 * ------------------------------------------------------------------------- */

export interface MenuPermissions {
	readonly canSearch: boolean;
	readonly canAdd: boolean;
	readonly canEdit: boolean;
	readonly canDelete: boolean;
	readonly canBatchDelete: boolean;
	readonly canAddChild: boolean;
	readonly canReset: boolean;
	readonly canResetPassword: boolean;
	readonly canGrant: boolean;
	readonly canExport: boolean;
}

/**
 * 当前路由对应菜单的常用权限判断（对齐 React 端 useMenuPermissions）：
 * 使用当前菜单的 userPermissions（精确到菜单），位掩码从 /permissions 动态获取。
 */
export function useMenuPermissions(): MenuPermissions {
	const menusQuery = fromStore(useMenus());
	const permissionsQuery = usePermissions();
	// 保活实例使用 mount() 时注入的自身 pathname；普通渲染回退到全局 page
	const instancePathname = getInstancePathname();

	const currentMenuPermissions = $derived.by<string | null>(() => {
		const menuTree = menusQuery.current.data;

		if (!menuTree) return null;

		const pathname = instancePathname ?? page.url.pathname;
		const currentMenu = flattenLeafMenus(menuTree).find((m) => m.to === pathname);

		return currentMenu?.userPermissions ?? null;
	});

	const bitsMap = $derived.by<Record<string, bigint>>(() => {
		const map: Record<string, bigint> = {};

		permissionsQuery.data?.forEach((item) => {
			map[item.value] = BigInt(item.bits);
		});

		return map;
	});

	const check = (value: string): boolean => {
		const menuBits = currentMenuPermissions;
		const bits = bitsMap;

		if (!menuBits || Object.keys(bits).length === 0) return false;

		return hasPermission(BigInt(menuBits), bits[value] ?? 0n);
	};

	return {
		get canSearch() {
			return check('SEARCH');
		},
		get canAdd() {
			return check('ADD');
		},
		get canEdit() {
			return check('EDIT');
		},
		get canDelete() {
			return check('DELETE');
		},
		get canBatchDelete() {
			return check('BATCH_DELETE');
		},
		get canAddChild() {
			return check('ADD_CHILD');
		},
		get canReset() {
			return check('RESET');
		},
		get canResetPassword() {
			return check('RESET_PASSWORD');
		},
		get canGrant() {
			return check('GRANT');
		},
		get canExport() {
			return check('EXPORT');
		}
	};
}
