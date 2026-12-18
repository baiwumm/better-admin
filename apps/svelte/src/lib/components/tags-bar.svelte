<script lang="ts">
	import { tick } from 'svelte';
	import { goto } from '$app/navigation';
	import ArrowLeftToLine from '@lucide/svelte/icons/arrow-left-to-line';
	import ArrowRightToLine from '@lucide/svelte/icons/arrow-right-to-line';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import CircleX from '@lucide/svelte/icons/circle-x';
	import Pin from '@lucide/svelte/icons/pin';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import SquareX from '@lucide/svelte/icons/square-x';
	import X from '@lucide/svelte/icons/x';
	import MenuIcon from '#lib/components/menu-icon.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { t } from '#lib/i18n/index.js';
	import { flattenLeafMenus } from '#lib/menu-utils.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import { findRouteStaticMeta } from '#lib/route-meta.js';
	import { tabsStore } from '#lib/stores/tabs-store.svelte.js';
	import { isPinnedTab, type TabMetaSnapshot } from '#lib/tabs-model.js';
	import { cn } from '#lib/utils.js';
	import type { MenuNode } from '#lib/api-types.js';

	/**
	 * 多标签页栏（对齐 React TagsBar 功能口径）：
	 * - 固定控制台标签、关闭热区、中键关闭、右键菜单、横向滚动、拖拽排序、键盘可达；
	 * - 标签数据来自 tabs-store，标题优先取菜单实时标题（语言切换即更新），
	 *   其次标题快照 / 路由静态兜底；显隐由偏好设置 showTabs 控制（本组件被条件渲染）。
	 */
	let { menuTree, pathname }: { menuTree: MenuNode[]; pathname: string } = $props();

	let scrollEl = $state<HTMLDivElement | null>(null);
	let rootEl = $state<HTMLElement | null>(null);
	let canLeft = $state(false);
	let canRight = $state(false);
	let dragPath = $state<string | null>(null);
	let dragMoved = $state(false);
	let keyboardDrag = $state<{ path: string; startIndex: number } | null>(null);

	let ctxOpen = $state(false);
	let ctxTarget = $state<string | null>(null);
	let ctxPos = $state({ x: 0, y: 0 });

	const paths = $derived(tabsStore.paths);
	const metaMap = $derived(tabsStore.meta);

	const liveMeta = $derived.by(() => {
		const map: Record<string, TabMetaSnapshot> = {};

		for (const node of flattenLeafMenus(menuTree)) {
			if (!node.to) continue;
			map[node.to] = { title: getMenuLabel(node, t), icon: node.icon };
		}

		return map;
	});

	function titleOf(path: string): string | null {
		const live = liveMeta[path]?.title;
		const cached = metaMap[path]?.title;

		if (live) return live;
		if (cached) return cached;

		const routeStatic = findRouteStaticMeta(path);

		if (routeStatic) return t(routeStatic.titleKey);

		return isPinnedTab(path) ? t('menu.pageTitle.console') : null;
	}

	function iconOf(path: string): string | undefined {
		return liveMeta[path]?.icon ?? metaMap[path]?.icon ?? findRouteStaticMeta(path)?.icon;
	}

	function updateScrollState() {
		const el = scrollEl;

		if (!el) {
			canLeft = false;
			canRight = false;
			return;
		}

		const max = el.scrollWidth - el.clientWidth;

		canLeft = max > 1 && el.scrollLeft > 1;
		canRight = max > 1 && el.scrollLeft < max - 1;
	}

	$effect(() => {
		const el = scrollEl;

		if (!el) return;

		updateScrollState();

		const onScroll = () => updateScrollState();
		// 标签增减只改变内容 ul 的宽度、不改变外层容器尺寸，需同时观察内容元素
		const onWheel = (event: WheelEvent) => {
			if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
			if (el.scrollWidth <= el.clientWidth) return;
			event.preventDefault();
			el.scrollLeft += event.deltaY;
		};

		el.addEventListener('scroll', onScroll, { passive: true });
		el.addEventListener('wheel', onWheel, { passive: false });
		window.addEventListener('resize', onScroll);

		const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(onScroll) : null;

		observer?.observe(el);
		if (el.firstElementChild instanceof Element) observer?.observe(el.firstElementChild);

		return () => {
			el.removeEventListener('scroll', onScroll);
			el.removeEventListener('wheel', onWheel);
			window.removeEventListener('resize', onScroll);
			observer?.disconnect();
		};
	});

	// 激活标签自动滚入视区
	$effect(() => {
		void pathname;
		void paths.length;

		const active = rootEl?.querySelector<HTMLElement>('[data-tab-active="true"]');

		active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	});

	function scrollByStep(direction: -1 | 1) {
		scrollEl?.scrollBy({ left: direction * 160, behavior: 'smooth' });
	}

	function handleSelect(path: string) {
		if (dragMoved || path === pathname) return;

		void goto(path);
	}

	function navigateToRedirect(redirect: string | null) {
		if (redirect) void goto(redirect);
	}

	function handleClose(path: string) {
		if (isPinnedTab(path)) return;

		navigateToRedirect(tabsStore.closePath(path, pathname));
	}

	function openContextAt(x: number, y: number, path: string) {
		ctxTarget = path;
		ctxPos = { x, y };
		ctxOpen = true;
	}

	function handleContextMenu(event: MouseEvent, path: string) {
		event.preventDefault();
		openContextAt(event.clientX, event.clientY, path);
	}

	async function focusTab(path: string) {
		await tick();

		const target = Array.from(rootEl?.querySelectorAll<HTMLElement>('[data-tab-key]') ?? []).find(
			(element) => element.dataset.tabKey === path
		);

		target?.querySelector<HTMLElement>('button')?.focus();
	}

	function handleTabKeydown(event: KeyboardEvent, path: string) {
		if (event.key === 'F10' && event.shiftKey) {
			event.preventDefault();
			event.stopPropagation();

			const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();

			openContextAt(rect.left + rect.width / 2, rect.top + rect.height / 2, path);

			return;
		}

		// 键盘排序对齐 React dnd-kit KeyboardSensor：空格 / 回车拾起，
		// 左右方向键移动，空格 / 回车放下，Esc 取消并回到拾起前位置。
		if (isPinnedTab(path)) return;

		const active = keyboardDrag?.path === path;

		if (!active) {
			if (event.key === ' ' || event.key === 'Enter') {
				event.preventDefault();
				event.stopPropagation();
				keyboardDrag = { path, startIndex: paths.indexOf(path) };
			}

			return;
		}

		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
			event.preventDefault();
			event.stopPropagation();

			const current = paths.indexOf(path);
			const next = current + (event.key === 'ArrowLeft' ? -1 : 1);

			if (next < 1 || next >= paths.length) return;

			tabsStore.moveTab(path, next);
			void focusTab(path);

			return;
		}

		if (event.key === ' ' || event.key === 'Enter') {
			event.preventDefault();
			event.stopPropagation();
			keyboardDrag = null;

			return;
		}

		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();

			const startIndex = keyboardDrag?.startIndex ?? -1;

			keyboardDrag = null;

			if (startIndex >= 0) {
				tabsStore.moveTab(path, startIndex);
				void focusTab(path);
			}
		}
	}

	function handleDragStart(event: DragEvent, path: string) {
		if (isPinnedTab(path)) {
			event.preventDefault();
			return;
		}

		keyboardDrag = null;
		dragPath = path;
		dragMoved = false;
		event.dataTransfer?.setData('text/plain', path);

		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
	}

	function handleDragOver(event: DragEvent) {
		if (!dragPath) return;

		event.preventDefault();

		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
	}

	function handleDrop(event: DragEvent, targetPath: string) {
		event.preventDefault();

		const fromPath = dragPath;

		dragPath = null;

		if (!fromPath || fromPath === targetPath) return;

		const targetIndex = paths.indexOf(targetPath);

		if (targetIndex < 0) return;

		dragMoved = true;
		tabsStore.moveTab(fromPath, targetIndex);
		setTimeout(() => {
			dragMoved = false;
		}, 0);
	}

	function handleDragEnd() {
		dragPath = null;
		setTimeout(() => {
			dragMoved = false;
		}, 0);
	}

	const ctxAbility = $derived.by(() => {
		const target = ctxTarget;
		const list = paths;

		if (!target || !list.includes(target)) return null;

		if (isPinnedTab(target)) {
			return { refresh: true, close: false, left: false, right: false, others: false, all: false };
		}

		const index = list.indexOf(target);

		return {
			refresh: true,
			close: true,
			all: true,
			left: list.slice(0, index).some((path) => !isPinnedTab(path)),
			right: list.slice(index + 1).some((path) => !isPinnedTab(path)),
			others: list.some((path) => path !== target && !isPinnedTab(path))
		};
	});

	function handleMenuAction(action: string) {
		const target = ctxTarget;

		if (!target) return;

		switch (action) {
			case 'refresh':
				tabsStore.refreshPath(target);
				break;
			case 'close':
				navigateToRedirect(tabsStore.closePath(target, pathname));
				break;
			case 'close-left':
				navigateToRedirect(tabsStore.closeLeft(target, pathname));
				break;
			case 'close-right':
				navigateToRedirect(tabsStore.closeRight(target, pathname));
				break;
			case 'close-others':
				navigateToRedirect(tabsStore.closeOthers(target, pathname));
				break;
			case 'close-all':
				navigateToRedirect(tabsStore.closeAll(pathname));
				break;
		}
	}
</script>

<nav
	bind:this={rootEl}
	class="flex h-10 shrink-0 items-center gap-1 border-b border-border bg-card px-2"
	aria-label={t('layout.prefs.showTabs.label')}
>
	<Button
		type="button"
		variant="ghost"
		size="icon-xs"
		class="hidden shrink-0 text-muted-foreground disabled:opacity-40 md:inline-flex"
		aria-label={t('layout.tags.scrollLeft')}
		disabled={!canLeft}
		onclick={() => scrollByStep(-1)}
	>
		<ChevronLeft />
	</Button>

	<div
		bind:this={scrollEl}
		class="min-w-0 flex-1 [scrollbar-width:none] overflow-x-auto [&::-webkit-scrollbar]:hidden"
	>
		<ul class="flex w-max items-center gap-1 px-0.5 py-1.5">
			{#each paths as path (path)}
				{@const pinned = isPinnedTab(path)}
				{@const active = path === pathname}
				{@const title = titleOf(path)}
				{@const icon = iconOf(path)}
				<li
					class={cn(
						'flex shrink-0 items-center rounded-md',
						!pinned && 'cursor-grab',
						(dragPath === path || keyboardDrag?.path === path) && 'opacity-60',
						keyboardDrag?.path === path && 'ring-2 ring-ring ring-offset-1',
						pinned && 'cursor-default'
					)}
					data-tab-enter="true"
					data-tab-item="true"
					data-tab-key={path}
					draggable={!pinned}
					ondragstart={(event) => handleDragStart(event, path)}
					ondragover={handleDragOver}
					ondrop={(event) => handleDrop(event, path)}
					ondragend={handleDragEnd}
				>
					<div
						class={cn(
							'inline-flex h-7 max-w-44 min-w-0 items-center rounded-md border text-xs transition-colors',
							active
								? 'border-primary/40 bg-primary/10 text-primary'
								: 'border-border bg-background text-foreground hover:bg-muted'
						)}
						data-tab-active={active}
					>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							class="h-full min-w-0 gap-1.5 rounded-md px-2.5 hover:bg-transparent"
							aria-current={active ? 'page' : undefined}
							onclick={() => handleSelect(path)}
							onkeydown={(event: KeyboardEvent) => handleTabKeydown(event, path)}
							onauxclick={(event: MouseEvent) => {
								if (event.button === 1 && !pinned) {
									event.preventDefault();
									handleClose(path);
								}
							}}
							oncontextmenu={(event: MouseEvent) => handleContextMenu(event, path)}
						>
							{#if icon}
								<MenuIcon name={icon} class="size-3.5 shrink-0" />
							{/if}
							{#if title !== null}
								<span class="truncate text-xs">{title}</span>
							{:else}
								<Skeleton class="h-3 w-14 rounded-full" />
							{/if}
						</Button>
						{#if pinned}
							<span class="flex items-center pe-2 text-muted-foreground">
								<Pin class="size-3.5 shrink-0" />
							</span>
						{:else if title !== null}
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								class="-ms-1 me-1 size-4 min-w-0 rounded-full p-0 opacity-50 transition-opacity hover:bg-muted hover:opacity-100 focus-visible:opacity-100"
								aria-label={t('layout.tags.closeNamed', { title })}
								data-tab-close="true"
								onpointerdown={(event: PointerEvent) => event.stopPropagation()}
								onpointerup={(event: PointerEvent) => event.stopPropagation()}
								onclick={(event: MouseEvent) => {
									event.preventDefault();
									event.stopPropagation();
									handleClose(path);
								}}
								onkeydown={(event: KeyboardEvent) => {
									if (event.key === 'Enter' || event.key === ' ') {
										event.preventDefault();
										event.stopPropagation();
										handleClose(path);
									}
								}}
							>
								<X />
							</Button>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	</div>

	<Button
		type="button"
		variant="ghost"
		size="icon-xs"
		class="hidden shrink-0 text-muted-foreground disabled:opacity-40 md:inline-flex"
		aria-label={t('layout.tags.scrollRight')}
		disabled={!canRight}
		onclick={() => scrollByStep(1)}
	>
		<ChevronRight />
	</Button>
</nav>

<DropdownMenu.Root bind:open={ctxOpen}>
	<DropdownMenu.Trigger
		aria-hidden="true"
		tabindex={-1}
		class="pointer-events-none fixed size-px opacity-0"
		style={`left: ${ctxPos.x}px; top: ${ctxPos.y}px;`}
	></DropdownMenu.Trigger>
	<DropdownMenu.Content class="min-w-40" align="start">
		<DropdownMenu.Group>
			<DropdownMenu.Item
				disabled={!ctxAbility?.refresh}
				onSelect={() => handleMenuAction('refresh')}
			>
				<RefreshCw class="size-4" />
				{t('layout.tags.refresh')}
			</DropdownMenu.Item>
			<DropdownMenu.Item
				disabled={!ctxAbility?.left}
				onSelect={() => handleMenuAction('close-left')}
			>
				<ArrowLeftToLine class="size-4" />
				{t('layout.tags.closeLeft')}
			</DropdownMenu.Item>
			<DropdownMenu.Item
				disabled={!ctxAbility?.right}
				onSelect={() => handleMenuAction('close-right')}
			>
				<ArrowRightToLine class="size-4" />
				{t('layout.tags.closeRight')}
			</DropdownMenu.Item>
			<DropdownMenu.Item
				disabled={!ctxAbility?.others}
				onSelect={() => handleMenuAction('close-others')}
			>
				<SquareX class="size-4" />
				{t('layout.tags.closeOthers')}
			</DropdownMenu.Item>
			<DropdownMenu.Item disabled={!ctxAbility?.all} onSelect={() => handleMenuAction('close-all')}>
				<CircleX class="size-4" />
				{t('layout.tags.closeAll')}
			</DropdownMenu.Item>
		</DropdownMenu.Group>

		<DropdownMenu.Separator />

		<DropdownMenu.Group>
			<DropdownMenu.Item
				variant="destructive"
				disabled={!ctxAbility?.close}
				onSelect={() => handleMenuAction('close')}
			>
				<X class="size-4" />
				{t('layout.tags.close')}
			</DropdownMenu.Item>
		</DropdownMenu.Group>
	</DropdownMenu.Content>
</DropdownMenu.Root>
