<script lang="ts">
	import { untrack } from 'svelte';
	import { Editor } from '@tiptap/core';
	import { StarterKit } from '@tiptap/starter-kit';
	import Bold from '@lucide/svelte/icons/bold';
	import Heading2 from '@lucide/svelte/icons/heading-2';
	import Italic from '@lucide/svelte/icons/italic';
	import List from '@lucide/svelte/icons/list';
	import ListOrdered from '@lucide/svelte/icons/list-ordered';
	import Quote from '@lucide/svelte/icons/quote';
	import Redo2 from '@lucide/svelte/icons/redo-2';
	import Strikethrough from '@lucide/svelte/icons/strikethrough';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 富文本编辑器（Tiptap v3 + StarterKit，对齐 React 端 RichTextEditor，契约 v1.7.0）。
	 *
	 * - 受控 value/onChange（HTML 字符串）；StarterKit schema 白名单约束节点，
	 *   粘贴的超纲内容会被过滤；渲染端另经 DOMPurify 消毒（见 sanitizeNoticeHtml）；
	 * - 工具栏：加粗/斜体/删除线/标题/无序列表/有序列表/引用/撤销/重做；
	 * - Tiptap 实例非 Svelte 响应式：以 revision 计数驱动工具栏 active/undo 状态刷新。
	 */
	let {
		value = $bindable(''),
		onChange,
		ariaLabel,
		class: className
	}: {
		value: string;
		onChange: (html: string) => void;
		/** 无障碍标签 */
		ariaLabel?: string;
		class?: string;
	} = $props();

	let element = $state<HTMLDivElement | null>(null);
	let editor = $state.raw<Editor | null>(null);
	let revision = $state(0);

	const EDITOR_CLASS =
		'notice-prose min-h-40 max-h-72 overflow-y-auto rounded-lg border border-border bg-background px-3 py-2 text-sm outline-hidden';

	// 仅随挂载元素重建实例；value / ariaLabel 取初始快照（后续外部更新走下方同步 effect）
	$effect(() => {
		const target = element;

		if (!target) return;

		const initialValue = untrack(() => value);
		const label = untrack(() => ariaLabel ?? '');
		const instance = new Editor({
			element: target,
			extensions: [StarterKit],
			content: initialValue || '',
			editorProps: {
				attributes: {
					'aria-label': label,
					class: EDITOR_CLASS
				}
			},
			onUpdate: ({ editor: current }) => {
				revision += 1;
				onChange(current.isEmpty ? '' : current.getHTML());
			},
			onSelectionUpdate: () => {
				revision += 1;
			},
			onTransaction: () => {
				revision += 1;
			}
		});

		editor = instance;

		return () => {
			editor = null;
			instance.destroy();
		};
	});

	// 外部 value 变化（编辑回显 / 重置）时同步进编辑器
	$effect(() => {
		const nextValue = value;
		const current = editor;

		if (!current) return;

		const html = current.isEmpty ? '' : current.getHTML();

		if (nextValue !== html) {
			current.commands.setContent(nextValue || '', { emitUpdate: false });
			revision += 1;
		}
	});

	const activeState = $derived.by(() => {
		void revision;
		const instance = editor;

		if (!instance) {
			return {
				bold: false,
				italic: false,
				strike: false,
				heading: false,
				bulletList: false,
				orderedList: false,
				blockquote: false,
				canUndo: false,
				canRedo: false
			};
		}

		return {
			bold: instance.isActive('bold'),
			italic: instance.isActive('italic'),
			strike: instance.isActive('strike'),
			heading: instance.isActive('heading', { level: 2 }),
			bulletList: instance.isActive('bulletList'),
			orderedList: instance.isActive('orderedList'),
			blockquote: instance.isActive('blockquote'),
			canUndo: instance.can().undo(),
			canRedo: instance.can().redo()
		};
	});

	const toolbarButtons = $derived.by(() => {
		const instance = editor;

		return [
			{
				key: 'bold',
				active: activeState.bold,
				disabled: !instance,
				label: t('features.notices.editor.bold'),
				run: () => instance?.chain().focus().toggleBold().run()
			},
			{
				key: 'italic',
				active: activeState.italic,
				disabled: !instance,
				label: t('features.notices.editor.italic'),
				run: () => instance?.chain().focus().toggleItalic().run()
			},
			{
				key: 'strike',
				active: activeState.strike,
				disabled: !instance,
				label: t('features.notices.editor.strike'),
				run: () => instance?.chain().focus().toggleStrike().run()
			},
			{
				key: 'heading',
				active: activeState.heading,
				disabled: !instance,
				label: t('features.notices.editor.heading'),
				run: () => instance?.chain().focus().toggleHeading({ level: 2 }).run()
			},
			{
				key: 'bulletList',
				active: activeState.bulletList,
				disabled: !instance,
				label: t('features.notices.editor.bulletList'),
				run: () => instance?.chain().focus().toggleBulletList().run()
			},
			{
				key: 'orderedList',
				active: activeState.orderedList,
				disabled: !instance,
				label: t('features.notices.editor.orderedList'),
				run: () => instance?.chain().focus().toggleOrderedList().run()
			},
			{
				key: 'blockquote',
				active: activeState.blockquote,
				disabled: !instance,
				label: t('features.notices.editor.quote'),
				run: () => instance?.chain().focus().toggleBlockquote().run()
			},
			{
				key: 'undo',
				active: false,
				disabled: !instance || !activeState.canUndo,
				label: t('features.notices.editor.undo'),
				run: () => instance?.chain().focus().undo().run()
			},
			{
				key: 'redo',
				active: false,
				disabled: !instance || !activeState.canRedo,
				label: t('features.notices.editor.redo'),
				run: () => instance?.chain().focus().redo().run()
			}
		];
	});
</script>

<div class={cn('flex flex-col gap-2', className)}>
	<div class="flex flex-wrap items-center gap-1 rounded-lg border border-border p-1">
		{#each toolbarButtons as button (button.key)}
			<Button
				type="button"
				size="icon-sm"
				variant={button.active ? 'secondary' : 'ghost'}
				aria-label={button.label}
				aria-pressed={button.active}
				title={button.label}
				disabled={button.disabled}
				onclick={button.run}
			>
				{#if button.key === 'bold'}
					<Bold class="size-3.5" />
				{:else if button.key === 'italic'}
					<Italic class="size-3.5" />
				{:else if button.key === 'strike'}
					<Strikethrough class="size-3.5" />
				{:else if button.key === 'heading'}
					<Heading2 class="size-3.5" />
				{:else if button.key === 'bulletList'}
					<List class="size-3.5" />
				{:else if button.key === 'orderedList'}
					<ListOrdered class="size-3.5" />
				{:else if button.key === 'blockquote'}
					<Quote class="size-3.5" />
				{:else if button.key === 'undo'}
					<Undo2 class="size-3.5" />
				{:else if button.key === 'redo'}
					<Redo2 class="size-3.5" />
				{/if}
			</Button>
		{/each}
	</div>
	<div bind:this={element}></div>
</div>
