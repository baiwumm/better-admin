<script lang="ts">
	import { Label } from '#lib/components/ui/label/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';

	/** 带文字标签的开关。 */
	let {
		label,
		checked,
		onCheckedChange
	}: {
		label: string;
		checked: boolean;
		onCheckedChange: (checked: boolean) => void;
	} = $props();

	const id = $props.id();
</script>

<div class="flex items-center gap-2">
	<Switch {id} {checked} aria-label={label} {onCheckedChange} />
	<Label for={id} class="text-sm font-normal">{label}</Label>
</div>
