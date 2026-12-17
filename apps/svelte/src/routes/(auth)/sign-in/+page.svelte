<script lang="ts">
	import Dices from '@lucide/svelte/icons/dices';
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import Lock from '@lucide/svelte/icons/lock';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import User from '@lucide/svelte/icons/user';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from 'svelte-sonner';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { getErrorMessage, t } from '#lib/i18n/index.js';
	import { ApiClientError } from '#lib/api-client.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import type { DemoLoginKind } from '#lib/api-types.js';

	/** 登录回跳地址校验：仅允许站内绝对路径（以 / 开头且非协议相对 //），防开放重定向。 */
	function isSafeRedirect(target: string): boolean {
		return target.startsWith('/') && !target.startsWith('//');
	}

	const redirectTo = $derived(page.url.searchParams.get('redirect') ?? undefined);

	let showPassword = $state(false);
	let remember = $state(true);
	let demoKind = $state<DemoLoginKind | null>(null);
	let username = $state('');
	let password = $state('');
	let usernameError = $state('');
	let passwordError = $state('');
	let formError = $state('');

	const isLoading = $derived(authStore.isLoading);

	async function finishSignIn() {
		if (redirectTo && isSafeRedirect(redirectTo)) {
			await goto(redirectTo, { replace: true });
		} else {
			await goto('/', { replace: true });
		}
	}

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		usernameError = username.trim() ? '' : t('auth.signIn.usernameRequired');
		passwordError = password ? '' : t('auth.signIn.passwordRequired');
		formError = '';

		if (usernameError || passwordError) return;

		try {
			await authStore.login(username, password, remember);
			toast.success(remember ? t('auth.signIn.remembered') : t('auth.signIn.welcomeBack'));
			await finishSignIn();
		} catch (error) {
			const code = error instanceof ApiClientError ? error.code : undefined;
			const fallback = t('auth.signIn.failed');
			const message =
				code === 'INVALID_CREDENTIALS'
					? getErrorMessage('errors.auth.invalidCredentials', fallback)
					: code === 'USER_DISABLED'
						? getErrorMessage('errors.auth.userDisabled', fallback)
						: error instanceof Error
							? error.message
							: fallback;

			formError = message;
			toast.error(message);
		}
	}

	async function handleDemoLogin(kind: DemoLoginKind) {
		demoKind = kind;
		formError = '';

		try {
			const user = await authStore.demoLogin(kind);

			toast.success(t('auth.signIn.demoWelcome', { name: user.displayName }));
			await finishSignIn();
		} catch (error) {
			const message =
				error instanceof ApiClientError && error.status === 404
					? t('auth.signIn.demoUnavailable')
					: error instanceof Error
						? error.message
						: t('auth.signIn.failed');

			formError = message;
			toast.error(message);
		} finally {
			demoKind = null;
		}
	}
</script>

<div
	class="sign-in-card w-full max-w-sm rounded-3xl border border-border bg-card/80 p-6 text-card-foreground shadow-sm backdrop-blur sm:max-w-md sm:p-8"
>
	<div class="mb-7 flex flex-col gap-2">
		<h1 class="text-2xl font-bold tracking-tight">{t('auth.signIn.welcome')}</h1>
		<p class="text-sm text-muted-foreground">{t('auth.signIn.subtitle')}</p>
	</div>

	<form class="flex flex-col gap-4" novalidate onsubmit={handleSubmit}>
		<Field.FieldGroup class="gap-4">
			<Field.Field class="sign-in-field" data-invalid={Boolean(usernameError)}>
				<Field.FieldLabel for="signin-username">{t('auth.signIn.username')}</Field.FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon>
						<User class="size-4" />
					</InputGroup.Addon>
					<InputGroup.Input
						id="signin-username"
						name="username"
						autocomplete="username"
						spellcheck={false}
						placeholder={t('auth.signIn.usernamePlaceholder')}
						aria-invalid={Boolean(usernameError)}
						bind:value={username}
					/>
				</InputGroup.Root>
				{#if usernameError}
					<Field.Error>{usernameError}</Field.Error>
				{/if}
			</Field.Field>

			<Field.Field class="sign-in-field" data-invalid={Boolean(passwordError)}>
				<Field.FieldLabel for="signin-password">{t('auth.signIn.password')}</Field.FieldLabel>
				<InputGroup.Root>
					<InputGroup.Addon>
						<Lock class="size-4" />
					</InputGroup.Addon>
					<InputGroup.Input
						id="signin-password"
						name="password"
						type={showPassword ? 'text' : 'password'}
						autocomplete="current-password"
						placeholder={t('auth.signIn.passwordPlaceholder')}
						aria-invalid={Boolean(passwordError)}
						bind:value={password}
					/>
					<InputGroup.Addon align="inline-end">
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							aria-label={showPassword
								? t('auth.signIn.hidePassword')
								: t('auth.signIn.showPassword')}
							onclick={() => (showPassword = !showPassword)}
						>
							{#if showPassword}
								<EyeOff />
							{:else}
								<Eye />
							{/if}
						</Button>
					</InputGroup.Addon>
				</InputGroup.Root>
				{#if passwordError}
					<Field.Error>{passwordError}</Field.Error>
				{/if}
			</Field.Field>
			<Field.Field class="sign-in-field" orientation="horizontal" data-slot="field">
				<Checkbox id="signin-remember" bind:checked={remember} name="remember" />
				<Field.FieldLabel for="signin-remember" class="font-normal">
					{t('auth.signIn.rememberMe')}
				</Field.FieldLabel>
			</Field.Field>
		</Field.FieldGroup>

		{#if formError}
			<p role="alert" class="text-sm text-destructive">{formError}</p>
		{/if}

		<Button
			type="submit"
			class="sign-in-submit w-full"
			disabled={isLoading && demoKind !== null}
			aria-busy={isLoading && demoKind === null}
		>
			{#if isLoading && demoKind === null}
				<Spinner data-icon="inline-start" />
				{t('auth.signIn.submitting')}
			{:else}
				{t('auth.signIn.submit')}
			{/if}
		</Button>

		<div class="sign-in-field mt-2 flex items-center gap-3 text-xs text-muted-foreground">
			<Separator class="flex-1" />
			<span>{t('auth.signIn.or')}</span>
			<Separator class="flex-1" />
		</div>

		<div class="flex flex-col gap-3">
			<Button
				type="button"
				variant="outline"
				class="sign-in-field sign-in-demo w-full"
				disabled={isLoading && demoKind !== 'admin'}
				onclick={() => void handleDemoLogin('admin')}
			>
				{#if demoKind === 'admin'}
					<Spinner data-icon="inline-start" />
				{:else}
					<ShieldCheck data-icon="inline-start" />
				{/if}
				{t('auth.signIn.demoAdmin')}
			</Button>
			<Button
				type="button"
				variant="outline"
				class="sign-in-field sign-in-demo w-full"
				disabled={isLoading && demoKind !== 'random'}
				onclick={() => void handleDemoLogin('random')}
			>
				{#if demoKind === 'random'}
					<Spinner data-icon="inline-start" />
				{:else}
					<Dices data-icon="inline-start" />
				{/if}
				{t('auth.signIn.demoRandom')}
			</Button>
		</div>
	</form>
</div>
