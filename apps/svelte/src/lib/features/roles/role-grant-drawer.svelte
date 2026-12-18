<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { toast } from 'svelte-sonner';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import type { MenuNode, PermissionItem, RoleMenuGrant } from '#lib/api-types.js';
	import { Alert } from '#lib/components/ui/alert/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import { MENUS_TREE_QUERY_KEY, fetchManageMenuTree } from '#lib/features/menus/menu-api.js';
	import {
		fetchRoleMenus,
		getRoleErrorMessage,
		roleMenusQueryKey,
		updateRoleMenus
	} from './role-api.js';
	import { usePermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { SUPER_ADMIN_ROLE_CODE } from '#lib/constants.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import MenuIcon from '#lib/components/menu-icon.svelte';
	import { t } from '#lib/i18n/index.js';
	import { queryClient } from '#lib/query-client.js';
	import { cn } from '#lib/utils.js';

	type CheckState = 'checked' | 'indeterminate' | 'unchecked';

	type FlatRow =
		| {
				kind: 'node';
				node: MenuNode;
				depth: number;
				state: CheckState;
				expandable: boolean;
				expanded: boolean;
				leafItems: PermissionItem[];
		  }
		| {
				kind: 'perm';
				node: MenuNode;
				item: PermissionItem;
				depth: number;
				checked: boolean;
		  };

	/**
	 * 角色授权抽屉（对齐 React 端 RoleGrantDrawer，Antd Tree 勾选语义）：
	 * 权限位视为叶子菜单的子节点，状态由子节点推导；勾选/取消级联整棵子树；
	 * 保存 = PUT 全量替换 role_menus（只含选中节点及其位）。
	 */
	let {
		open = $bindable(false),
		role,
		onSaved
	}: {
		open?: boolean;
		role: { id: string; name: string; code: string } | null;
		onSaved: () => void;
	} = $props();

	const permissionsQuery = usePermissions();
	const permissionItems = $derived<PermissionItem[]>(permissionsQuery.data ?? []);

	const menusQueryOptions = toStore(() => ({
		queryKey: [...MENUS_TREE_QUERY_KEY, ''],
		queryFn: () => fetchManageMenuTree(),
		staleTime: 0,
		enabled: open
	}));
	const menusQuery = createQuery(menusQueryOptions);
	const menusState = fromStore(menusQuery);
	const menuTree = $derived<MenuNode[]>(menusState.current.data ?? []);

	const roleMenusOptions = toStore(() => ({
		queryKey: roleMenusQueryKey(role?.id ?? ''),
		queryFn: () => fetchRoleMenus(role?.id ?? ''),
		enabled: Boolean(role) && open
	}));
	const roleMenusQuery = createQuery(roleMenusOptions);
	const roleMenusState = fromStore(roleMenusQuery);

	const initialAuth = $derived.by<Record<string, string>>(() => {
		const next: Record<string, string> = {};

		for (const item of roleMenusState.current.data?.menus ?? []) {
			next[item.menuId] = item.permissions;
		}

		return next;
	});

	let visibleOverrides = $state<Record<string, boolean>>({});
	let bitsOverrides = $state<Record<string, string>>({});
	let expanded = $state<Record<string, boolean>>({});
	let saving = $state(false);

	const isProtected = $derived(role?.code === SUPER_ADMIN_ROLE_CODE);
	const loading = $derived(menusState.current.isLoading || roleMenusState.current.isLoading);
	const isError = $derived(menusState.current.isError || roleMenusState.current.isError);

	$effect(() => {
		if (open) {
			visibleOverrides = {};
			bitsOverrides = {};
			expanded = {};
		}
	});

	function isExpanded(menuId: string): boolean {
		return expanded[menuId] ?? true;
	}

	function toggleExpanded(menuId: string) {
		expanded = { ...expanded, [menuId]: !(expanded[menuId] ?? true) };
	}

	function isVisible(menuId: string): boolean {
		return visibleOverrides[menuId] ?? initialAuth[menuId] !== undefined;
	}

	function getBits(menuId: string): string {
		return bitsOverrides[menuId] ?? initialAuth[menuId] ?? '0';
	}

	function declaredItems(node: MenuNode): PermissionItem[] {
		let declared: bigint;

		try {
			declared = BigInt(node.permissions || '0');
		} catch {
			return [];
		}
		if (declared === 0n) return [];

		return permissionItems.filter((item) => {
			const bits = BigInt(item.bits);

			return bits !== 0n && (declared & bits) === bits;
		});
	}

	function isNodeSelected(node: MenuNode): boolean {
		const children = node.children ?? [];
		const items = children.length === 0 ? declaredItems(node) : [];

		if (items.length > 0) {
			const current = BigInt(getBits(node.id) || '0');

			return items.some((item) => (current & BigInt(item.bits)) === BigInt(item.bits));
		}

		return isVisible(node.id);
	}

	function setSubtreeChecked(node: MenuNode, checked: boolean) {
		const nextVisible = { ...visibleOverrides };
		const nextBits = { ...bitsOverrides };

		const walk = (n: MenuNode) => {
			nextVisible[n.id] = checked;
			if (declaredItems(n).length > 0) {
				nextBits[n.id] = checked ? n.permissions || '0' : '0';
			}
			for (const child of n.children ?? []) walk(child);
		};

		walk(node);
		visibleOverrides = nextVisible;
		bitsOverrides = nextBits;
	}

	const checkStateMap = $derived.by<Record<string, CheckState>>(() => {
		const map: Record<string, CheckState> = {};

		const compute = (node: MenuNode): CheckState => {
			const children = node.children ?? [];
			const items = children.length === 0 ? declaredItems(node) : [];
			let state: CheckState;

			if (children.length === 0 && items.length === 0) {
				state = isVisible(node.id) ? 'checked' : 'unchecked';
			} else {
				const states: CheckState[] = children.map(compute);

				if (items.length > 0) {
					const current = BigInt(getBits(node.id) || '0');

					for (const item of items) {
						states.push(
							(current & BigInt(item.bits)) === BigInt(item.bits) ? 'checked' : 'unchecked'
						);
					}
				}

				state = states.every((s) => s === 'checked')
					? 'checked'
					: states.some((s) => s !== 'unchecked')
						? 'indeterminate'
						: 'unchecked';
			}

			map[node.id] = state;

			return state;
		};

		for (const root of menuTree) compute(root);

		return map;
	});

	function toggleMaster(node: MenuNode) {
		setSubtreeChecked(node, (checkStateMap[node.id] ?? 'unchecked') !== 'checked');
	}

	function toggleBit(node: MenuNode, item: PermissionItem, selected: boolean) {
		const leafItems = declaredItems(node);
		const base = BigInt(getBits(node.id) || '0');
		const itemBits = BigInt(item.bits);
		const next = selected ? base | itemBits : base & ~itemBits;

		bitsOverrides = { ...bitsOverrides, [node.id]: next.toString() };
		const anyLeft =
			selected ||
			leafItems.some(
				(it) => it.value !== item.value && (next & BigInt(it.bits)) === BigInt(it.bits)
			);

		visibleOverrides = { ...visibleOverrides, [node.id]: anyLeft };
	}

	const selectedCount = $derived.by(() => {
		let count = 0;
		const walk = (nodes: MenuNode[]) => {
			for (const node of nodes) {
				if (isNodeSelected(node)) count += 1;
				walk(node.children ?? []);
			}
		};

		walk(menuTree);

		return count;
	});

	const totalNodes = $derived.by(() => {
		const count = (nodes: MenuNode[]): number =>
			nodes.reduce((acc, node) => acc + 1 + count(node.children ?? []), 0);

		return count(menuTree);
	});

	const flatRows = $derived.by<FlatRow[]>(() => {
		const rows: FlatRow[] = [];

		const walk = (nodes: MenuNode[], depth: number) => {
			for (const node of nodes) {
				const children = node.children ?? [];
				const hasChildren = children.length > 0;
				const leafItems = hasChildren ? [] : declaredItems(node);
				const expandable = hasChildren || leafItems.length > 0;
				const expandedNow = isExpanded(node.id);

				rows.push({
					kind: 'node',
					node,
					depth,
					state: checkStateMap[node.id] ?? 'unchecked',
					expandable,
					expanded: expandedNow,
					leafItems
				});

				if (expandedNow && leafItems.length > 0) {
					const current = BigInt(getBits(node.id) || '0');

					for (const item of leafItems) {
						const itemBits = BigInt(item.bits);

						rows.push({
							kind: 'perm',
							node,
							item,
							depth: depth + 1,
							checked: (current & itemBits) === itemBits
						});
					}
				}

				if (hasChildren && expandedNow) walk(children, depth + 1);
			}
		};

		walk(menuTree, 0);

		return rows;
	});

	function setAllExpanded(value: boolean) {
		const next: Record<string, boolean> = {};
		const walk = (nodes: MenuNode[]) => {
			for (const node of nodes) {
				next[node.id] = value;
				walk(node.children ?? []);
			}
		};

		walk(menuTree);
		expanded = next;
	}

	function getPermissionName(item: PermissionItem): string {
		const permKey = `features.permissions.items.${item.value}`;
		const permName = t(permKey);

		return permName === permKey ? item.label : permName;
	}

	function handleSave() {
		if (!role || saving) return;

		const menus: RoleMenuGrant[] = [];
		const walk = (nodes: MenuNode[]) => {
			for (const node of nodes) {
				if (isNodeSelected(node)) {
					menus.push({ menuId: node.id, permissions: getBits(node.id) });
				}
				walk(node.children ?? []);
			}
		};

		walk(menuTree);
		saving = true;

		const promise = (async () => {
			await updateRoleMenus(role.id, menus);
			void queryClient.invalidateQueries({ queryKey: roleMenusQueryKey(role.id), exact: true });
			onSaved();
			toast.success(t('features.roles.grant.saveSuccess'));
			open = false;
		})();

		void promise.then(
			() => {
				saving = false;
			},
			(error: unknown) => {
				saving = false;
				toast.error(getRoleErrorMessage(error));
			}
		);
	}
</script>

<Sheet.Root bind:open>
	<Sheet.Content
		side="right"
		class="w-152 max-w-[85vw] sm:max-w-none"
		closeLabel={t('common.close')}
	>
		<Sheet.Header>
			<Sheet.Title class="flex items-center gap-2">
				<KeyRound class="size-5 text-muted-foreground" />
				{role ? t('features.roles.grant.title', { name: role.name }) : ''}
			</Sheet.Title>
			<p class="text-xs text-muted-foreground">
				{t('features.roles.grant.hint', { selected: selectedCount, total: totalNodes })}
			</p>
		</Sheet.Header>

		<ScrollArea.Root class="min-h-0 flex-1">
			<div class="flex flex-col gap-3 px-4 pb-2">
				{#if isProtected}
					<Alert>
						<div class="flex flex-col gap-0.5">
							<p class="text-sm font-medium">{t('features.roles.grant.protectedTitle')}</p>
							<p class="text-sm text-muted-foreground">{t('features.roles.grant.protected')}</p>
						</div>
					</Alert>
				{/if}

				{#if loading}
					<div class="flex flex-col gap-2 py-1">
						{#each [0, 1, 1, 2, 2, 2, 1, 2] as indent, index (index)}
							<div
								class="flex items-center gap-2.5 py-1"
								style={`padding-inline-start: ${indent * 20}px`}
							>
								<Skeleton class="size-4 rounded-md" />
								<Skeleton class="h-3.5 rounded-md" style={`width: ${88 - indent * 12}px`} />
							</div>
						{/each}
					</div>
				{:else if isError}
					<ErrorContent
						title={t('features.roles.grant.loadError')}
						description={getRoleErrorMessage(
							menusState.current.error ?? roleMenusState.current.error
						)}
						action={retryAction}
					/>
				{:else if menuTree.length === 0}
					<EmptyContent title={t('features.roles.grant.noMenus')} />
				{:else}
					<div class="flex flex-col">
						{#each flatRows as row (row.kind === 'node' ? row.node.id : `${row.node.id}:${row.item.value}`)}
							{#if row.kind === 'node'}
								{@const name = getMenuLabel(row.node, t)}
								<div
									class="flex items-center gap-2.5 py-1.5"
									style={`padding-inline-start: ${row.depth * 20}px`}
								>
									{#if row.expandable}
										<Button
											variant="ghost"
											size="icon-xs"
											class="size-6 shrink-0"
											aria-label={t(
												row.expanded
													? 'features.roles.grant.collapse'
													: 'features.roles.grant.expand',
												{ name }
											)}
											onclick={() => toggleExpanded(row.node.id)}
										>
											<ChevronRight
												class={cn('size-3.5 transition-transform', row.expanded && 'rotate-90')}
											/>
										</Button>
									{:else}
										<span aria-hidden="true" class="size-6 shrink-0"></span>
									{/if}
									<Checkbox
										aria-label={t('features.roles.grant.visibleOf', { name })}
										checked={row.state === 'checked'}
										indeterminate={row.state === 'indeterminate'}
										onCheckedChange={() => toggleMaster(row.node)}
									/>
									{#if row.node.icon}
										<MenuIcon name={row.node.icon} class="size-4 shrink-0 text-muted-foreground" />
									{/if}
									<span class="shrink-0 text-sm font-medium">{name}</span>
									{#if !row.node.enabled}
										<span class="shrink-0 text-xs text-muted-foreground">
											({t('features.roles.grant.disabledTag')})
										</span>
									{/if}
								</div>
							{:else}
								<div
									class="flex items-center gap-2.5 py-1"
									style={`padding-inline-start: ${row.depth * 20}px`}
								>
									<span aria-hidden="true" class="size-6 shrink-0"></span>
									<Checkbox
										checked={row.checked}
										onCheckedChange={(checked: boolean) => toggleBit(row.node, row.item, checked)}
									/>
									{#if row.item.icon}
										<MenuIcon name={row.item.icon} class="size-3.5 text-muted-foreground" />
									{/if}
									<span class="text-xs text-muted-foreground">
										{getPermissionName(row.item)}
									</span>
								</div>
							{/if}
						{/each}
					</div>
				{/if}
			</div>
		</ScrollArea.Root>

		<Sheet.Footer class="flex-row flex-wrap items-center justify-between gap-2">
			<div class="flex items-center gap-2">
				<Button
					size="sm"
					variant="outline"
					disabled={loading || menuTree.length === 0}
					onclick={() => setAllExpanded(false)}
				>
					{t('features.roles.grant.collapseAll')}
				</Button>
				<Button
					size="sm"
					variant="outline"
					disabled={loading || menuTree.length === 0}
					onclick={() => setAllExpanded(true)}
				>
					{t('features.roles.grant.expandAll')}
				</Button>
			</div>
			<div class="flex items-center gap-2">
				<Button variant="outline" disabled={saving} onclick={() => (open = false)}>
					{t('common.cancel')}
				</Button>
				<Button disabled={loading || isProtected || saving} onclick={handleSave}>
					{#if saving}
						<Spinner data-icon="inline-start" />
						{t('features.roles.grant.saving')}
					{:else}
						{t('features.roles.grant.save')}
					{/if}
				</Button>
			</div>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>

{#snippet retryAction()}
	<Button
		size="sm"
		variant="outline"
		onclick={() => {
			if (menusState.current.isError) void menusState.current.refetch();
			if (roleMenusState.current.isError) void roleMenusState.current.refetch();
		}}
	>
		<RotateCcw data-icon="inline-start" />
		{t('common.retry')}
	</Button>
{/snippet}
