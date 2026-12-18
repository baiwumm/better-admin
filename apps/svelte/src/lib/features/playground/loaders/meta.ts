import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const loadersMeta: DemoMeta = {
	titleKey: 'menu.playground.loaders',
	descriptionKey: 'features.playground.loaders.description',
	scenarioKey: 'features.playground.loaders.scenario',
	// beUI `loader` 的 17 个变体逐一对应移植；spinner 旋转走 motion animate，其余关键帧以 CSS 等效，
	// ASCII / scramble / percent 三类走 setInterval
	packages: [
		{
			name: 'motion',
			version: packageVersion('motion'),
			github: 'https://github.com/motiondivision/motion',
			docs: 'https://motion.dev/docs'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/loaders'
};
