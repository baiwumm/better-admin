/**
 * 语言包跨端同步检查（Svelte 端入口）：对比 react/src/i18n/locales 与
 * svelte/src/i18n/locales 的目录结构与全部 JSON 键值。
 *
 * 文件缺失、键缺失、值不同都算差异，输出差异报告并以非零退出码失败，
 * 强制先同步语言包（pnpm sync-locales）后再提交。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');
const appsRoot = resolve(projectRoot, '..');

const REACT_ROOT = join(appsRoot, 'react', 'src', 'i18n', 'locales');
const SVELTE_ROOT = join(projectRoot, 'src', 'lib', 'i18n', 'locales');

/** 递归收集相对路径下的 JSON 文件（按语言目录分组的 key-value map）。 */
function collectLocales(root) {
	const result = {};

	for (const lang of readdirSync(root, { withFileTypes: true })) {
		if (!lang.isDirectory()) continue;
		const langDir = join(root, lang.name);

		for (const file of readdirSync(langDir)) {
			if (!file.endsWith('.json')) continue;
			const content = readFileSync(join(langDir, file), 'utf8');

			result[`${lang.name}/${file}`] = JSON.parse(content);
		}
	}

	return result;
}

/** 深度收集 JSON 叶子路径 → 值。 */
function flatten(obj, prefix = '', out = new Map()) {
	for (const [key, value] of Object.entries(obj)) {
		const path = prefix ? `${prefix}${key}` : key;

		if (value !== null && typeof value === 'object') {
			flatten(value, `${path}.`, out);
		} else {
			out.set(path, value);
		}
	}

	return out;
}

function main() {
	if (!existsSync(REACT_ROOT)) {
		console.error(`[check-locales] 找不到 React 端语言包目录：${REACT_ROOT}`);
		process.exit(1);
	}

	if (!existsSync(SVELTE_ROOT)) {
		console.error(`[check-locales] 找不到 Svelte 端语言包目录：${SVELTE_ROOT}`);
		process.exit(1);
	}

	const react = collectLocales(REACT_ROOT);
	const svelte = collectLocales(SVELTE_ROOT);
	const problems = [];

	const reactFiles = Object.keys(react).sort();
	const svelteFiles = Object.keys(svelte).sort();

	for (const f of reactFiles) {
		if (!svelteFiles.includes(f)) problems.push(`[缺失文件] svelte 缺少 i18n/locales/${f}`);
	}
	for (const f of svelteFiles) {
		if (!reactFiles.includes(f))
			problems.push(`[多余文件] svelte 多出 i18n/locales/${f}（React 端不存在）`);
	}

	for (const f of reactFiles.filter((f) => svelteFiles.includes(f))) {
		const reactMap = flatten(react[f]);
		const svelteMap = flatten(svelte[f]);

		for (const [key, value] of reactMap) {
			if (!svelteMap.has(key)) {
				problems.push(`[缺 key] ${f} 缺少 "${key}"`);
			} else if (svelteMap.get(key) !== value) {
				problems.push(`[值不同] ${f} "${key}"：react="${value}" svelte="${svelteMap.get(key)}"`);
			}
		}

		for (const key of svelteMap.keys()) {
			if (!reactMap.has(key)) problems.push(`[多 key] ${f} 多出 "${key}"`);
		}
	}

	if (problems.length > 0) {
		console.error(`[check-locales] 语言包与 React 端存在 ${problems.length} 处差异：\n`);
		for (const p of problems) console.error(`  ${p}`);
		console.error('\n请先同步语言包：pnpm sync-locales 后重试。');
		process.exit(1);
	}

	console.log(
		`[check-locales] ✓ 语言包与 React 端完全一致（${reactFiles.length} 个文件：${reactFiles.join('、')}）`
	);
}

main();
