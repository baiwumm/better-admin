/** 双 rAF 调度：第二帧执行前若页面已失活，则跳过回调。 */
export function scheduleActiveDoubleRaf(
  isActive: () => boolean,
  callback: () => void,
): () => void {
  let outerRaf = 0;
  let innerRaf = 0;

  const cancel = () => {
    cancelAnimationFrame(outerRaf);
    cancelAnimationFrame(innerRaf);
  };

  outerRaf = requestAnimationFrame(() => {
    innerRaf = requestAnimationFrame(() => {
      if (!isActive()) return;

      callback();
    });
  });

  return cancel;
}
