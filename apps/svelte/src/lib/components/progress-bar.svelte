<script lang="ts">
	import { progressState } from '#lib/progress.svelte.js';
</script>

{#if progressState.active}
	<!-- 非浮层 z-index：全局顶部进度条固定在页面内容之上（z-[100]） -->
	<div
		aria-hidden="true"
		class="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden bg-primary/20"
	>
		<div class="h-full w-1/2 animate-[progress-slide_1s_ease-in-out_infinite] bg-primary"></div>
	</div>
{/if}

<style>
	@keyframes progress-slide {
		0% {
			transform: translateX(-100%);
		}
		100% {
			transform: translateX(300%);
		}
	}
</style>
