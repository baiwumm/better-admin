<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { untrack } from 'svelte';
	import { cn } from '#lib/utils.js';
	import { createDemoActive } from '../demo-active.svelte.js';
	import type { MatrixOrbState } from './types.js';

	/**
	 * Vendor 自 rare-ui（MIT）`matrix-orb`，快照来源 https://rareui.com/r/matrix-orb.json（2026-09-15）。
	 * Svelte 移植：保留 Canvas 2D 点阵算法与三态混合逻辑，生命周期按 runes 重写。
	 */

	let {
		state: orbState = 'idle',
		level,
		size = 240,
		color = '#F75001',
		dots = 11,
		labels,
		class: className,
		...restProps
	}: HTMLAttributes<HTMLDivElement> & {
		state?: MatrixOrbState;
		level?: number;
		size?: number;
		color?: string;
		dots?: number;
		labels?: Partial<Record<MatrixOrbState, string>>;
	} = $props();

	const TAU = Math.PI * 2;
	const STATES: MatrixOrbState[] = ['idle', 'listening', 'thinking'];

	const LABELS: Record<MatrixOrbState, string> = {
		idle: 'Idle',
		listening: 'Listening',
		thinking: 'Thinking'
	};

	const SCALE: Record<MatrixOrbState, number> = {
		idle: 0.88,
		listening: 1,
		thinking: 0.92
	};

	const STIFFNESS = 180;
	const DAMPING = 26;
	const ATTACK = 0.22;
	const RELEASE = 0.08;
	const BLEND = 0.16;

	const ORBITERS = [
		{ radius: 0.62, speed: 2.2, phase: 0, spread: 0.42 },
		{ radius: 0.4, speed: -1.7, phase: 2.1, spread: 0.36 },
		{ radius: 0.8, speed: 1.15, phase: 4, spread: 0.34 }
	];

	// no Math.abs here, its corners read as a snap at every trough
	function envelope(t: number) {
		const slow = 0.5 + 0.5 * Math.sin(t * 0.62 + 0.4);
		const fast = 0.5 + 0.5 * Math.sin(t * 1.9 + 1.1);

		return 0.22 + 0.78 * (0.45 + 0.55 * slow) * fast;
	}

	function intensityOf(
		orbState: MatrixOrbState,
		d: number,
		nx: number,
		ny: number,
		t: number,
		amplitude: number
	) {
		if (orbState === 'listening') {
			const ripple = 0.5 + 0.5 * Math.sin(d * 4.2 - t * 3);

			return 0.32 + amplitude * (0.34 + 0.38 * ripple);
		}

		if (orbState === 'thinking') {
			let heat = 0;

			for (const o of ORBITERS) {
				const a = t * o.speed + o.phase;
				const dx = nx - Math.cos(a) * o.radius;
				const dy = ny - Math.sin(a) * o.radius;

				heat += Math.exp(-(dx * dx + dy * dy) / (o.spread * o.spread));
			}

			return 0.26 + 0.8 * Math.min(1, heat);
		}

		return 0.62 + 0.12 * Math.sin(t * 1.05 - d * 2.4);
	}

	let canvas = $state<HTMLCanvasElement | null>(null);
	let dpr = $state(typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 4) : 1);
	let stateRef: MatrixOrbState = 'idle';
	let levelRef: number | undefined;
	let redraw: (() => void) | null = null;
	// 保活隐藏页暂停：action 观察可见性，帧循环据 demo.state.active 起停（保留 t / amplitude 累积值）。
	const demo = createDemoActive();
	let loopStart: (() => void) | null = null;
	let loopStop: (() => void) | null = null;

	// zoom changes devicePixelRatio, and a buffer built for the old one gets upscaled
	$effect(() => {
		const onChange = () => {
			dpr = Math.min(window.devicePixelRatio || 1, 4);
		};

		window.addEventListener('resize', onChange);

		return () => window.removeEventListener('resize', onChange);
	});

	$effect(() => {
		stateRef = orbState;
		levelRef = level;
		untrack(() => redraw?.());
	});

	$effect(() => {
		const el = canvas;
		const orbSize = size;
		const orbColor = color;
		const orbDots = dots;
		const currentDpr = dpr;

		if (!el) return;

		const ctx = el.getContext('2d');

		if (!ctx) return;

		// scaling by buffer/size, not dpr, keeps the transform exact when it rounds
		const buffer = Math.round(orbSize * currentDpr);

		el.width = buffer;
		el.height = buffer;
		ctx.scale(buffer / orbSize, buffer / orbSize);
		ctx.fillStyle = orbColor;

		const grid = Math.max(3, Math.round(orbDots));
		const half = (grid - 1) / 2;
		const spacing = (orbSize * 0.74) / (grid - 1);
		const maxRadius = spacing * 0.6;
		const center = orbSize / 2;

		const weights: Record<MatrixOrbState, number> = {
			idle: 0,
			listening: 0,
			thinking: 0
		};

		weights[stateRef] = 1;

		// a non-finite level would stick in the smoother forever
		const levelAt = (t: number) => {
			const v = levelRef;

			return v === undefined || !Number.isFinite(v) ? envelope(t) : Math.min(1, Math.max(0, v));
		};

		const draw = (t: number, amplitude: number, scale: number) => {
			ctx.clearRect(0, 0, orbSize, orbSize);

			for (let iy = 0; iy < grid; iy++) {
				for (let ix = 0; ix < grid; ix++) {
					const nx = (ix - half) / half;
					const ny = (iy - half) / half;
					const d = Math.hypot(nx, ny);

					// 1.12, not the square's 1.41 corner, is what makes the outline round
					if (d > 1.12) continue;

					let blended = 0;

					for (const s of STATES) {
						if (weights[s] < 0.001) continue;
						blended += weights[s] * intensityOf(s, d, nx, ny, t, amplitude);
					}

					const intensity = Math.min(1, Math.max(0, blended));
					const radius = maxRadius * Math.exp(-d * d * 1.7) * intensity * scale;

					// anything under half a device pixel renders as haze, not a dot
					if (radius * currentDpr < 0.5) continue;

					ctx.beginPath();
					ctx.arc(
						center + (ix - half) * spacing * scale,
						center + (iy - half) * spacing * scale,
						radius,
						0,
						TAU
					);
					ctx.fill();
				}
			}
		};

		const reduce =
			typeof window.matchMedia === 'function' &&
			window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		if (reduce) {
			redraw = () => {
				const current = stateRef;

				for (const s of STATES) weights[s] = s === current ? 1 : 0;
				draw(0, levelAt(0), SCALE[current]);
			};
			redraw();

			return () => {
				redraw = null;
			};
		}

		let t = 0;
		let amplitude = 0;
		let scale = SCALE[stateRef];
		let velocity = 0;
		let last = performance.now();
		let raf = 0;

		const frame = (now: number) => {
			raf = 0;
			// 切到后台保活页 / 滚出视口：停掉帧循环，恢复时由下方 effect 重新启动
			if (!demo.state.active) return;

			const dt = Math.min((now - last) / 1000, 0.05);

			last = now;
			t += dt;

			const current = stateRef;
			const target = levelAt(t);
			const rate = target > amplitude ? ATTACK : RELEASE;

			amplitude += (target - amplitude) * (1 - Math.pow(1 - rate, dt * 60));

			// per-state weights, so interrupting a change blends from what is on screen
			const step = 1 - Math.pow(1 - BLEND, dt * 60);

			for (const s of STATES) {
				weights[s] += ((s === current ? 1 : 0) - weights[s]) * step;
			}

			velocity += (-STIFFNESS * (scale - SCALE[current]) - DAMPING * velocity) * dt;
			scale += velocity * dt;

			draw(t, amplitude, scale);
			raf = requestAnimationFrame(frame);
		};

		loopStart = () => {
			if (raf !== 0) return;

			last = performance.now();
			raf = requestAnimationFrame(frame);
		};
		loopStop = () => {
			if (raf === 0) return;

			cancelAnimationFrame(raf);
			raf = 0;
		};

		if (untrack(() => demo.state.active)) loopStart();

		return () => {
			loopStart = null;
			loopStop = null;
			cancelAnimationFrame(raf);
			raf = 0;
		};
	});

	// active 翻转时起停帧循环（帧循环内部也会在下一帧自行退出，双保险）
	$effect(() => {
		if (demo.state.active) {
			loopStart?.();
		} else {
			loopStop?.();
		}
	});
</script>

<div
	class={cn('flex flex-col items-center gap-3', className)}
	data-slot="matrix-orb"
	data-state={orbState}
	use:demo.action
	{...restProps}
>
	<canvas
		bind:this={canvas}
		aria-hidden="true"
		class="block"
		style={`width: ${size}px; height: ${size}px;`}
	></canvas>
	<span aria-live="polite" class="text-sm text-foreground/70" role="status">
		{labels?.[orbState] ?? LABELS[orbState]}
	</span>
</div>
