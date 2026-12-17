<script lang="ts">
	import type { DeptTreeNode } from '#lib/api-types.js';
	import X from '@lucide/svelte/icons/x';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 组织树下拉选择器（前缀符号表达树形层级，对齐 React 端 DeptTreeSelect）：
	 * 全角空格逐级缩进、非顶级以「└ 」标记层级；有编码展示「名称(编码)」；
	 * 有负责人时展示小尺寸头像；selfId 传入时禁选自身及后代；停用组织禁选。
	 * clearable 开启时值非空可在右侧一键清空（父级选择器回退「顶级组织」）。
	 */
	interface DeptOption {
		id: string;
		label: string;
		disabled: boolean;
		avatar: { src?: string; alt: string } | null;
	}

	function buildOptions(tree: DeptTreeNode[], selfId: string | null): DeptOption[] {
		const options: DeptOption[] = [];

		const walk = (nodes: DeptTreeNode[], level: number, underSelf: boolean) => {
			for (const node of nodes) {
				const isSelf = node.id === selfId;
				const disabled = node.status !== 'enabled' || underSelf || isSelf;
				const prefix = '　'.repeat(level) + (level > 0 ? '└ ' : '');
				const label = node.code ? `${node.name}(${node.code})` : node.name;
				const avatar = node.leaderName
					? { src: node.leaderAvatar ?? undefined, alt: node.leaderName }
					: null;

				options.push({ id: node.id, label: prefix + label, disabled, avatar });
				walk(node.children, level + 1, underSelf || isSelf);
			}
		};

		walk(tree, 0, false);

		return options;
	}

	let {
		value,
		onChange,
		tree,
		selfId = null,
		isLoading = false,
		ariaLabel,
		class: className,
		disabled = false,
		invalid = false,
		showLabel = false,
		label = '',
		hint = '',
		invalidMessage = '',
		clearable = false
	}: {
		value: string;
		onChange: (key: string) => void;
		tree: DeptTreeNode[];
		selfId?: string | null;
		isLoading?: boolean;
		ariaLabel: string;
		class?: string;
		disabled?: boolean;
		invalid?: boolean;
		showLabel?: boolean;
		label?: string;
		hint?: string;
		invalidMessage?: string;
		clearable?: boolean;
	} = $props();

	const options = $derived(buildOptions(tree, selfId));
	const selectItems = $derived(
		options.map((option) => ({
			value: option.id,
			label: option.label,
			disabled: option.disabled
		}))
	);
	const fieldLabel = $derived(label || t('features.posts.form.dept'));
</script>

<!-- 自定义字段组件：根为 Field.Field，由调用方放在 Field.FieldGroup 内使用 -->
<Field.Field data-invalid={invalid} class={className}>
	{#if showLabel}
		<Field.FieldLabel>{fieldLabel}</Field.FieldLabel>
	{/if}
	<div class="flex items-center gap-1.5">
		<Select.Root
			type="single"
			value={value || ''}
			items={selectItems}
			{disabled}
			onValueChange={(next: string) => onChange(next)}
		>
			<Select.Trigger aria-label={ariaLabel} class="min-w-0 flex-1" aria-invalid={invalid}>
				<Select.Value placeholder={t('features.org.deptTreeSelect.placeholder')} />
				{#if isLoading}
					<Spinner class="size-4" />
				{/if}
			</Select.Trigger>
			<Select.Content>
				<Select.Group>
					{#each options as option (option.id)}
						<Select.Item value={option.id} label={option.label} disabled={option.disabled}>
							<span class="flex min-w-0 items-center gap-1.5">
								{#if option.avatar}
									<Avatar.Root size="sm" class="shrink-0">
										{#if option.avatar.src}
											<Avatar.Image alt={option.avatar.alt} src={option.avatar.src} />
										{/if}
										<Avatar.Fallback>{option.avatar.alt.slice(0, 1)}</Avatar.Fallback>
									</Avatar.Root>
								{/if}
								<span class="block truncate">{option.label}</span>
							</span>
						</Select.Item>
					{/each}
				</Select.Group>
			</Select.Content>
		</Select.Root>
		{#if clearable && value && !disabled}
			<Button
				type="button"
				variant="outline"
				size="icon"
				aria-label={t('common.close')}
				onclick={() => onChange('')}
			>
				<X />
			</Button>
		{/if}
	</div>
	{#if hint}
		<Field.Description>{hint}</Field.Description>
	{/if}
	{#if invalid}
		<Field.Error>
			{invalidMessage || t('features.posts.form.deptRequired')}
		</Field.Error>
	{/if}
</Field.Field>
