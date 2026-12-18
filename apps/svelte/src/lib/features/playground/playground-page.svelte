<script lang="ts">
	import type { Snippet } from 'svelte';
	import PlaygroundIntro from './playground-intro.svelte';
	import type { DemoMeta } from './types.js';

	/** 演示页骨架：页首固定 `PlaygroundIntro` 信息卡，下方纵向排布各演示区块。 */
	let { meta, children }: { meta: DemoMeta; children: Snippet } = $props();
</script>

<div class="flex flex-col gap-4">
	<PlaygroundIntro {meta} />
	{@render children()}
</div>
