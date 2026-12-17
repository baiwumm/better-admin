<script lang="ts">
	import type { Log } from '#lib/api-types.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import UserInfo from '#lib/components/user-info.svelte';
	import { logOperator } from './log-api.js';
	import { logTypeColor } from './log-type.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { cn } from '#lib/utils.js';

	/** 日志详情抽屉：展示单条日志完整字段（列表/详情同构，无独立加载态）。 */
	let {
		open = $bindable(false),
		log,
		typeLabel
	}: {
		open?: boolean;
		log: Log | null;
		typeLabel: string;
	} = $props();
</script>

<Sheet.Root bind:open>
	<Sheet.Content
		side="right"
		class="w-104 max-w-[85vw] sm:max-w-none"
		closeLabel={t('common.close')}
	>
		{#if log}
			<Sheet.Header>
				<Sheet.Title class="flex items-center gap-2">
					{t('features.logs.detail.title')}
				</Sheet.Title>
			</Sheet.Header>
			<ScrollArea.Root class="min-h-0 flex-1">
				<div class="flex flex-col gap-4 px-4 pb-2">
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('features.logs.column.type')}</span>
						<div>
							<Badge variant={logTypeColor(log.type)}>{typeLabel}</Badge>
						</div>
					</div>
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('features.logs.column.operator')}</span>
						<UserInfo user={logOperator(log)} />
					</div>
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('features.logs.column.action')}</span>
						<p class="text-sm break-all">{log.action}</p>
					</div>
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('features.logs.column.ip')}</span>
						<p class="text-sm text-muted-foreground">{log.ip ?? '—'}</p>
					</div>
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('features.logs.detail.userAgent')}</span>
						<p class="text-xs break-all text-muted-foreground">{log.userAgent ?? '—'}</p>
					</div>
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('common.column.createdAt')}</span>
						<p class="text-sm">{formatDateTime(log.createdAt, languageStore.language)}</p>
					</div>
					<div class="flex flex-col gap-1">
						<span class="text-xs text-muted-foreground">{t('features.logs.detail.extra')}</span>
						{#if log.detail == null}
							<p class="text-sm text-muted-foreground">—</p>
						{:else}
							<pre
								class={cn(
									'overflow-x-auto rounded-md bg-muted p-3 text-xs leading-relaxed'
								)}>{JSON.stringify(log.detail, null, 2)}</pre>
						{/if}
					</div>
				</div>
			</ScrollArea.Root>
			<Sheet.Footer>
				<Button variant="outline" class="w-full" onclick={() => (open = false)}>
					{t('common.close')}
				</Button>
			</Sheet.Footer>
		{:else}
			<Sheet.Header>
				<Sheet.Title>{t('features.logs.detail.title')}</Sheet.Title>
			</Sheet.Header>
		{/if}
	</Sheet.Content>
</Sheet.Root>
