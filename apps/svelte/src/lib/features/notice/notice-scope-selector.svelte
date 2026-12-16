<script lang="ts">
	import type { DeptTreeNode, NoticeScopeType } from '#lib/api-types.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { t } from '#lib/i18n/index.js';
	import ScopePicker from './scope-picker.svelte';
	import type { ScopeOption, ScopePaging } from './scope-types.js';

	/**
	 * 公告发布范围选择器（对齐 React 端 NoticeScopeSelector，契约 v1.7.0 三粒度并集）：
	 * Tabs 三页签——组织（「└ 」前缀层级多选）/ 岗位（多选）/ 人员（多选），
	 * 受控值三类目标分别维护（切换页签不丢已选）。
	 *
	 * - 停用组织/岗位禁选；
	 * - 岗位/人员候选为分页加载（postsPaging / usersPaging 由调用方提供
	 *   分页状态，下拉底部「加载更多」继续拉取）。
	 */
	let {
		deptIds,
		postIds,
		userIds,
		onDeptIdsChange,
		onPostIdsChange,
		onUserIdsChange,
		tree,
		posts,
		postsPaging,
		users,
		usersLoading,
		usersPaging,
		isError = false
	}: {
		/** 三类目标分别受控（并集语义，提交时合成 NoticeScope[]） */
		deptIds: string[];
		postIds: string[];
		userIds: string[];
		onDeptIdsChange: (ids: string[]) => void;
		onPostIdsChange: (ids: string[]) => void;
		onUserIdsChange: (ids: string[]) => void;
		tree: DeptTreeNode[];
		posts: { id: string; name: string; deptPath: string; status: string }[];
		postsPaging: ScopePaging;
		users: {
			id: string;
			username: string;
			displayName: string;
			avatar: string | null;
		}[];
		usersLoading: boolean;
		usersPaging: ScopePaging;
		isError?: boolean;
	} = $props();

	let tab = $state<NoticeScopeType>('dept');

	// 组织平铺选项（「└ 」前缀表达层级，有编码以「名称(编码)」展示，有负责人带小头像；停用禁选）
	const deptOptions = $derived.by<ScopeOption[]>(() => {
		const options: ScopeOption[] = [];

		const walk = (nodes: DeptTreeNode[], level: number): void => {
			for (const node of nodes) {
				const prefix = '　'.repeat(level) + (level > 0 ? '└ ' : '');
				const label = node.code ? `${node.name}(${node.code})` : node.name;

				options.push({
					id: node.id,
					label: prefix + label,
					disabled: node.status !== 'enabled',
					avatar: node.leaderName
						? { src: node.leaderAvatar ?? undefined, alt: node.leaderName }
						: null
				});
				walk(node.children, level + 1);
			}
		};

		walk(tree, 0);

		return options;
	});

	const postOptions = $derived<ScopeOption[]>(
		posts.map((post) => ({
			id: post.id,
			label: post.name,
			sublabel: post.deptPath,
			disabled: post.status !== 'enabled'
		}))
	);

	const userOptions = $derived<ScopeOption[]>(
		users.map((user) => ({
			id: user.id,
			label: user.displayName || user.username,
			avatar: user.avatar ? { src: user.avatar, alt: user.displayName || user.username } : null
		}))
	);

	const selectedSummary = $derived.by(() => {
		const parts: string[] = [];

		if (deptIds.length) parts.push(t('features.notices.scope.depts', { count: deptIds.length }));
		if (postIds.length) parts.push(t('features.notices.scope.posts', { count: postIds.length }));
		if (userIds.length) parts.push(t('features.notices.scope.users', { count: userIds.length }));

		return parts.length ? parts.join('、') : t('features.notices.scope.none');
	});
</script>

<div class="flex flex-col gap-2">
	<Tabs.Root bind:value={tab} class="gap-2">
		<Tabs.List aria-label={t('features.notices.form.scope')}>
			<Tabs.Trigger value="dept">{t('features.notices.scope.tabDept')}</Tabs.Trigger>
			<Tabs.Trigger value="post">{t('features.notices.scope.tabPost')}</Tabs.Trigger>
			<Tabs.Trigger value="user">{t('features.notices.scope.tabUser')}</Tabs.Trigger>
		</Tabs.List>
		<Tabs.Content value="dept">
			<ScopePicker
				options={deptOptions}
				selected={deptIds}
				onChange={onDeptIdsChange}
				placeholder={t('features.notices.scope.deptPlaceholder')}
				ariaLabel={t('features.notices.scope.tabDept')}
			/>
		</Tabs.Content>
		<Tabs.Content value="post">
			<ScopePicker
				options={postOptions}
				selected={postIds}
				onChange={onPostIdsChange}
				placeholder={t('features.notices.scope.postPlaceholder')}
				ariaLabel={t('features.notices.scope.tabPost')}
				hasMore={postsPaging.hasMore}
				loadingMore={postsPaging.loading}
				onLoadMore={postsPaging.loadMore}
			/>
		</Tabs.Content>
		<Tabs.Content value="user">
			<ScopePicker
				options={userOptions}
				selected={userIds}
				onChange={onUserIdsChange}
				placeholder={usersLoading
					? t('features.notices.scope.usersLoading')
					: t('features.notices.scope.userPlaceholder')}
				ariaLabel={t('features.notices.scope.tabUser')}
				loading={usersLoading}
				hasMore={usersPaging.hasMore}
				loadingMore={usersPaging.loading}
				onLoadMore={usersPaging.loadMore}
			/>
		</Tabs.Content>
	</Tabs.Root>

	{#if isError}
		<p class="text-sm text-destructive">{t('features.notices.form.scopeRequired')}</p>
	{:else}
		<p class="text-xs text-muted-foreground">{selectedSummary}</p>
	{/if}
</div>
