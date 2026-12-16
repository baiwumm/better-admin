<script lang="ts">
	import { toast } from 'svelte-sonner';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import RotateCw from '@lucide/svelte/icons/rotate-cw';
	import Upload from '@lucide/svelte/icons/upload';
	import { getAccountErrorMessage, uploadAccountAvatar } from './account-api.js';
	import { coverScaleOf, getCroppedWebpBlob } from './crop-image.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 头像裁剪弹窗（项目级自定义组件）：shadcn-svelte 无裁剪组件，
	 * 用原生 Pointer Events 实现拖拽平移 + 缩放 + 90° 旋转，预览与输出
	 * 共用 crop-image.ts 的同一套变换公式（无新增依赖）。
	 */
	const VIEWPORT_SIZE = 288;
	const ZOOM_MIN = 1;
	const ZOOM_MAX = 3;

	let {
		open = $bindable(false),
		imageSrc,
		onUploaded
	}: {
		open?: boolean;
		imageSrc: string | null;
		onUploaded: (avatar: string) => void;
	} = $props();

	let imageEl = $state<HTMLImageElement | null>(null);
	let naturalWidth = $state(0);
	let naturalHeight = $state(0);
	let offsetX = $state(0);
	let offsetY = $state(0);
	let zoom = $state(1);
	let rotation = $state(0);
	let dragging = $state(false);
	let dragStart = { pointerX: 0, pointerY: 0, x: 0, y: 0 };
	let uploading = $state(false);

	$effect(() => {
		if (open) {
			offsetX = 0;
			offsetY = 0;
			zoom = 1;
			rotation = 0;
			uploading = false;
			naturalWidth = 0;
			naturalHeight = 0;
		}
	});

	const baseScale = $derived(
		naturalWidth > 0 ? coverScaleOf(naturalWidth, naturalHeight, VIEWPORT_SIZE) : 1
	);

	function handlePointerDown(event: PointerEvent) {
		if (event.button !== 0 || uploading) return;

		dragging = true;
		dragStart = {
			pointerX: event.clientX,
			pointerY: event.clientY,
			x: offsetX,
			y: offsetY
		};
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function handlePointerMove(event: PointerEvent) {
		if (!dragging) return;

		offsetX = dragStart.x + (event.clientX - dragStart.pointerX);
		offsetY = dragStart.y + (event.clientY - dragStart.pointerY);
	}

	function handlePointerUp(event: PointerEvent) {
		if (!dragging) return;

		dragging = false;

		try {
			(event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
		} catch {
			// 指针可能已被浏览器释放
		}
	}

	async function handleUpload() {
		if (!imageEl || !naturalWidth || uploading) return;

		uploading = true;

		try {
			const blob = await getCroppedWebpBlob(imageEl, {
				viewportSize: VIEWPORT_SIZE,
				x: offsetX,
				y: offsetY,
				zoom,
				rotation
			});
			const result = await uploadAccountAvatar(blob);

			toast.success(t('features.account.avatar.uploadSuccess'));
			onUploaded(result.avatar);
			open = false;
		} catch (error) {
			toast.error(getAccountErrorMessage(error));
		} finally {
			uploading = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>{t('features.account.avatar.title')}</Dialog.Title>
		</Dialog.Header>

		{#if open && imageSrc}
			<div class="flex flex-col gap-4">
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					class={cn(
						'relative touch-none overflow-hidden rounded-lg bg-black/80 select-none',
						dragging ? 'cursor-grabbing' : 'cursor-grab'
					)}
					style={`width: ${VIEWPORT_SIZE}px; height: ${VIEWPORT_SIZE}px; max-width: 100%`}
					onpointerdown={handlePointerDown}
					onpointermove={handlePointerMove}
					onpointerup={handlePointerUp}
					onpointercancel={handlePointerUp}
				>
					<!-- 裁剪框网格提示 -->
					<div aria-hidden="true" class="pointer-events-none absolute inset-0 z-10">
						<div class="absolute inset-y-0 left-1/3 w-px bg-white/30"></div>
						<div class="absolute inset-y-0 left-2/3 w-px bg-white/30"></div>
						<div class="absolute inset-x-0 top-1/3 h-px bg-white/30"></div>
						<div class="absolute inset-x-0 top-2/3 h-px bg-white/30"></div>
					</div>
					<div
						class="pointer-events-none absolute top-1/2 left-1/2 h-0 w-0"
						style={`transform: translate(${offsetX}px, ${offsetY}px)`}
					>
						<img
							bind:this={imageEl}
							src={imageSrc}
							alt={t('features.account.avatar.title')}
							draggable="false"
							class="absolute max-w-none"
							style={`left: ${-naturalWidth / 2}px; top: ${-naturalHeight / 2}px; width: ${naturalWidth}px; height: ${naturalHeight}px; transform: rotate(${rotation}deg) scale(${baseScale * zoom})`}
							onload={(event: Event) => {
								const image = event.currentTarget as HTMLImageElement;

								naturalWidth = image.naturalWidth;
								naturalHeight = image.naturalHeight;
							}}
						/>
					</div>
				</div>

				<div class="flex flex-col gap-1">
					<label for="avatar-crop-zoom" class="text-sm font-medium">
						{t('features.account.avatar.zoom')}
					</label>
					<div class="flex items-center gap-2">
						<input
							id="avatar-crop-zoom"
							type="range"
							min={ZOOM_MIN}
							max={ZOOM_MAX}
							step="0.1"
							class="flex-1"
							bind:value={zoom}
						/>
						<span class="w-10 text-end text-xs text-muted-foreground">{zoom.toFixed(1)}x</span>
					</div>
				</div>

				<div class="flex items-center justify-center gap-2">
					<Button
						size="sm"
						variant="secondary"
						disabled={uploading}
						onclick={() => (rotation = (rotation - 90) % 360)}
					>
						<RotateCcw class="size-4" />
						{t('features.account.avatar.rotateLeft')}
					</Button>
					<Button
						size="sm"
						variant="secondary"
						disabled={uploading}
						onclick={() => (rotation = (rotation + 90) % 360)}
					>
						<RotateCw class="size-4" />
						{t('features.account.avatar.rotateRight')}
					</Button>
				</div>
			</div>
		{/if}

		<Dialog.Footer>
			<Button variant="outline" disabled={uploading} onclick={() => (open = false)}>
				{t('common.cancel')}
			</Button>
			<Button disabled={!imageSrc || uploading} onclick={() => void handleUpload()}>
				{#if uploading}
					<Spinner class="size-4" />
					{t('features.account.avatar.uploading')}
				{:else}
					<Upload class="size-4" />
					{t('features.account.avatar.upload')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
