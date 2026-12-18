<script lang="ts">
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import IdCard from '@lucide/svelte/icons/id-card';
	import Link2 from '@lucide/svelte/icons/link-2';
	import LogOut from '@lucide/svelte/icons/log-out';
	import BellRing from '@lucide/svelte/icons/bell-ring';
	import { goto } from '$app/navigation';
	import { toast } from 'svelte-sonner';
	import * as AlertDialog from '#lib/components/ui/alert-dialog/index.js';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';

	import UserInfo from '#lib/components/user-info.svelte';
	import { t } from '#lib/i18n/index.js';
	import { buildProfileLinks, openExternalLink } from '#lib/profile-links.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';

	let { collapsed = false }: { collapsed?: boolean } = $props();

	let confirmOpen = $state(false);
	let isLoggingOut = $state(false);

	const user = $derived(authStore.user);
	const displayName = $derived(user?.displayName ?? t('layout.user.notSignedIn'));
	const initials = $derived(displayName.slice(0, 1));
	const profileLinks = $derived(buildProfileLinks(user ?? {}));

	async function handleConfirmLogout() {
		isLoggingOut = true;

		try {
			await authStore.logout();
		} catch (error) {
			console.error('[auth] logout 意外异常', error);
		} finally {
			isLoggingOut = false;
		}

		toast.success(t('layout.user.signedOut'));
		confirmOpen = false;
		await goto('/sign-in');
	}
</script>

<div class="p-2">
	<Separator class="mb-2 bg-sidebar-border" />
	<DropdownMenu.Root>
		<DropdownMenu.Trigger
			aria-label={collapsed ? displayName : undefined}
			class="flex w-full items-center gap-2 rounded-md px-2 py-2 text-start text-sm group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
		>
			{#if collapsed}
				{#key user?.avatar ?? 'fallback'}
					<Avatar.Root size="sm" class="shrink-0">
						{#if user?.avatar}
							<Avatar.Image alt={displayName} src={user.avatar} />
						{/if}
						<Avatar.Fallback>{initials}</Avatar.Fallback>
					</Avatar.Root>
				{/key}
			{:else}
				<UserInfo
					user={user ?? { username: t('layout.user.notSignedIn') }}
					class="min-w-0 flex-1"
				/>
				<ChevronsUpDown class="size-4 shrink-0 text-muted-foreground" />
			{/if}
		</DropdownMenu.Trigger>
		<DropdownMenu.Content side="top" align="start" class="min-w-56">
			<DropdownMenu.Group>
				<DropdownMenu.Label class="flex items-center gap-2">
					<UserInfo user={user ?? { username: t('layout.user.notSignedIn') }} />
				</DropdownMenu.Label>
			</DropdownMenu.Group>
			<DropdownMenu.Separator />
			<DropdownMenu.Group>
				<DropdownMenu.Item onSelect={() => void goto('/account')}>
					<IdCard />
					{t('layout.user.myAccount')}
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => void goto('/my-notices')}>
					<BellRing />
					{t('layout.user.myNotices')}
				</DropdownMenu.Item>
			</DropdownMenu.Group>
			{#if profileLinks.length > 0}
				<DropdownMenu.Separator />
				<DropdownMenu.Group>
					<DropdownMenu.Label>{t('layout.user.myLinks')}</DropdownMenu.Label>
					{#each profileLinks as link (link.key)}
						<DropdownMenu.Item onSelect={() => openExternalLink(link.url)}>
							<Link2 />
							{t(link.labelKey)}
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Group>
			{/if}
			<DropdownMenu.Separator />
			<DropdownMenu.Group>
				<DropdownMenu.Item variant="destructive" onSelect={() => (confirmOpen = true)}>
					<LogOut />
					{t('layout.user.signOut')}
				</DropdownMenu.Item>
			</DropdownMenu.Group>
		</DropdownMenu.Content>
	</DropdownMenu.Root>
</div>

<AlertDialog.Root bind:open={confirmOpen}>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{t('layout.user.signOutTitle')}</AlertDialog.Title>
			<AlertDialog.Description>{t('layout.user.signOutDesc')}</AlertDialog.Description>
		</AlertDialog.Header>
		<AlertDialog.Footer>
			<AlertDialog.Cancel>{t('common.cancel')}</AlertDialog.Cancel>
			<AlertDialog.Action disabled={isLoggingOut} onclick={() => void handleConfirmLogout()}>
				{isLoggingOut ? t('layout.user.signingOut') : t('layout.user.confirmSignOut')}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
