<script lang="ts">
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 通用确认弹窗（对齐 React 端 ConfirmDialog 语义）：
	 * - 简单确认 / destructive 危险样式 / confirmKeyword 强确认（输入匹配才能确认）；
	 * - onConfirm 抛错时不关闭弹窗（错误提示由调用方负责）。
	 */
	let {
		open = $bindable(false),
		title,
		description,
		confirmText,
		cancelText,
		destructive = false,
		isLoading = false,
		confirmKeyword,
		keywordLabel,
		onConfirm
	}: {
		open?: boolean;
		title: string;
		description?: string | null;
		confirmText?: string;
		cancelText?: string;
		destructive?: boolean;
		isLoading?: boolean;
		confirmKeyword?: string;
		keywordLabel?: string;
		onConfirm: () => void | Promise<void>;
	} = $props();

	let isPending = $state(false);
	let keywordInput = $state('');

	$effect(() => {
		if (open) {
			keywordInput = '';
		}
	});

	const keywordMatched = $derived(!confirmKeyword || keywordInput === confirmKeyword);
	const busy = $derived(isPending || isLoading);

	async function handleConfirm() {
		if (!keywordMatched || busy) return;
		isPending = true;

		try {
			await onConfirm();
			open = false;
		} catch {
			// 失败不关闭（消费方 toast 错误），保持当前弹窗上下文
		} finally {
			isPending = false;
		}
	}
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Content class="sm:max-w-100">
		<AlertDialog.Header>
			<AlertDialog.Title>{title}</AlertDialog.Title>
			{#if description}
				<AlertDialog.Description>{description}</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		{#if confirmKeyword}
			<Field.Field class="mt-1">
				<Field.Label for="confirm-dialog-keyword">
					{keywordLabel ?? t('common.confirmDialog.keywordHint', { keyword: confirmKeyword })}
				</Field.Label>
				<Input
					id="confirm-dialog-keyword"
					autocomplete="off"
					placeholder={confirmKeyword}
					bind:value={keywordInput}
				/>
				<Field.Description>
					{keywordLabel ?? t('common.confirmDialog.keywordHint', { keyword: confirmKeyword })}
				</Field.Description>
			</Field.Field>
		{/if}
		<AlertDialog.Footer>
			<Button variant="outline" disabled={busy} onclick={() => (open = false)}>
				{cancelText ?? t('common.cancel')}
			</Button>
			<Button
				variant={destructive ? 'destructive' : 'default'}
				disabled={!keywordMatched || busy}
				onclick={() => void handleConfirm()}
			>
				{#if busy}
					<Spinner class="size-4" />
				{/if}
				{confirmText ?? t('common.confirm')}
			</Button>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
