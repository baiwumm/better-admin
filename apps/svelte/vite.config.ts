import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// SPA 模式（AGENTS §22）：纯静态产物 + 200.html 回退页（不用 index.html，避免与预渲染冲突）
			adapter: adapter({
				fallback: '200.html'
			})
		})
	],
	server: {
		port: 5175,
		strictPort: true
	},
	preview: {
		port: 4175,
		strictPort: true
	},
	test: {
		expect: { requireAssertions: true },
		environment: 'node',
		include: ['src/**/*.{test,spec}.ts'],
		exclude: ['src/**/*.svelte.{test,spec}.ts', 'node_modules/**']
	}
});
