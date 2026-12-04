export const IDLE_FRAME_INTERVAL_MS = 1000 / 12;

export interface GridFrameInput {
  now: number;
  lastRender: number;
  ready: boolean;
  target: number;
  eased: number;
  wanted: number;
  split: number;
}

/** 有图或尚未稳态时逐帧绘制；无图稳态降至 12fps。 */
export function shouldRenderGridFrame(input: GridFrameInput): boolean {
  if (input.ready || input.lastRender === 0) return true;

  const settled =
    Math.abs(input.target - input.eased) < 0.001 &&
    Math.abs(input.wanted - input.split) < 0.001;

  return !settled || input.now - input.lastRender >= IDLE_FRAME_INTERVAL_MS;
}
