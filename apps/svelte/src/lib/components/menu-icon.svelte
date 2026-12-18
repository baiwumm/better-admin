<script lang="ts">
	import type { Component } from 'svelte';
	import { FALLBACK_MENU_ICON, getMenuIcon, loadMenuIcon } from '#lib/icon-map.js';

	type IconComponent = Component<{ class?: string }>;

	let { name, class: className }: { name?: string | null; class?: string } = $props();

	/** 动态加载到的图标组件（静态清单命中或加载失败时保持 null，走 getMenuIcon 同步回退） */
	let loaded = $state<IconComponent | null>(null);

	$effect(() => {
		let cancelled = false;
		const currentName = name ?? '';

		loaded = null;

		if (!currentName) return;

		// 静态映射命中时无需异步加载；其余名称按需加载 lucide chunk
		if (getMenuIcon(currentName) !== FALLBACK_MENU_ICON) return;

		void loadMenuIcon(currentName).then((component) => {
			if (!cancelled && component) loaded = component;
		});

		return () => {
			cancelled = true;
		};
	});

	const Icon = $derived(loaded ?? getMenuIcon(name));
</script>

<Icon class={className} />
