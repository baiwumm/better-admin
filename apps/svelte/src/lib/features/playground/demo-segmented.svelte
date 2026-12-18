<script lang="ts" generics="T extends string">
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';

	/** 分段单选（ToggleGroup single + 不允许空选）。 */
	let {
		label,
		value,
		options,
		onChange
	}: {
		label: string;
		value: T;
		options: { id: T; label: string }[];
		onChange: (value: T) => void;
	} = $props();
</script>

<ToggleGroup.Root
	type="single"
	variant="outline"
	size="sm"
	spacing={0}
	{value}
	aria-label={label}
	onValueChange={(next: string) => {
		const option = options.find((item) => item.id === next);

		if (option) onChange(option.id);
	}}
>
	{#each options as option (option.id)}
		<ToggleGroup.Item value={option.id}>{option.label}</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
