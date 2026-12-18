<script lang="ts">
	import { untrack } from 'svelte';
	import { cn } from '#lib/utils.js';
	import ContributionGrid from './contribution-grid.svelte';
	import type {
		Contribution,
		ContributionLevel,
		FormatDay,
		FormatHeading,
		RepoContribution,
		ToggleLabels
	} from './github-activity-types.js';
	import { defaultFormatDay, gapFor, weeksFor } from './github-activity-utils.js';

	/**
	 * GitHub 贡献热力图卡片（按 rare-ui `github-activity` 视觉重写，MIT）：热力图 + 仓库榜折叠面板。
	 * 数据只经 props 注入（演示不请求 GitHub API）；面板用 grid-template-rows 展开、图标点击反馈走 motion。
	 */
	let {
		contributions,
		repos = [],
		year = undefined,
		accent = '#39d353',
		cellSize = 11,
		months = 12,
		showMonths = false,
		label = 'Top contributions in:',
		defaultOpen = false,
		formatHeading = (total: number, yearValue: number | null) =>
			`${total} contributions${yearValue ? ` in ${yearValue}` : ''}`,
		formatDay = defaultFormatDay,
		toggleLabels = {
			show: 'Show top repositories',
			hide: 'Hide top repositories'
		},
		class: className
	}: {
		contributions: Contribution[];
		repos?: RepoContribution[];
		year?: number;
		accent?: string | string[];
		cellSize?: number;
		months?: number;
		showMonths?: boolean;
		label?: string;
		defaultOpen?: boolean;
		formatHeading?: FormatHeading;
		formatDay?: FormatDay;
		toggleLabels?: ToggleLabels;
		class?: string;
	} = $props();

	const STACK_LIMIT = 3;
	const MIN_CARD_WIDTH = 320;
	// 卡片两侧 p-4；宽度计算要加回来
	const CARD_PADDING = 32;
	const LEVELS = [0, 1, 2, 3, 4] as const;
	const LEVEL_OPACITY: Record<ContributionLevel, number> = {
		0: 0,
		1: 0.3,
		2: 0.52,
		3: 0.76,
		4: 1
	};

	function toScale(value: string | string[]) {
		if (typeof value === 'string') {
			return LEVELS.map((level) => ({
				backgroundColor: value,
				opacity: LEVEL_OPACITY[level]
			}));
		}

		const colors = value.length > 4 ? value : ['transparent', ...value];

		return LEVELS.map((level) => {
			const color = colors[level] ?? colors.at(-1) ?? 'transparent';

			return { backgroundColor: color, opacity: color === 'transparent' ? 0 : 1 };
		});
	}

	const uid = $props.id();

	let reduceMotion = $state(false);
	$effect(() => {
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => (reduceMotion = media.matches);

		update();
		media.addEventListener?.('change', update);

		return () => media.removeEventListener?.('change', update);
	});

	let openState = $state(untrack(() => defaultOpen));
	const isOpen = $derived(openState);

	function toggle() {
		openState = !openState;
	}

	const scale = $derived(toScale(accent));
	const total = $derived(contributions.reduce((sum, day) => sum + day.count, 0));
	const heading = $derived.by(() => {
		const lastDate = contributions.at(-1)?.date;
		const parsedYear = Number(lastDate?.slice(0, 4));
		const displayYear = year ?? (Number.isFinite(parsedYear) ? parsedYear : null);

		return formatHeading(total, displayYear);
	});

	const width = $derived.by(() => {
		const gap = gapFor(cellSize);
		const columns = Math.min(Math.ceil(contributions.length / 7), weeksFor(months));

		return Math.max(MIN_CARD_WIDTH, columns * (cellSize + gap) - gap + CARD_PADDING);
	});

	const stacked = $derived(repos.slice(0, STACK_LIMIT));
</script>

<div
	class={cn(
		'relative max-w-full overflow-hidden rounded-[28px] bg-card p-4',
		repos.length > 0 && 'pb-19',
		className
	)}
	style={`width: ${width}px;`}
	data-slot="github-activity"
>
	<p class="mb-4 px-1.5 text-base font-medium text-foreground">
		{heading}
	</p>

	<ContributionGrid
		{cellSize}
		{contributions}
		{formatDay}
		label={heading}
		{months}
		{reduceMotion}
		{scale}
		{showMonths}
	/>

	{#if repos.length > 0}
		<div
			id={`${uid}-panel`}
			data-state={isOpen ? 'open' : 'closed'}
			class="absolute inset-x-3 bottom-3 overflow-hidden rounded-[18px] bg-card/90 backdrop-blur-xl"
			data-slot="github-activity-panel"
		>
			<div class="flex items-center justify-between gap-3 px-4 py-3">
				<span class="truncate text-sm text-foreground">{label}</span>

				<div class="flex items-center gap-3">
					{#if !isOpen}
						<div class="flex items-center">
							{#each stacked as repo, index (index)}
								<span
									class="-ml-2 grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[11px] font-medium text-muted-foreground uppercase ring-2 ring-card first:ml-0"
								>
									{#if repo.logo}
										<img src={repo.logo} alt="" class="size-full object-cover" />
									{:else}
										{repo.name.charAt(0)}
									{/if}
								</span>
							{/each}
						</div>
					{/if}

					<button
						aria-controls={`${uid}-panel`}
						aria-expanded={isOpen}
						aria-label={isOpen ? toggleLabels.hide : toggleLabels.show}
						class="grid size-7 shrink-0 place-items-center rounded-full bg-muted"
						type="button"
						onclick={toggle}
					>
						<svg
							class={cn(
								'size-7 text-muted-foreground',
								!reduceMotion &&
									'transition-transform duration-600 ease-[cubic-bezier(0.34,1.4,0.64,1)]'
							)}
							style={`transform: ${isOpen ? 'rotate(180deg)' : 'rotate(0deg)'};`}
							aria-hidden="true"
							fill="none"
							stroke="currentColor"
							stroke-linecap="round"
							stroke-linejoin="round"
							stroke-width="1.5"
							viewBox="0 0 24 24"
						>
							<circle cx="12" cy="12" r="10" />
							<path d="m16 10-4 4-4-4" />
						</svg>
					</button>
				</div>
			</div>

			<!-- grid-template-rows 0fr → 1fr：高度可过渡的展开 / 收起 -->
			<div
				class={cn(
					'grid',
					!reduceMotion &&
						'transition-[grid-template-rows] duration-600 ease-[cubic-bezier(0.34,1.2,0.64,1)]'
				)}
				style={`grid-template-rows: ${isOpen ? '1fr' : '0fr'};`}
			>
				<div class="min-h-0 overflow-hidden">
					<ul
						class={cn(
							'px-0.5 pb-1',
							!reduceMotion && 'transition-[opacity,transform] duration-500 ease-out',
							isOpen ? 'translate-0 opacity-100' : 'translate-x-4 translate-y-4 opacity-0'
						)}
					>
						{#each repos as repo, index (index)}
							<li>
								{#if repo.href}
									<a
										href={repo.href}
										rel="noreferrer"
										target="_blank"
										class="mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted"
									>
										<span
											class="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[11px] font-medium text-muted-foreground uppercase ring-2 ring-card"
										>
											{#if repo.logo}
												<img src={repo.logo} alt="" class="size-full object-cover" />
											{:else}
												{repo.name.charAt(0)}
											{/if}
										</span>
										<span class="flex-1 truncate text-sm text-foreground">{repo.name}</span>
										<span class="text-sm text-muted-foreground tabular-nums">{repo.count}</span>
									</a>
								{:else}
									<div
										class="mx-2 flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted"
									>
										<span
											class="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[11px] font-medium text-muted-foreground uppercase ring-2 ring-card"
										>
											{#if repo.logo}
												<img src={repo.logo} alt="" class="size-full object-cover" />
											{:else}
												{repo.name.charAt(0)}
											{/if}
										</span>
										<span class="flex-1 truncate text-sm text-foreground">{repo.name}</span>
										<span class="text-sm text-muted-foreground tabular-nums">{repo.count}</span>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			</div>
		</div>
	{/if}
</div>
