<script lang="ts">
	import { mount, unmount } from 'svelte';
	import { getQueryClientContext } from '@tanstack/svelte-query';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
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
	// 取当前 Provider 的 QueryClient：mount() 创建的组件根不继承外层 Svelte context
	const queryClient = getQueryClientContext();

	$effect(() => {
		const target = el;
		const loader = findRouteLoader(path);
		let cancelled = false;
		let instance: ReturnType<typeof mount> | null = null;

		if (!target || !loader) {
			loading = true;
			return;
		}

		loading = true;

		void loader().then((module) => {
			if (cancelled || !el) return;

			instance = mount(module.default, {
				target: el,
				context: createRouteContext(path, queryClient)
			});
			loading = false;
		});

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
	{#if loading}
		<div
			class="absolute inset-0 flex min-h-[50vh] items-center justify-center gap-2 text-muted-foreground"
		>
			<Spinner class="size-5" />
		</div>
	{/if}
	<div bind:this={el} class={cn(loading ? 'invisible' : 'h-full')}></div>
</div>
