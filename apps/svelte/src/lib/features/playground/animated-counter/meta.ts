import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const animatedCounterMeta: DemoMeta = {
	titleKey: 'menu.playground.animatedCounter',
	descriptionKey: 'features.playground.animatedCounter.description',
	scenarioKey: 'features.playground.animatedCounter.scenario',
	packages: [
		{
			name: 'motion',
			version: packageVersion('motion'),
			github: 'https://github.com/motiondivision/motion',
			docs: 'https://motion.dev/docs'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/animated-counter'
};
