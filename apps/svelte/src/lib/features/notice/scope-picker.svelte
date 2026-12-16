<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import type { ScopeOption } from './scope-types.js';

	/**
	 * 通用多选下拉（Popover + Checkbox 列表 + 本地搜索 + 加载更多）：
	 * shadcn-svelte Select 仅支持单选，公告发布范围的组织/岗位/人员多选由项目级
	 * 组合组件承接（对齐 React 端 NoticeScopeSelector 的多选语义）。
	 */
	let {
		options,
		selected,
		onChange,
		placeholder,
		ariaLabel,
		hasMore = false,
		loadingMore = false,
		onLoadMore,
		loading = false,
		class: className
	}: {
		options: ScopeOption[];
		selected: string[];
		onChange: (ids: string[]) => void;
		placeholder: string;
		ariaLabel: string;
		hasMore?: boolean;
		loadingMore?: boolean;
		onLoadMore?: () => void;
		loading?: boolean;
		class?: string;
	} = $props();

	let open = $state(false);
	let query = $state('');

	const filtered = $derived.by(() => {
		const q = query.trim().toLowerCase();

		if (!q) return options;

		return options.filter(
			(option) =>
				option.label.toLowerCase().includes(q) ||
				(option.sublabel?.toLowerCase().includes(q) ?? false)
		);
	});

	const summary = $derived(
		selected.length > 0 ? t('common.datatable.selected', { count: selected.length }) : placeholder
	);

	function toggle(id: string, checked: boolean) {
		if (checked) {
			if (selected.includes(id)) return;
			onChange([...selected, id]);
		} else {
			onChange(selected.filter((item) => item !== id));
		}
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<button
				{...props}
				type="button"
				aria-label={ariaLabel}
				disabled={loading}
				class={cn(
					'flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
					className
				)}
			>
				<span class={cn('truncate', selected.length === 0 && 'text-muted-foreground')}>
					{summary}
				</span>
				<ChevronDown class="size-4 shrink-0 opacity-60" />
			</button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content align="start" class="w-80 p-2">
		<div class="flex flex-col gap-2">
			<Input
				class="h-8"
				aria-label={t('common.datatable.searchLabel')}
				placeholder={t('common.datatable.searchLabel')}
				spellcheck={false}
				bind:value={query}
			/>
			<div class="flex max-h-64 flex-col gap-0.5 overflow-y-auto">
				{#each filtered as option (option.id)}
					<div
						class={cn(
							'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm',
							option.disabled ? 'opacity-50' : 'hover:bg-muted'
						)}
					>
						<Checkbox
							checked={selected.includes(option.id)}
							disabled={option.disabled}
							aria-label={option.label}
							onCheckedChange={(checked: boolean) => toggle(option.id, checked)}
						/>
						{#if option.avatar}
							{#key option.avatar.src ?? 'fallback'}
								<Avatar.Root size="sm" class="shrink-0">
									{#if option.avatar.src}
										<Avatar.Image alt={option.avatar.alt} src={option.avatar.src} />
									{/if}
									<Avatar.Fallback>{option.avatar.alt.slice(0, 1)}</Avatar.Fallback>
								</Avatar.Root>
							{/key}
						{/if}
						<span class="flex min-w-0 flex-col">
							<span class="truncate">{option.label}</span>
							{#if option.sublabel}
								<span class="truncate text-xs text-muted-foreground">{option.sublabel}</span>
							{/if}
						</span>
					</div>
				{:else}
					<p class="px-2 py-4 text-center text-xs text-muted-foreground">
						{t('common.datatable.empty')}
					</p>
				{/each}
				{#if hasMore && onLoadMore}
					<Button
						type="button"
						variant="ghost"
						size="sm"
						class="w-full"
						disabled={loadingMore}
						onclick={onLoadMore}
					>
						{#if loadingMore}
							<Spinner class="size-4" />
						{/if}
						{t('features.notices.detail.loadMore')}
					</Button>
				{/if}
			</div>
		</div>
	</Popover.Content>
</Popover.Root>
