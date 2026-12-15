<script lang="ts">
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { cn } from '#lib/utils.js';

	/** 用户摘要最小形状（AuthUser / Log 操作人摘要 / User 均满足） */
	export interface UserInfoUser {
		username: string;
		displayName?: string | null;
		email?: string | null;
		avatar?: string | null;
	}

	interface Props {
		user: UserInfoUser | null;
		subtitle?: 'email' | 'username';
		size?: 'sm' | 'md';
		class?: string;
	}

	let { user, subtitle = 'email', size = 'sm', class: className }: Props = $props();

	const name = $derived(user ? user.displayName || user.username : '');
	const secondary = $derived(
		user ? (subtitle === 'username' ? user.username : (user.email ?? user.username)) : ''
	);
	const initials = $derived(name.slice(0, 1));
</script>

{#if !user}
	<span class="text-sm text-muted-foreground">—</span>
{:else}
	<div class={cn('flex min-w-0 items-center gap-2.5', className)}>
		{#key user.avatar ?? 'fallback'}
			<Avatar.Root size={size === 'md' ? 'lg' : 'sm'} class="shrink-0">
				{#if user.avatar}
					<Avatar.Image alt={name} src={user.avatar} />
				{/if}
				<Avatar.Fallback>{initials}</Avatar.Fallback>
			</Avatar.Root>
		{/key}
		<div class="min-w-0 flex-1 leading-tight">
			<p class="truncate text-sm font-medium">{name}</p>
			{#if secondary && secondary !== name}
				<p class="truncate text-xs text-muted-foreground">{secondary}</p>
			{/if}
		</div>
	</div>
{/if}
