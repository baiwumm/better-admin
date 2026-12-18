import { packageVersion } from '../constants.js';
import type { DemoMeta } from '../types.js';

export const codeBlockMeta: DemoMeta = {
	titleKey: 'menu.playground.codeBlock',
	descriptionKey: 'features.playground.codeBlock.description',
	scenarioKey: 'features.playground.codeBlock.scenario',
	// Svelte 端高亮走 prismjs 直渲染（prism-react-renderer 为 React 专属）；复制反馈动画走 motion
	packages: [
		{
			name: 'prismjs',
			version: packageVersion('prismjs'),
			github: 'https://github.com/PrismJS/prism',
			docs: 'https://prismjs.com/'
		},
		{
			name: 'motion',
			version: packageVersion('motion'),
			github: 'https://github.com/motiondivision/motion',
			docs: 'https://motion.dev/docs'
		}
	],
	source: 'apps/svelte/src/lib/features/playground/code-block'
};
