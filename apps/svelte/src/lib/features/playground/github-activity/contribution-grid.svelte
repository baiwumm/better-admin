<script lang="ts">
	import { tick } from 'svelte';
	import { animate } from 'motion';
	import type { Contribution, FormatDay } from './github-activity-types.js';
	import { gapFor, toMonthLabels, toWeeks, weeksFor } from './github-activity-utils.js';

	/**
	 * 贡献热力图网格（按 rare-ui `github-activity` 的 ContributionGrid 重写）：
	 * 列 = 周、按容器宽度自适应裁列；格子入场 stagger / 月份标签模糊揭示以 CSS 动画等效；
	 * 单日 Tooltip 固定定位到格子上方并夹在视口内。
	 */
	let {
		contributions,
		scale,
		cellSize,
		months,
		showMonths,
		label,
		reduceMotion,
		formatDay
	}: {
		contributions: Contribution[];
		scale: { backgroundColor: string; opacity: number }[];
		cellSize: number;
		months: number;
		showMonths: boolean;
		label: string;
		reduceMotion: boolean;
		formatDay: FormatDay;
	} = $props();

	const TOOLTIP_EDGE = 8;
	const COLUMN_STAGGER_MS = 12;
	const CELL_FADE_MS = 200;
	const LABEL_BLUR = 6;

	let gridRef = $state<HTMLDivElement | null>(null);
	let columns = $state<number | undefined>(undefined);
	const gap = $derived(gapFor(cellSize));

	$effect(() => {
		const el = gridRef;
		const currentGap = gap;
		const size = cellSize;

		if (!el) return;

		const update = () => {
			columns = Math.max(1, Math.floor((el.clientWidth + currentGap) / (size + currentGap)));
		};

		update();
		const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null;

		observer?.observe(el);

		return () => observer?.disconnect();
	});

	const weeks = $derived(toWeeks(contributions));
	const visible = $derived.by(() => {
		const cap = Math.min(weeks.length, weeksFor(months));

		return weeks.slice(-Math.min(cap, columns ?? cap));
	});
	const monthLabels = $derived(toMonthLabels(visible));
	/** 最后一列入场结束的时刻：月份标签在其后揭示 */
	const sweepEndMs = $derived((visible.length - 1) * COLUMN_STAGGER_MS + CELL_FADE_MS);

	// ---------------- Tooltip ----------------
	type HoveredDay = { day: Contribution; x: number; y: number };

	let hovered = $state<HoveredDay | null>(null);
	let tooltipRef = $state<HTMLDivElement | null>(null);
	let tooltipLeft = $state(0);

	function hover(day: Contribution, event: PointerEvent) {
		const cell = (event.currentTarget as HTMLElement).getBoundingClientRect();

		hovered = { day, x: cell.left + cell.width / 2, y: cell.top };
		tooltipLeft = cell.left + cell.width / 2;
		void tick().then(() => {
			if (!hovered) return;
			const half = (tooltipRef?.offsetWidth ?? 0) / 2;
			const edge = TOOLTIP_EDGE + half;

			tooltipLeft = Math.min(Math.max(hovered.x, edge), window.innerWidth - edge);
		});
	}

	function cellStyle(weekIndex: number) {
		return `width: ${cellSize}px; height: ${cellSize}px; animation-delay: ${
			reduceMotion ? '0ms' : `${weekIndex * COLUMN_STAGGER_MS}ms`
		};`;
	}

	function tooltipIn(node: HTMLElement, reduced: boolean) {
		if (reduced) return;

		void animate(
			node,
			{ opacity: [0, 1], transform: ['scale(0.94)', 'scale(1)'] },
			{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }
		);
	}

	const labelsStyle = $derived(
		`gap: ${gap}px; margin-bottom: ${gap}px; animation-delay: ${reduceMotion ? 0 : sweepEndMs}ms; --ga-label-blur: ${LABEL_BLUR}px;`
	);
</script>

<div
	bind:this={gridRef}
	aria-label={label}
	class="relative"
	data-slot="github-activity-grid"
	role="img"
	onpointerleave={() => (hovered = null)}
>
	{#if showMonths}
		<div
			class={reduceMotion ? 'flex justify-center' : 'ga-labels flex justify-center'}
			style={labelsStyle}
		>
			{#each monthLabels as month, index (index)}
				<div class="relative h-3 shrink-0" style={`width: ${cellSize}px;`}>
					{#if month}
						<span class="absolute top-0 left-0 text-[10px] leading-none text-muted-foreground">
							{month}
						</span>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	<div class="flex justify-center overflow-hidden" style={`gap: ${gap}px;`}>
		{#each visible as week, weekIndex (weekIndex)}
			<div class="flex flex-col" style={`gap: ${gap}px;`}>
				{#each week as day (day.date)}
					{@const swatch = scale[day.level] ?? scale[0]}
					<div
						class={reduceMotion
							? 'shrink-0 rounded-[3px] bg-foreground/8'
							: 'ga-cell shrink-0 rounded-[3px] bg-foreground/8'}
						style={cellStyle(weekIndex)}
						role="presentation"
						onpointerenter={(event) => hover(day, event)}
					>
						<div
							class="h-full w-full rounded-[3px]"
							style={`background-color: ${swatch?.backgroundColor ?? 'transparent'}; opacity: ${swatch?.opacity ?? 0};`}
						></div>
					</div>
				{/each}
			</div>
		{/each}
	</div>

	{#if hovered}
		<div
			class="pointer-events-none fixed z-50"
			style={`left: ${tooltipLeft}px; top: ${hovered.y}px; transform: translate(-50%, calc(-100% - 8px));`}
		>
			<div
				bind:this={tooltipRef}
				class="rounded-lg bg-foreground px-2 py-1 text-[11px] font-medium whitespace-nowrap text-background shadow-md"
				use:tooltipIn={reduceMotion}
			>
				{formatDay(hovered.day)}
			</div>
		</div>
	{/if}
</div>

<style>
	/* 格子入场：透明 + 缩放 → 实体，按列 stagger（对齐 motion initial/animate + delay） */
	.ga-cell {
		animation: ga-cell-in 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	@keyframes ga-cell-in {
		from {
			opacity: 0;
			transform: scale(0.4);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}
	/* 月份标签：模糊揭示，延迟到最后一列入场完成 */
	.ga-labels {
		animation: ga-labels-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	@keyframes ga-labels-in {
		from {
			opacity: 0;
			filter: blur(var(--ga-label-blur));
		}
		to {
			opacity: 1;
			filter: blur(0);
		}
	}
</style>
