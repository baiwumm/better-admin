<script lang="ts">
	import Copy from '@lucide/svelte/icons/copy';
	import X from '@lucide/svelte/icons/x';
	import { animate } from 'motion';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { copyTextToClipboard } from './copy-to-clipboard.js';

	const COPY_RESET_MS = 1800;

	let { code, floating = false }: { code: string; floating?: boolean } = $props();

	let status = $state<'idle' | 'copied' | 'failed'>('idle');
	let timer: ReturnType<typeof setTimeout> | null = null;
	let reduceMotion = $state(false);

	$effect(() => {
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => (reduceMotion = media.matches);

		update();
		media.addEventListener?.('change', update);

		return () => media.removeEventListener?.('change', update);
	});

	$effect(() => () => {
		if (timer) clearTimeout(timer);
	});

	const copied = $derived(status === 'copied');
	const failed = $derived(status === 'failed');
	const label = $derived(
		copied
			? t('features.playground.codeBlock.copied')
			: failed
				? t('features.playground.codeBlock.copyFailed')
				: t('features.playground.codeBlock.copy')
	);

	async function copy() {
		const success = await copyTextToClipboard(code);

		status = success ? 'copied' : 'failed';
		if (timer) clearTimeout(timer);
		timer = setTimeout(() => (status = 'idle'), COPY_RESET_MS);
	}

	/** 图标切换：淡入 + 缩放 + 模糊，对齐 React 端 motion 的 swap spring。 */
	function swapIn(node: HTMLElement, reduced: boolean) {
		if (reduced) {
			void animate(node, { opacity: [0, 1] }, { duration: 0.15 });

			return;
		}

		const transition = copied
			? { type: 'spring' as const, duration: 0.4, bounce: 0.35 }
			: { type: 'spring' as const, duration: 0.3, bounce: 0 };

		void animate(
			node,
			{ opacity: [0, 1], scale: [0.5, 1], filter: ['blur(4px)', 'blur(0px)'] },
			transition
		);
	}

	/** 对勾描边：stroke-dashoffset 从 24 收到 0。 */
	function drawCheck(node: SVGPathElement, reduced: boolean) {
		if (reduced) return;

		void animate(
			node,
			{ strokeDashoffset: [24, 0] },
			{ duration: 0.2, ease: 'easeOut', delay: 0.05 }
		);
	}
</script>

<Button
	variant="ghost"
	size="icon-sm"
	aria-label={label}
	class={cn(
		'relative grid size-7 place-items-center rounded-lg p-0 text-(--cb-gutter) transition-[background-color,color] duration-150 ease-out hover:bg-(--cb-hover-wash) hover:text-(--cb-plain) focus-visible:ring-2 focus-visible:ring-(--cb-accent)/60',
		copied &&
			'bg-(--cb-accent)/12 text-(--cb-accent) hover:bg-(--cb-accent)/12 hover:text-(--cb-accent)',
		failed && 'text-destructive',
		floating &&
			'absolute top-2.5 right-2.5 z-10 border border-(--cb-border) bg-(--cb-float-bg) backdrop-blur-md'
	)}
	data-slot="code-block-copy"
	onclick={copy}
>
	{#key status}
		<span class="col-start-1 row-start-1" use:swapIn={reduceMotion}>
			{#if copied}
				<svg
					aria-hidden="true"
					fill="none"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2.5"
					viewBox="0 0 24 24"
				>
					<path
						d="M4 12.5l5 5L20 6.5"
						style="stroke-dasharray: 24; stroke-dashoffset: {reduceMotion ? 0 : 24};"
						use:drawCheck={reduceMotion}
					/>
				</svg>
			{:else if failed}
				<X />
			{:else}
				<Copy />
			{/if}
		</span>
	{/key}
</Button>
