<script lang="ts">
	import '../app.css';
	import { ModeWatcher } from 'mode-watcher';
	import { QueryClientProvider } from '@tanstack/svelte-query';
	import AppRoot from '#lib/components/app-root.svelte';
	import ProgressBar from '#lib/components/progress-bar.svelte';
	import { Toaster } from '#lib/components/ui/sonner/index.js';
	import { queryClient } from '#lib/query-client.js';
	import { bindAuthToApiClient } from '#lib/stores/auth-store.svelte.js';
	import { initDesignTheme } from '#lib/stores/design-theme-store.svelte.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// 将 auth-store 注入 api-client（解耦：api-client 借此读写 token / 触发退出）
	void bindAuthToApiClient();

	// 启动即恢复 8 项设计偏好并落到 <html>（主题色 / 圆角 / 色彩模式 / 路由动画等）
	initDesignTheme();
</script>

<QueryClientProvider client={queryClient}>
	<ModeWatcher />
	<ProgressBar />
	<AppRoot>
		{@render children()}
	</AppRoot>
	<Toaster position="top-center" richColors />
</QueryClientProvider>
