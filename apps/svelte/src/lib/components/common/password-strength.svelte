<script lang="ts">
	import { PASSWORD_MIN_LENGTH } from '#lib/password-validation.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** 密码强度指示（5 档）：5 段色条 + 档位文案；未输入时不渲染。 */
	let { password, class: className }: { password: string; class?: string } = $props();

	const LEVEL_STYLES = [
		'bg-destructive',
		'bg-destructive',
		'bg-amber-500',
		'bg-primary',
		'bg-emerald-500'
	] as const;

	const LEVEL_TEXT = [
		'text-destructive',
		'text-destructive',
		'text-amber-500',
		'text-primary',
		'text-emerald-500'
	] as const;

	function scorePassword(value: string): number {
		if (!value) return -1;
		if (value.length < PASSWORD_MIN_LENGTH) return 0;

		let score = 0;

		if (value.length >= 8) score += 1;
		if (value.length >= 12) score += 1;
		if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
		if (/\d/.test(value)) score += 1;
		if (/[^a-zA-Z0-9]/.test(value)) score += 1;

		return Math.min(score, 4);
	}

	const level = $derived(scorePassword(password));
</script>

{#if level >= 0}
	<div class={cn('flex items-center gap-2', className)}>
		<div class="flex flex-1 gap-1">
			{#each [0, 1, 2, 3, 4] as index (index)}
				<div
					class={cn(
						'h-1 flex-1 rounded-full transition-colors',
						index <= level ? LEVEL_STYLES[level] : 'bg-muted'
					)}
				></div>
			{/each}
		</div>
		<span class={cn('shrink-0 text-xs', LEVEL_TEXT[level])}>
			{t(`features.account.password.strength.${level}`)}
		</span>
	</div>
{/if}
