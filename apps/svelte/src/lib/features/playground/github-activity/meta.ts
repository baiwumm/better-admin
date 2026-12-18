import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const githubActivityMeta: DemoMeta = {
	titleKey: 'menu.playground.githubActivity',
	descriptionKey: 'features.playground.githubActivity.description',
	scenarioKey: 'features.playground.githubActivity.scenario',
	packages: [
		{
			name: 'motion',
			version: packageVersion('motion'),
			github: 'https://github.com/motiondivision/motion',
			docs: 'https://motion.dev/docs'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/github-activity'
};
