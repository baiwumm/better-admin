import { githubUrl } from '#lib/env.js';
import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const themeSwitchAnimationMeta: DemoMeta = {
	titleKey: 'menu.playground.themeSwitchAnimation',
	descriptionKey: 'features.playground.themeSwitchAnimation.description',
	scenarioKey: 'features.playground.themeSwitchAnimation.scenario',
	packages: [
		{
			name: 'theme-switch-animation',
			version: packageVersion('theme-switch-animation'),
			github: githubUrl('theme-switch-animation'),
			docs: 'https://theme-switch-animation.baiwumm.com'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/theme-switch-animation'
};
