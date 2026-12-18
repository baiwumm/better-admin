<script lang="ts">
	import { animate } from 'motion';
	import { cn } from '#lib/utils.js';
	import { createDemoActive } from '../demo-active.svelte.js';
	import type { LoaderVariant } from './loader-variants.js';

	/**
	 * Vendor 自 beUI（MIT）`loader`，快照来源 https://beui.dev/r/loader.json（2026-09-21）。
	 * 本地改动：着色 token 换 shadcn-svelte 语义色 `text-foreground`；motion 关键帧除 spinner
	 * 旋转（走 motion animate，改速即时重启）外均以 CSS `@keyframes` 等效——几何与时长口径同 React。
	 * 动画时长 / 延时 / 缓动经 `--dur` / `--d` / `--jump` 等自定义属性下发，EASE_IN_OUT 即上游
	 * lib/ease.ts 的强缓动曲线 `cubic-bezier(0.77, 0, 0.175, 1)`。JS 驱动的三类（ASCII 换字 /
	 * scramble / percent）走 setInterval，并在 KeepAlive 隐藏时由 demo-active 暂停。
	 */
	let {
		variant = 'spinner',
		size = 32,
		speed = 1,
		label = 'Loading',
		class: className
	}: {
		/** 渲染哪一种动画。 */
		variant?: LoaderVariant;
		/** 基准方形尺寸（px），一切几何由它派生。 */
		size?: number;
		/** 一个动画周期的秒数。 */
		speed?: number;
		/** 读屏播报的可访问名称。 */
		label?: string;
		class?: string;
	} = $props();

	let reduce = $state(false);

	$effect(() => {
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => (reduce = media.matches);

		update();
		media.addEventListener?.('change', update);

		return () => media.removeEventListener?.('change', update);
	});

	const demo = createDemoActive();

	/* ---------------------------------------------------------------- 几何派生 */

	/** spinner：笔画粗细与半径（`max(2, …)` 兜住极小尺寸下笔画消失）。 */
	const stroke = $derived(Math.max(2, size * 0.09));
	const ringR = $derived((size - stroke) / 2);
	const ringPath = $derived.by(() => {
		const half = size / 2;
		const r = ringR;

		return `M ${half} ${half - r} A ${r} ${r} 0 0 1 ${half + r} ${half}`;
	});

	/** dots：三点直径 / 间距 / 起跳高度。 */
	const dotSize = $derived(size * 0.24);
	const dotGap = $derived(size * 0.14);
	const dotJump = $derived(size * 0.3);

	/** bars：四柱宽度与间距。 */
	const barWidth = $derived(size * 0.16);

	/** dot-matrix：3×3 点阵，按「离角距离」做对角波延迟。 */
	const MX_N = 3;
	const mxGap = $derived(size * 0.14);
	const mxDot = $derived((size - mxGap * (MX_N - 1)) / MX_N);
	const mxCells = $derived(
		Array.from({ length: MX_N * MX_N }, (_, idx) => ({
			idx,
			delay: ((idx % MX_N) + Math.floor(idx / MX_N)) / (2 * (MX_N - 1))
		}))
	);

	/**
	 * dither：4×4 点按 Bayer 阈值序点亮（经典抖动图案，故填充像半色调溶解）。
	 */
	const BAYER_4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
	const DT_N = 4;
	const dtGap = $derived(Math.max(1, size * 0.05));
	const dtCell = $derived((size - dtGap * (DT_N - 1)) / DT_N);
	const dtCells = $derived(BAYER_4.map((order, idx) => ({ idx, delay: order / BAYER_4.length })));

	/** comet：头核直径、轨道半径与六段尾迹（越靠后越小越淡）。 */
	const COMET_TRAIL = [0, 1, 2, 3, 4, 5];
	const cometHead = $derived(size * 0.2);
	const cometTrail = $derived.by(() => {
		const head = cometHead;
		const r = size / 2 - head / 2;

		return COMET_TRAIL.map((i) => {
			const cell = head * (1 - i * 0.13);

			return {
				i,
				cell,
				opacity: 1 - i * 0.16,
				transform: `rotate(${-i * 15}deg) translateY(${-r}px)`
			};
		});
	});

	/** metaballs：融合滤镜 id（$props.id() 保证同页多实例不撞）。 */
	const uid = $props.id();
	const ballFilter = `ld-metaballs-${uid}`;

	/** newton：球径与摆幅；只有两端球移动，中间三球看似被冲击「传」过去。 */
	const newtonD = $derived(size * 0.2);
	const newtonOut = $derived(newtonD * 1.1);
	const NEWTON_BALLS = [0, 1, 2, 3, 4];

	/** helix：七行双点，行延迟铺出螺旋相位。 */
	const HELIX_ROWS = 7;
	const helixDot = $derived(size * 0.14);
	const helixAmp = $derived(size * 0.32);
	const helixRows = $derived(
		Array.from({ length: HELIX_ROWS }, (_, r) => ({
			r,
			top: (r / (HELIX_ROWS - 1)) * (size - helixDot),
			left: size / 2 - helixDot / 2,
			delay: r / HELIX_ROWS
		}))
	);

	/** percent：文案与进度条尺寸。 */
	const percentText = $derived(size * 0.42);
	const percentBar = $derived(Math.max(3, size * 0.1));

	/* ------------------------------------------------------- morph 形状顶点集 */

	const MORPH_POINTS = 24;

	function ngonRadius(ang: number, n: number, phase = 0): number {
		const seg = (2 * Math.PI) / n;
		const a = ang - phase;
		const local = (((a % seg) + seg) % seg) - seg / 2;

		return Math.cos(Math.PI / n) / Math.cos(local);
	}

	function morphPolygon(radiusAt: (ang: number) => number): string {
		const parts: string[] = [];

		for (let i = 0; i < MORPH_POINTS; i++) {
			const ang = (i / MORPH_POINTS) * 2 * Math.PI - Math.PI / 2;
			const r = Math.min(1.05, radiusAt(ang));
			const x = (50 + Math.cos(ang) * 46 * r).toFixed(2);
			const y = (50 + Math.sin(ang) * 46 * r).toFixed(2);

			parts.push(`${x}% ${y}%`);
		}

		return `polygon(${parts.join(', ')})`;
	}

	/** 圆 / 方 / 三角 / 六角 / 菱形，模块级常量避免逐实例重算。 */
	const MORPH_SHAPES = [
		morphPolygon(() => 1),
		morphPolygon((a) => ngonRadius(a, 4, Math.PI / 4)),
		morphPolygon((a) => ngonRadius(a, 3)),
		morphPolygon((a) => ngonRadius(a, 6)),
		morphPolygon((a) => ngonRadius(a, 4))
	];

	const morphStyle = $derived(
		`--s0: ${MORPH_SHAPES[0]}; --s1: ${MORPH_SHAPES[1]}; --s2: ${MORPH_SHAPES[2]}; --s3: ${MORPH_SHAPES[3]}; --s4: ${MORPH_SHAPES[4]}; height: ${size}px; width: ${size}px;`
	);

	/* -------------------------------------------------------------- JS 驱动型 */

	const ASCII_SETS: Record<string, string[]> = {
		ascii: ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'],
		'ascii-line': ['|', '/', '-', '\\'],
		'ascii-braille': ['⣾', '⣽', '⣻', '⢿', '⡿', '⣟', '⣯', '⣷'],
		'ascii-blocks': ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█', '▇', '▆', '▅', '▄', '▃', '▂'],
		'ascii-bounce': ['⠁', '⠂', '⠄', '⡀', '⢀', '⠠', '⠐', '⠈']
	};

	const asciiFrames = $derived(ASCII_SETS[variant] ?? null);
	let asciiFrame = $state(0);
	const asciiGlyph = $derived(
		asciiFrames ? (asciiFrames[asciiFrame % asciiFrames.length] ?? '') : ''
	);

	const SCRAMBLE_TARGET = 'LOADING';
	const SCRAMBLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<>/*#@';
	let scrambleText = $state(SCRAMBLE_TARGET);

	let percentValue = $state(0);

	// ASCII 系：减弱动态效果下只是放慢周期而非停摆——换字不属于屏动。
	$effect(() => {
		if (!demo.state.active || !asciiFrames) return;

		const frames = asciiFrames;
		const step = ((reduce ? speed * 2.5 : speed) / frames.length) * 1000;
		const timer = setInterval(() => {
			asciiFrame = (asciiFrame + 1) % frames.length;
		}, step);

		return () => clearInterval(timer);
	});

	// scramble：逐字「解码」到位后整体重来；减弱动态效果下直接显示稳定文案。
	$effect(() => {
		if (reduce) {
			scrambleText = SCRAMBLE_TARGET;

			return;
		}
		if (!demo.state.active || variant !== 'scramble') return;

		let tick = 0;
		const total = SCRAMBLE_TARGET.length + 4;
		const timer = setInterval(
			() => {
				const reveal = tick % total;
				let next = '';

				for (let i = 0; i < SCRAMBLE_TARGET.length; i++) {
					next +=
						i < reveal
							? SCRAMBLE_TARGET[i]
							: SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)];
				}
				scrambleText = next;
				tick++;
			},
			(speed / SCRAMBLE_TARGET.length) * 1000 * 0.55
		);

		return () => clearInterval(timer);
	});

	// percent：线性推进到 100 后归零循环（40ms 一拍与 React 端同口径）。
	$effect(() => {
		if (!demo.state.active || variant !== 'percent') return;

		const duration = (reduce ? speed * 2 : speed) * 1000;
		let elapsed = 0;
		const timer = setInterval(() => {
			elapsed += 40;

			const next = Math.min(100, Math.round((elapsed / duration) * 100));

			percentValue = next;
			if (next >= 100) elapsed = 0;
		}, 40);

		return () => clearInterval(timer);
	});

	// spinner：motion animate 旋转；速度变化时重建动画（对齐 React 端 key={speed} 重启）
	let spinnerEl = $state<SVGSVGElement | null>(null);

	$effect(() => {
		const el = spinnerEl;
		const pace = speed;
		const red = reduce; // 读取以在减弱动态效果时停用 motion 旋转

		if (variant !== 'spinner' || red || !el) return;

		const controls = animate(
			el,
			{ rotate: [0, 360] },
			{
				duration: pace,
				ease: 'linear',
				repeat: Infinity
			}
		);

		return () => controls.stop();
	});
</script>

<span
	aria-label={label}
	class={cn('inline-flex items-center justify-center text-foreground', className)}
	style={`--dur: ${speed}s;`}
	role="status"
	use:demo.action
>
	{#if variant === 'spinner'}
		<!-- spinner：底环 20% 透明度 + 四分之一弧随整体匀速转（旋转由 motion 驱动） -->
		<svg
			bind:this={spinnerEl}
			class="ld-a"
			height={size}
			viewBox={`0 0 ${size} ${size}`}
			width={size}
		>
			<circle
				cx={size / 2}
				cy={size / 2}
				r={ringR}
				stroke-width={stroke}
				fill="none"
				stroke="currentColor"
				stroke-opacity="0.2"
			/>
			<path
				d={ringPath}
				stroke-width={stroke}
				fill="none"
				stroke="currentColor"
				stroke-linecap="round"
			/>
		</svg>
	{:else if variant === 'dots'}
		<span class="flex items-center" style={`gap: ${dotGap}px;`}>
			{#each [0, 1, 2] as i (i)}
				<span
					class="ld-a ld-bounce rounded-full bg-current"
					style={`--d: ${i * 0.16}; --jump: ${dotJump}px; height: ${dotSize}px; width: ${dotSize}px;`}
				></span>
			{/each}
		</span>
	{:else if variant === 'bars'}
		<span class="flex items-center" style={`gap: ${size * 0.1}px; height: ${size}px;`}>
			{#each [0, 1, 2, 3] as i (i)}
				<span
					class="ld-a ld-grow rounded-full bg-current"
					style={`--d: ${i * 0.12}; height: ${size}px; width: ${barWidth}px;`}
				></span>
			{/each}
		</span>
	{:else if variant === 'dot-matrix'}
		<span
			class="grid"
			style={`gap: ${mxGap}px; grid-template-columns: repeat(${MX_N}, ${mxDot}px);`}
		>
			{#each mxCells as cell (cell.idx)}
				<span
					class="ld-a ld-matrix rounded-full bg-current"
					style={`--d: ${cell.delay}; height: ${mxDot}px; width: ${mxDot}px;`}
				></span>
			{/each}
		</span>
	{:else if variant === 'dither'}
		<span
			class="grid"
			style={`gap: ${dtGap}px; grid-template-columns: repeat(${DT_N}, ${dtCell}px);`}
		>
			{#each dtCells as cell (cell.idx)}
				<span
					class="ld-a ld-dither bg-current"
					style={`--d: ${cell.delay}; height: ${dtCell}px; width: ${dtCell}px;`}
				></span>
			{/each}
		</span>
	{:else if variant === 'morph'}
		<span class="ld-a ld-morph bg-current" style={morphStyle}></span>
	{:else if variant === 'comet'}
		<span class="relative" style={`height: ${size}px; width: ${size}px;`}>
			<span class="ld-a ld-spin absolute inset-0">
				{#each cometTrail as dot (dot.i)}
					<span
						class="absolute top-1/2 left-1/2 rounded-full bg-current"
						style={`height: ${dot.cell}px; opacity: ${dot.opacity}; transform: ${dot.transform}; width: ${dot.cell}px;`}
					></span>
				{/each}
			</span>
		</span>
	{:else if variant === 'scramble'}
		<span
			class="font-mono font-medium tracking-[0.2em] tabular-nums"
			style={`font-size: ${size * 0.42}px;`}
		>
			{scrambleText}
		</span>
	{:else if variant === 'metaballs'}
		<svg height={size} viewBox="0 0 100 100" width={size} role="img">
			<title>Loading</title>
			<defs>
				<filter id={ballFilter}>
					<feGaussianBlur in="SourceGraphic" result="b" stdDeviation="5" />
					<feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -8" />
				</filter>
			</defs>
			<g filter={`url(#${ballFilter})`} fill="currentColor">
				<circle cx={reduce ? 40 : 30} cy="50" r="15" class="ld-a ld-ball-a" style="--amp: 40px;" />
				<circle cx={reduce ? 60 : 70} cy="50" r="15" class="ld-a ld-ball-b" style="--amp: -40px;" />
			</g>
		</svg>
	{:else if variant === 'newton'}
		<span class="flex items-center justify-center" style={`height: ${newtonD}px;`}>
			{#each NEWTON_BALLS as i (i)}
				<span
					class={cn(
						'rounded-full bg-current',
						i === 0 && 'ld-a ld-newton-a',
						i === 4 && 'ld-a ld-newton-b'
					)}
					style={`--out: ${newtonOut}px; height: ${newtonD}px; width: ${newtonD}px;`}
				></span>
			{/each}
		</span>
	{:else if variant === 'helix'}
		<span class="relative" style={`height: ${size}px; width: ${size}px;`}>
			{#each helixRows as row (row.r)}
				<span
					class="ld-a ld-helix-a absolute rounded-full bg-current"
					style={`--amp: ${helixAmp}px; --d: ${row.delay}; height: ${helixDot}px; left: ${row.left}px; top: ${row.top}px; width: ${helixDot}px;`}
				></span>
				<span
					class="ld-a ld-helix-b absolute rounded-full bg-current"
					style={`--amp: ${helixAmp}px; --d: ${row.delay}; height: ${helixDot}px; left: ${row.left}px; top: ${row.top}px; width: ${helixDot}px;`}
				></span>
			{/each}
		</span>
	{:else if variant === 'percent'}
		<span
			class="flex flex-col items-center"
			style={`gap: ${size * 0.14}px; width: ${size * 1.4}px;`}
		>
			<span
				class="font-mono font-medium tabular-nums"
				style={`font-size: ${percentText}px; line-height: 1;`}
			>
				{percentValue}%
			</span>
			<span
				class="w-full overflow-hidden rounded-full bg-current/15"
				style={`height: ${percentBar}px;`}
			>
				<span class="block h-full rounded-full bg-current" style={`width: ${percentValue}%;`}
				></span>
			</span>
		</span>
	{:else if asciiFrames}
		<span
			class="font-mono leading-none tabular-nums"
			style={`font-size: ${size}px; line-height: 1;`}
		>
			{asciiGlyph}
		</span>
	{/if}

	<span class="sr-only">{label}</span>
</span>

<style>
	/* 公共底：周期由根节点 --dur 下发（改 duration 即时生效，无需重挂载），
	   相位差按 --d × 周期计算，缓动一律上游 EASE_IN_OUT 的强曲线。 */
	.ld-a {
		animation-delay: calc(var(--dur) * var(--d, 0));
		animation-iteration-count: infinite;
		animation-timing-function: cubic-bezier(0.77, 0, 0.175, 1);
	}

	@keyframes ld-spin {
		to {
			transform: rotate(360deg);
		}
	}
	.ld-spin {
		animation-duration: var(--dur);
		animation-name: ld-spin;
		animation-timing-function: linear;
	}

	@keyframes ld-bounce {
		0%,
		100% {
			opacity: 0.5;
			transform: translateY(0);
		}
		50% {
			opacity: 1;
			transform: translateY(calc(var(--jump) * -1));
		}
	}
	.ld-bounce {
		animation-duration: var(--dur);
		animation-name: ld-bounce;
	}

	@keyframes ld-grow {
		0%,
		100% {
			transform: scaleY(0.3);
		}
		50% {
			transform: scaleY(1);
		}
	}
	.ld-grow {
		animation-duration: var(--dur);
		animation-name: ld-grow;
		transform-origin: bottom;
	}

	@keyframes ld-matrix {
		0%,
		100% {
			opacity: 0.2;
			transform: scale(0.7);
		}
		50% {
			opacity: 1;
			transform: scale(1);
		}
	}
	.ld-matrix {
		animation-duration: var(--dur);
		animation-name: ld-matrix;
	}

	@keyframes ld-dither {
		0%,
		100% {
			opacity: 0.1;
		}
		50% {
			opacity: 1;
		}
	}
	.ld-dither {
		animation-duration: var(--dur);
		animation-name: ld-dither;
	}

	/* morph：11 个停点（每形状连续两停 = 成形后停留），旋转与缩放只在形态切换段变化。 */
	@keyframes ld-morph {
		0%,
		10% {
			clip-path: var(--s0);
			transform: rotate(0deg) scale(1);
		}
		20%,
		30% {
			clip-path: var(--s1);
			transform: rotate(72deg) scale(0.88);
		}
		40%,
		50% {
			clip-path: var(--s2);
			transform: rotate(144deg) scale(1);
		}
		60%,
		70% {
			clip-path: var(--s3);
			transform: rotate(216deg) scale(0.88);
		}
		80%,
		90% {
			clip-path: var(--s4);
			transform: rotate(288deg) scale(1);
		}
		100% {
			clip-path: var(--s0);
			transform: rotate(360deg) scale(1);
		}
	}
	.ld-morph {
		clip-path: var(--s0);
		animation-duration: calc(var(--dur) * 5);
		animation-name: ld-morph;
	}

	@keyframes ld-ball {
		0%,
		100% {
			transform: translateX(0);
		}
		50% {
			transform: translateX(var(--amp));
		}
	}
	/* SVG 子元素的 px 即 viewBox 用户单位（0..100），故位移不随 size 缩放。 */
	.ld-ball-a,
	.ld-ball-b {
		animation-duration: calc(var(--dur) * 1.6);
		animation-name: ld-ball;
	}

	@keyframes ld-newton-a {
		0%,
		50%,
		100% {
			transform: translateX(0);
		}
		28% {
			transform: translateX(calc(var(--out) * -1));
		}
	}
	@keyframes ld-newton-b {
		0%,
		50%,
		100% {
			transform: translateX(0);
		}
		78% {
			transform: translateX(var(--out));
		}
	}
	.ld-newton-a,
	.ld-newton-b {
		animation-duration: calc(var(--dur) * 1.5);
	}
	.ld-newton-a {
		animation-name: ld-newton-a;
	}
	.ld-newton-b {
		animation-name: ld-newton-b;
	}

	@keyframes ld-helix-a {
		0%,
		100% {
			opacity: 1;
			transform: translateX(var(--amp)) scale(1);
		}
		50% {
			opacity: 0.45;
			transform: translateX(calc(var(--amp) * -1)) scale(0.5);
		}
	}
	@keyframes ld-helix-b {
		0%,
		100% {
			opacity: 0.45;
			transform: translateX(calc(var(--amp) * -1)) scale(0.5);
		}
		50% {
			opacity: 1;
			transform: translateX(var(--amp)) scale(1);
		}
	}
	.ld-helix-a {
		animation-duration: var(--dur);
		animation-name: ld-helix-a;
	}
	.ld-helix-b {
		animation-duration: var(--dur);
		animation-name: ld-helix-b;
	}

	/* 减弱动态效果：一律降级为缓慢的透明度呼吸，丢弃全部 transform / clip-path 动画。 */
	@keyframes ld-breathe {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.4;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.ld-a {
			animation: ld-breathe 1.4s cubic-bezier(0.77, 0, 0.175, 1) infinite;
			animation-delay: calc(var(--dur) * var(--d, 0));
		}
	}
</style>
