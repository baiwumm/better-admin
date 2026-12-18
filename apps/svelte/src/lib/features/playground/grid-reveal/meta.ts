import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const gridRevealMeta: DemoMeta = {
	titleKey: 'menu.playground.gridReveal',
	descriptionKey: 'features.playground.gridReveal.description',
	scenarioKey: 'features.playground.gridReveal.scenario',
	packages: [
		{
			name: 'motion',
			version: packageVersion('motion'),
			github: 'https://github.com/motiondivision/motion',
			docs: 'https://motion.dev/docs'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/grid-reveal'
};
