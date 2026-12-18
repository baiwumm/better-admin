import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	{
		ignores: [
			'scripts/**',
			'build/**',
			'.svelte-kit/**',
			// 契约类型生成物（openapi-typescript 产物，CI 校验漂移）：不进 ESLint
			'src/lib/api-types.generated.ts'
		]
	},
	js.configs.recommended,
	ts.configs.recommendedTypeChecked,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: {
			parserOptions: { projectService: true },
			globals: { ...globals.browser, ...globals.node }
		},
		rules: {
			'no-undef': 'off',
			// SvelteKit 的 redirect() 抛出的是非 Error 对象（Redirect），规则误报
			'@typescript-eslint/only-throw-error': 'off',
			// 本项目 base 为空，内部跳转统一直接写站内路径；外部链接不适用 resolve()
			'svelte/no-navigation-without-resolve': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		// shadcn-svelte 拷入组件（vendor 代码）：不手改，类型感知类规则放宽
		files: ['src/lib/components/ui/**', 'src/lib/hooks/is-mobile.svelte.ts'],
		rules: {
			'@typescript-eslint/no-unsafe-argument': 'off',
			'@typescript-eslint/no-unsafe-assignment': 'off',
			'@typescript-eslint/no-unsafe-call': 'off',
			'@typescript-eslint/no-unsafe-member-access': 'off',
			'@typescript-eslint/no-unsafe-return': 'off',
			'@typescript-eslint/no-explicit-any': 'off',
			// 部分 CLI 生成件以 `ToggleVariants` 等 module script 类型交叉，ESLint 侧会报冗余（tsc 正常）
			'@typescript-eslint/no-redundant-type-constituents': 'off'
		}
	}
);
