<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import type { DirectoryEntry, Post } from '#lib/api-types.js';
	import { fetchPostMembers } from './post-api.js';
	import { getPageItems } from '#lib/components/common/data-table/pagination.js';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** 名单分页大小（pageSize 全站枚举 10/20/30/40/50），与角色关联用户抽屉一致 */
	const MEMBERS_PAGE_SIZE = 20;

	/** 岗位在职人员抽屉（在职人数穿透，GET /org/posts/:id/members，服务端分页）。 */
	let {
		open = $bindable(false),
		post
	}: {
		open?: boolean;
		post: Post | null;
	} = $props();

	let page = $state(1);

	$effect(() => {
		if (!open) page = 1;
	});

	const membersOptions = toStore(() => ({
		queryKey: ['org', 'posts', 'members', post?.id ?? '', page],
		queryFn: () => fetchPostMembers(post?.id ?? '', page, MEMBERS_PAGE_SIZE),
		enabled: Boolean(post) && open,
		placeholderData: keepPreviousData,
		staleTime: 0
	}));
	const membersQuery = createQuery(membersOptions);
	const membersState = fromStore(membersQuery);

	const members = $derived<DirectoryEntry[]>(membersState.current.data?.data ?? []);
	const total = $derived(membersState.current.data?.pagination.total ?? 0);
	const totalPages = $derived(Math.max(1, Math.ceil(total / MEMBERS_PAGE_SIZE)));
</script>

<Sheet.Root bind:open>
	<Sheet.Content side="right" class="w-105 max-w-full sm:max-w-none" closeLabel={t('common.close')}>
		<Sheet.Header>
			<Sheet.Title class="truncate">
				{post
					? t('features.posts.members.title', { name: post.name })
					: t('features.posts.members.titleFallback')}
			</Sheet.Title>
			{#if membersState.current.isSuccess && members.length > 0}
				<p class="text-xs text-muted-foreground">
					{t('features.posts.members.count', { count: total })}
				</p>
			{/if}
		</Sheet.Header>
		<ScrollArea.Root class="min-h-0 flex-1">
			<div class="flex flex-col gap-3 px-4 pb-2">
				{#if membersState.current.isLoading}
					<div class="grid place-items-center py-10">
						<Spinner class="size-6" />
					</div>
				{:else if membersState.current.isError}
					<p class="text-sm text-muted-foreground">{t('features.posts.members.loadFailed')}</p>
				{:else if members.length === 0}
					<p class="py-6 text-center text-sm text-muted-foreground">
						{t('features.posts.members.empty')}
					</p>
				{:else}
					<div
						class={cn(
							'flex flex-col gap-2 transition-opacity',
							membersState.current.isPlaceholderData && 'pointer-events-none opacity-40'
						)}
					>
						{#each members as entry (entry.id)}
							<div class="flex items-center gap-3 rounded-xl border border-border px-3 py-2">
								{#key entry.avatar ?? 'fallback'}
									<Avatar.Root size="sm" class="shrink-0">
										{#if entry.avatar}
											<Avatar.Image alt={entry.displayName} src={entry.avatar} />
										{/if}
										<Avatar.Fallback>{entry.displayName.slice(0, 1)}</Avatar.Fallback>
									</Avatar.Root>
								{/key}
								<div class="min-w-0 flex-1">
									<p class="truncate text-sm font-medium">{entry.displayName}</p>
									<p class="truncate text-xs text-muted-foreground">
										{entry.deptPath ?? entry.username}
									</p>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</div>
		</ScrollArea.Root>
		{#if totalPages > 1}
			<Sheet.Footer>
				<div class="flex items-center justify-center gap-1">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={t('features.myNotices.paginationPrev')}
						disabled={page === 1}
						onclick={() => (page = page - 1)}
					>
						‹
					</Button>
					{#each getPageItems(page, totalPages) as item, index (item === 'ellipsis' ? `e-${index}` : item)}
						{#if item === 'ellipsis'}
							<span class="px-1 text-sm text-muted-foreground">…</span>
						{:else}
							<Button
								variant={item === page ? 'default' : 'ghost'}
								size="icon-sm"
								aria-label={String(item)}
								onclick={() => (page = item)}
							>
								{item}
							</Button>
						{/if}
					{/each}
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={t('features.myNotices.paginationNext')}
						disabled={page === totalPages}
						onclick={() => (page = page + 1)}
					>
						›
					</Button>
				</div>
			</Sheet.Footer>
		{/if}
	</Sheet.Content>
</Sheet.Root>
