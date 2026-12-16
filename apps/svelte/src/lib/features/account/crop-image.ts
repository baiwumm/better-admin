/**
 * 头像裁剪输出工具（对齐 React 端 features/account/crop-image.ts 语义）：
 * 依据视口内的平移 / 缩放 / 旋转把图片绘制到 256×256 画布，输出 WebP Blob
 * （toBlob 不支持 webp 的浏览器自动回退 PNG，后端两种类型均接受）。
 *
 * react-easy-crop 无 Svelte 等价绑定，故由项目级裁剪弹窗用原生 Pointer Events
 * 维护同一套变换参数，本函数与视口展示使用同一变换公式，保证所见即所得。
 */
const OUTPUT_SIZE = 256;

export interface CropTransform {
	/** 裁剪视口边长（CSS px，正方形） */
	viewportSize: number;
	/** 图片中心相对视口中心的平移（px） */
	x: number;
	y: number;
	/** 缩放倍率（1 = 覆盖视口） */
	zoom: number;
	/** 旋转角度（度） */
	rotation: number;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(
			(blob) => {
				if (blob) {
					resolve(blob);
				} else {
					reject(new Error('图片导出失败'));
				}
			},
			'image/webp',
			0.9
		);
	});
}

/** 视口展示的基准缩放：短边覆盖整个视口（zoom = 1 时不留空白） */
export function coverScaleOf(naturalWidth: number, naturalHeight: number, viewportSize: number) {
	return Math.max(viewportSize / naturalWidth, viewportSize / naturalHeight);
}

/** 与裁剪弹窗预览完全相同的变换序列，合成 256×256 WebP Blob */
export async function getCroppedWebpBlob(
	image: HTMLImageElement,
	transform: CropTransform
): Promise<Blob> {
	const naturalWidth = image.naturalWidth;
	const naturalHeight = image.naturalHeight;

	if (!naturalWidth || !naturalHeight) throw new Error('图片尚未加载完成');

	const output = document.createElement('canvas');

	output.width = OUTPUT_SIZE;
	output.height = OUTPUT_SIZE;

	const ctx = output.getContext('2d');

	if (!ctx) throw new Error('Canvas 2D 上下文不可用');

	const scale = coverScaleOf(naturalWidth, naturalHeight, transform.viewportSize) * transform.zoom;
	const ratio = OUTPUT_SIZE / transform.viewportSize;

	ctx.translate(OUTPUT_SIZE / 2, OUTPUT_SIZE / 2);
	ctx.scale(ratio, ratio);
	ctx.translate(transform.x, transform.y);
	ctx.rotate((transform.rotation * Math.PI) / 180);
	ctx.scale(scale, scale);
	ctx.drawImage(image, -naturalWidth / 2, -naturalHeight / 2, naturalWidth, naturalHeight);

	return canvasToBlob(output);
}
