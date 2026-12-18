<script lang="ts">
	import { untrack } from 'svelte';
	import { animate } from 'motion';
	import { cn } from '#lib/utils.js';
	import {
		buildTree,
		clamp01,
		COLOR_MS,
		drawScene,
		HOLD,
		readAverages,
		selfPaced,
		smoothstep,
		WAIT_CAP,
		type Scene
	} from './grid-reveal-engine.js';
	import { shouldRenderGridFrame } from './grid-reveal-frame.js';

	/**
	 * 网格揭示（按 rare-ui `grid-reveal` 重写，MIT）：canvas 二分网格随进度拆分，图片落地后按均色揭示。
	 * 与 React 端差异：说明条的淡出 / 文案切换 / 闪光以 motion 淡入 + CSS keyframes 等效（不做 layout 宽度动画）。
	 * RAF 与观察器随视口 / KeepAlive 隐藏暂停与恢复。
	 */
	let {
		src = null,
		alt = '',
		progress = undefined,
		aspect = 1,
		caption = undefined,
		estimatedDuration = 6000,
		class: className,
		onRevealComplete,
		onError
	}: {
		src?: string | null;
		alt?: string;
		/** 受控进度 0..1；不传则按 `estimatedDuration` 自走 */
		progress?: number;
		aspect?: number;
		caption?: string;
		estimatedDuration?: number;
		class?: string;
		onRevealComplete?: () => void;
		onError?: () => void;
	} = $props();

	let frameRef = $state<HTMLDivElement | null>(null);
	let canvasRef = $state<HTMLCanvasElement | null>(null);
	let loaded = $state(false);
	let revealed = $state(false);
	let reduced = $state(false);

	$effect(() => {
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => (reduced = media.matches);

		update();
		media.addEventListener?.('change', update);

		return () => media.removeEventListener?.('change', update);
	});

	// 图片源变化时重置落图 / 揭示状态
	$effect(() => {
		const source = src;

		if (source !== undefined) {
			loaded = false;
			revealed = false;
		}
	});

	const ratio = $derived(Number.isFinite(aspect) && aspect > 0 ? aspect : 1);
	const finished = $derived(reduced ? loaded : revealed);

	$effect(() => {
		const srcUrl = src;
		const aspectRatio = ratio;
		const isReduced = reduced;
		const frame = frameRef;
		const canvas = canvasRef;

		if (typeof window === 'undefined' || !frame || !canvas) return;

		const ctx = canvas.getContext('2d');

		if (!ctx) return;

		const { root, branches } = buildTree(aspectRatio);
		const scene: Scene = {
			ctx,
			root,
			width: 0,
			height: 0,
			scale: 1,
			dark: false,
			clock: 0,
			split: 0,
			fade: 0,
			hasColors: false,
			image: null
		};

		let loadedAt = -1;
		let cancelled = false;

		const render = (split: number, now: number) => {
			scene.dark = document.documentElement.classList.contains('dark');
			scene.split = split;
			scene.fade = loadedAt < 0 ? 0 : smoothstep(0, COLOR_MS, now - loadedAt);
			drawScene(scene);
		};

		const repaint = () => {
			if (!isReduced) return render(scene.split, performance.now());
			// 减弱动态效果下没有循环，直接跳到稳定帧
			const settled = loadedAt < 0 ? performance.now() : loadedAt + COLOR_MS;

			render(scene.image ? 1 : WAIT_CAP, settled);
		};

		const resize = () => {
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			const rect = frame.getBoundingClientRect();
			const w = Math.max(1, Math.round(rect.width * dpr));
			const h = Math.max(1, Math.round(rect.height * dpr));

			scene.scale = dpr;
			if (w === scene.width && h === scene.height) return;
			scene.width = w;
			scene.height = h;
			canvas.width = w;
			canvas.height = h;
			// 改尺寸会清空画布，必须重绘
			repaint();
		};

		resize();
		const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;

		observer?.observe(frame);

		const load = (url: string, withCors: boolean) => {
			const el = new Image();

			if (withCors) el.crossOrigin = 'anonymous';
			el.decoding = 'async';
			el.onload = () => {
				if (cancelled) return;
				if (!el.naturalWidth || !el.naturalHeight) {
					onError?.();

					return;
				}
				scene.image = el;
				loadedAt = performance.now();
				scene.hasColors = readAverages(el, root, branches, scene.split);
				loaded = true;
				if (isReduced) repaint();
			};
			// 无 CORS 头的图源会拒绝请求，退回普通加载
			el.onerror = () => {
				if (cancelled) return;
				if (withCors) load(url, false);
				else onError?.();
			};
			el.src = url;
		};

		if (srcUrl) load(srcUrl, true);

		if (isReduced) {
			repaint();
			untrack(() => onRevealComplete?.());

			return () => {
				cancelled = true;
				observer?.disconnect();
			};
		}

		let frameId = 0;
		let last = 0;
		let lastRender = 0;
		let elapsed = 0;
		let eased = 0;
		let split = 0;
		let fired = false;
		let stopped = false;
		let visible = true;

		const tick = (now: number) => {
			frameId = requestAnimationFrame(tick);
			if (!last) last = now;
			const dt = Math.min((now - last) / 1000, 0.05);

			last = now;
			elapsed += dt;
			scene.clock = elapsed;

			const ready = scene.image !== null;
			const paced = untrack(() => progress) === undefined;
			let target: number;

			// 完成的信号是图片落地，而不是进度数字
			if (ready) {
				target = 1;
			} else if (paced) {
				target = selfPaced(
					elapsed * 1000,
					untrack(() => estimatedDuration)
				);
			} else {
				target = Math.min(clamp01(untrack(() => progress) as number), HOLD);
			}

			eased += (target - eased) * (1 - Math.exp(-dt * 5.5));
			const wanted = Math.min(eased, ready ? 1 : WAIT_CAP);

			split += (wanted - split) * (1 - Math.exp(-dt * 4));
			scene.split = split;
			if (
				shouldRenderGridFrame({
					now,
					lastRender,
					ready,
					target,
					eased,
					wanted,
					split
				})
			) {
				render(split, now);
				lastRender = now;
			}

			if (!fired && ready && eased > 0.995 && now - loadedAt > COLOR_MS) {
				fired = true;
				revealed = true;
				untrack(() => onRevealComplete?.());
			}

			// 此后不再有变化，停止烧帧
			if (fired && split > 0.9995) {
				render(1, now);
				stopped = true;
				cancelAnimationFrame(frameId);
			}
		};

		const start = () => {
			if (stopped) return;
			last = 0;
			lastRender = 0;
			cancelAnimationFrame(frameId);
			frameId = requestAnimationFrame(tick);
		};

		// 不在视口内（或 KeepAlive 隐藏）就不必动画
		const visibility =
			typeof IntersectionObserver === 'function'
				? new IntersectionObserver(
						([entry]) => {
							if (entry.isIntersecting === visible) return;
							visible = entry.isIntersecting;
							if (visible) start();
							else cancelAnimationFrame(frameId);
						},
						{ rootMargin: '150px' }
					)
				: null;

		visibility?.observe(frame);

		start();

		return () => {
			cancelled = true;
			cancelAnimationFrame(frameId);
			observer?.disconnect();
			visibility?.disconnect();
		};
	});

	/** 说明条文案切换：淡入 + 上移（对齐 React 端 AnimatePresence 的文字进出场）。 */
	function captionSwap(node: HTMLElement, isReduced: boolean) {
		if (isReduced) return;

		void animate(
			node,
			{ opacity: [0, 1], transform: ['translateY(4px)', 'translateY(0)'] },
			{ duration: 0.14, ease: [0.4, 0, 0.2, 1] }
		);
	}

	const captionStyle =
		'background-image: linear-gradient(90deg, rgba(255,255,255,0.5) 40%, rgba(255,255,255,0.98) 50%, rgba(255,255,255,0.5) 60%); background-size: 250% 100%;';
</script>

<div
	bind:this={frameRef}
	class={cn(
		'relative w-full overflow-hidden rounded-2xl bg-muted [corner-shape:squircle]',
		className
	)}
	style={`aspect-ratio: ${ratio};`}
	data-slot="grid-reveal"
>
	<canvas
		bind:this={canvasRef}
		aria-hidden={alt ? undefined : 'true'}
		aria-label={alt || undefined}
		role={alt ? 'img' : undefined}
		class="block h-full w-full"
	></canvas>

	{#if caption}
		<div
			class={cn(
				'pointer-events-none absolute bottom-3 left-3 flex h-6 items-center overflow-hidden rounded-full bg-black/45 px-2.5 backdrop-blur-md transition-opacity duration-[280ms] ease-[cubic-bezier(0.4,0,0.2,1)]',
				finished && 'opacity-0'
			)}
		>
			{#key caption}
				<span
					class={cn(
						'block text-[11px] leading-6 font-medium whitespace-nowrap',
						reduced ? 'text-white/75' : 'gr-shimmer bg-clip-text text-transparent'
					)}
					style={reduced ? undefined : captionStyle}
					use:captionSwap={reduced}
				>
					{caption}
				</span>
			{/key}
		</div>
	{/if}
</div>

<style>
	/* 闪光扫过（对齐 motion backgroundPosition 105% → -5%，1.6s + 0.5s 停顿循环） */
	.gr-shimmer {
		animation: gr-shimmer 2.1s cubic-bezier(0.45, 0, 0.55, 1) infinite;
	}
	@keyframes gr-shimmer {
		0% {
			background-position: 105% 0%;
		}
		76%,
		100% {
			background-position: -5% 0%;
		}
	}
</style>
