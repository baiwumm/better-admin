<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 个人标签输入（我的账户基本信息卡，对齐 React 端 TagInput）：
	 * 回车或点添加提交一个标签；最多 10 个、单项 trim 后 1-20 字符、重复忽略。
	 */
	const TAG_MAX_COUNT = 10;
	const TAG_MAX_LENGTH = 20;

	let {
		value = $bindable<string[]>([]),
		label,
		placeholder,
		disabled = false
	}: {
		value?: string[];
		label: string;
		placeholder?: string;
		disabled?: boolean;
	} = $props();

	let draft = $state('');
	let error = $state<string | null>(null);
	const inputId = $props.id();

	function commitDraft() {
		const tag = draft.trim();

		if (!tag) return;
		if (tag.length > TAG_MAX_LENGTH) {
			error = t('features.account.tags.tooLong', { max: TAG_MAX_LENGTH });

			return;
		}
		if (value.includes(tag)) {
			error = t('features.account.tags.duplicated');

			return;
		}
		if (value.length >= TAG_MAX_COUNT) {
			error = t('features.account.tags.tooMany', { max: TAG_MAX_COUNT });

			return;
		}

		value = [...value, tag];
		draft = '';
		error = null;
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			commitDraft();
		} else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
			value = value.slice(0, -1);
		}
	}
</script>

<Field.Field data-invalid={Boolean(error)}>
	<Field.Label for={inputId}>{label}</Field.Label>
	<InputGroup.Root>
		<InputGroup.Input
			id={inputId}
			{disabled}
			{placeholder}
			value={draft}
			oninput={(event: Event) => {
				draft = (event.currentTarget as HTMLInputElement).value;
				error = null;
			}}
			onkeydown={handleKeyDown}
		/>
		<InputGroup.Addon align="inline-end">
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				aria-label={t('features.account.tags.add')}
				disabled={disabled}
				onclick={commitDraft}
			>
				<Plus class="size-4" />
			</Button>
		</InputGroup.Addon>
	</InputGroup.Root>
	{#if error}
		<Field.Error>{error}</Field.Error>
	{:else if value.length > 0}
		<div class="flex flex-wrap items-center gap-1 pt-1">
			{#each value as tag (tag)}
				<Badge variant="secondary">
					{tag}
					<button
						type="button"
						class="ms-0.5 inline-flex size-4 items-center justify-center rounded-full hover:bg-muted disabled:opacity-50"
						aria-label={t('features.account.tags.remove', { tag })}
						disabled={disabled}
						onclick={() => (value = value.filter((item) => item !== tag))}
					>
						<X class="size-3" />
					</button>
				</Badge>
			{/each}
		</div>
	{/if}
</Field.Field>
