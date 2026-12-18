import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const numberFlowMeta: DemoMeta = {
	titleKey: 'menu.playground.numberFlow',
	descriptionKey: 'features.playground.numberFlow.description',
	scenarioKey: 'features.playground.numberFlow.scenario',
	// Dashboard KPI 卡数字滚动（features/dashboard/kpi-card.svelte）
	usedIn: [{ labelKey: 'menu.pageTitle.console', to: '/' }],
	packages: [
		{
			name: '@number-flow/svelte',
			version: packageVersion('@number-flow/svelte'),
			github: 'https://github.com/barvian/number-flow',
			docs: 'https://number-flow.barvian.me/'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/number-flow'
};
