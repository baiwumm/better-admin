<script lang="ts">
	import { mount, unmount } from 'svelte';
	import { getQueryClientContext } from '@tanstack/svelte-query';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';
	import { findRouteLoader } from '#lib/keepalive-routes.js';
	import { createRouteContext } from '#lib/route-context.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 保活实例宿主（Svelte 5 mount()/unmount() 实例池，对齐 React KeepAlivePane）：
	 * 把路由页面组件挂载到独立 DOM 容器；隐藏只切父容器 class，不卸载实例。
	 */
	let { path }: { path: string } = $props();

	let el = $state<HTMLDivElement | null>(null);
	let loading = $state(true);
	let loadError = $state(false);
	// 取当前 Provider 的 QueryClient：mount() 创建的组件根不继承外层 Svelte context
	const queryClient = getQueryClientContext();

	$effect(() => {
		const target = el;
		const loader = findRouteLoader(path);
		let cancelled = false;
		let instance: ReturnType<typeof mount> | null = null;

		loadError = false;

		if (!target) return;

		if (!loader) {
			// loader 缺失（路由已被移除 / 菜单与文件不同步）：不无限转圈，直接给出错误态
			loading = false;
			loadError = true;
			console.error(`[keep-alive] 未找到页面加载器: ${path}`);

			return;
		}

		loading = true;

		const fail = (error: unknown) => {
			if (cancelled) return;

			console.error(`[keep-alive] 页面加载失败: ${path}`, error);
			loadError = true;
			loading = false;
		};

		void loader()
			.then((module) => {
				if (cancelled || !el) return;

				try {
					instance = mount(module.default, {
						target: el,
						context: createRouteContext(path, queryClient)
					});
					loading = false;
				} catch (error) {
					fail(error);
				}
			})
			.catch(fail);

		return () => {
			cancelled = true;

			if (instance) {
				void unmount(instance);
				instance = null;
			}
		};
	});
</script>

<div class="relative h-full">
	{#if loadError}
		<div
			class="absolute inset-0 flex min-h-[50vh] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-8 text-center"
			role="alert"
		>
			<p class="font-medium">{t('common.loadError')}</p>
			<Button variant="outline" size="sm" class="mt-2" onclick={() => window.location.reload()}>
				{t('common.retry')}
			</Button>
		</div>
	{/if}
	{#if loading}
		<div
			class="absolute inset-0 flex min-h-[50vh] items-center justify-center gap-2 text-muted-foreground"
		>
			<Spinner class="size-5" />
		</div>
	{/if}
	<div bind:this={el} class={cn(loading ? 'invisible' : 'h-full')}></div>
</div>
