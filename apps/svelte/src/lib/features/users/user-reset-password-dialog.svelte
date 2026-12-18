<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import type { User } from '#lib/api-types.js';
	import { getUserErrorMessage, resetUserPassword } from './user-api.js';
	import { buildPasswordSchema } from '#lib/password-validation.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import PasswordField from '#lib/components/common/password-field.svelte';
	import { t } from '#lib/i18n/index.js';

	/** 重置密码弹窗（POST /users/:id/reset-password）：新密码按密码策略预检含用户名。 */
	let {
		open = $bindable(false),
		user,
		onSaved
	}: {
		open?: boolean;
		user: User | null;
		onSaved: () => void;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let newPassword = $state('');
	let confirmPassword = $state('');
	let errors = $state<Record<string, string>>({});

	$effect(() => {
		if (open) {
			newPassword = '';
			confirmPassword = '';
			errors = {};
			isPending = false;
		}
	});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending || !user) return;

		const parsed = z
			.object({
				newPassword: buildPasswordSchema(user.username),
				confirmPassword: z.string()
			})
			.safeParse({ newPassword, confirmPassword });

		if (!parsed.success) {
			const next: Record<string, string> = {};

			for (const issue of parsed.error.issues) {
				const field = String(issue.path[0] ?? '');

				if (field && !next[field]) next[field] = issue.message;
			}

			errors = next;

			return;
		}

		if (newPassword !== confirmPassword) {
			errors = { confirmPassword: 'confirmPasswordMismatch' };

			return;
		}

		errors = {};
		isPending = true;

		const promise = (async () => {
			await resetUserPassword(user.id, newPassword);
			onSaved();
			open = false;
		})();

		toast.promise(promise, {
			loading: t('features.users.resetPassword.saving'),
			success: t('features.users.resetPassword.success'),
			error: (error: unknown) => getUserErrorMessage(error)
		});
		void promise.then(
			() => {
				isPending = false;
			},
			() => {
				isPending = false;
			}
		);
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-md"
		closeLabel={t('common.close')}
		onEscapeKeydown={(event: KeyboardEvent) => event.preventDefault()}
		onInteractOutside={(event: PointerEvent) => event.preventDefault()}
	>
		<Dialog.Header>
			<Dialog.Title>{t('features.users.resetPassword.title')}</Dialog.Title>
		</Dialog.Header>
		<form
			id={formId}
			class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			novalidate
			onsubmit={handleSubmit}
		>
			<Field.FieldGroup class="gap-4">
				<p class="text-sm text-muted-foreground">
					{t('features.users.resetPassword.desc', {
						name: user ? user.displayName || user.username : ''
					})}
				</p>
				<PasswordField
					label={t('features.users.resetPassword.newPassword')}
					placeholder={t('features.users.form.passwordPlaceholder')}
					description={t('features.users.resetPassword.passwordHint')}
					error={errors.newPassword
						? t(`features.users.form.password.${errors.newPassword}`)
						: undefined}
					bind:value={newPassword}
				/>
				<PasswordField
					label={t('features.users.resetPassword.confirmPassword')}
					placeholder={t('features.users.resetPassword.confirmPassword')}
					error={errors.confirmPassword
						? t('features.users.form.confirmPasswordMismatch')
						: undefined}
					bind:value={confirmPassword}
				/>
			</Field.FieldGroup>
		</form>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.users.resetPassword.saving')}
				{:else}
					{t('features.users.resetPassword.submit')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
