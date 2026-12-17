<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Camera from '@lucide/svelte/icons/camera';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { AccountProfile } from '#lib/api-types.js';
	import {
		deleteAccountAvatar,
		getAccountErrorMessage,
		type OnAccountProfileSaved
	} from '../account-api.js';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	/** 头像卡：当前头像 + 更换（选择图片 → 裁剪上传）/ 删除。 */
	let {
		profile,
		onSaved,
		onPickImage
	}: {
		profile: AccountProfile;
		onSaved: OnAccountProfileSaved;
		onPickImage: (file: File) => void;
	} = $props();

	let fileInput = $state<HTMLInputElement | null>(null);
	let isDeleting = $state(false);

	async function handleDelete() {
		isDeleting = true;

		try {
			const updated = await deleteAccountAvatar();

			toast.success(t('features.account.avatar.deleteSuccess'));
			onSaved(updated);
		} catch (error) {
			toast.error(getAccountErrorMessage(error));
		} finally {
			isDeleting = false;
		}
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="font-bold">{t('features.account.avatar.cardTitle')}</Card.Title>
	</Card.Header>
	<Card.Content>
		<div class="flex items-center gap-4">
			{#key profile.avatar ?? 'fallback'}
				<Avatar.Root size="lg" class="shrink-0">
					{#if profile.avatar}
						<Avatar.Image alt={profile.displayName} src={profile.avatar} />
					{/if}
					<Avatar.Fallback>{profile.displayName.slice(0, 1)}</Avatar.Fallback>
				</Avatar.Root>
			{/key}
			<div class="flex items-center gap-2">
				<Button
					size="sm"
					variant="outline"
					disabled={isDeleting}
					onclick={() => fileInput?.click()}
				>
					<Camera data-icon="inline-start" />
					{t('features.account.avatar.change')}
				</Button>
				{#if profile.avatar}
					<Button
						size="sm"
						variant="destructive"
						disabled={isDeleting}
						onclick={() => void handleDelete()}
					>
						{#if isDeleting}
							<Spinner data-icon="inline-start" />
						{:else}
							<Trash2 data-icon="inline-start" />
						{/if}
						{t('features.account.avatar.delete')}
					</Button>
				{/if}
			</div>
		</div>
	</Card.Content>
	<Card.Footer>
		<Card.Description class="text-xs">
			{t('features.account.avatar.cardDescription')}
		</Card.Description>
	</Card.Footer>
	<!-- 例外登记：隐藏原生 file input，文件选择由 Button 触发，无 shadcn-svelte 等价物 -->
	<input
		bind:this={fileInput}
		aria-hidden="true"
		tabindex={-1}
		accept="image/webp,image/png,image/jpeg"
		class="hidden"
		type="file"
		onchange={(event) => {
			const input = event.currentTarget;
			const file = input.files?.[0];

			input.value = '';
			if (file) onPickImage(file);
		}}
	/>
</Card.Root>
