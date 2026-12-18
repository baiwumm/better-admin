import type { DemoMeta } from '../types.js';

export const matrixOrbMeta: DemoMeta = {
	titleKey: 'menu.playground.matrixOrb',
	descriptionKey: 'features.playground.matrixOrb.description',
	scenarioKey: 'features.playground.matrixOrb.scenario',
	// 原生 Canvas 2D 实现，零 npm 依赖
	packages: [],
	source: 'apps/svelte/src/lib/features/playground/matrix-orb'
};
