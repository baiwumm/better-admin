import { readonly, ref, watch } from 'vue'

/**
 * 全局进度条状态机（响应式状态驱动）。
 *
 * api-client.ts 是非组件上下文，直接调用本模块的 progressStart /
 * progressStop 改写响应式状态；展示态 active 的变化由组件侧
 * progress-bridge.vue 经 watchProgress() 订阅并驱动 bprogress
 * （useProgress 需 inject Provider 上下文，无法在非组件模块直接调用）。
 *
 * 路由切换进度由 NuxtLoadingIndicator 承担（nuxt-plan §4 双轨拍板），
 * 本状态机只负责业务请求计数。
 *
 * 并发模型（统一状态机，对齐 React 端实现）：
 * - 展示态 = 「飞行中业务请求数 > 0」；
 * - start 带 delay：短接口全程不闪进度条；delay 期间收到 stop
 *   会取消未触发的 start，无残留。
 */

type ProgressActions = {
  start: (
    startPosition?: number,
    delay?: number,
    autoStopDisabled?: boolean
  ) => void
  stop: (stopDelay?: number, forcedStopDelay?: number) => void
}

// ── 时序配置（单一来源；Vue 版 useProgress 不暴露 Provider 的时序 props，
//    无法从组件读取，故直接收敛在本状态机内）──

/** start 起始位置。 */
const START_POSITION = 0.3
/** 请求场景 start delay（防快接口闪条）。 */
const START_DELAY_MS = 200
/** stop 延迟：立即收尾。 */
const STOP_DELAY_MS = 0

/** 飞行中的业务请求数（api-client 引用计数）。 */
const pendingCount = ref(0)
/** 进度条展示态（状态机输出，边沿由 watchProgress 订阅）。 */
const active = ref(false)
/** 进度条展示态只读视图（供 aria 播报等组件读取，禁止外部改写）。 */
export const progressActive = readonly(active)
/** 边沿时刻选定的 start delay（同步判定后存入，订阅侧直接读取）。 */
const activeStartDelay = ref(0)

function sync() {
  const next = pendingCount.value > 0

  if (next === active.value) return

  // 仅在静止→活跃的边沿选定 delay（活跃期间续期不改变展示态，
  // bprogress 进度自带连续性）。
  activeStartDelay.value = START_DELAY_MS
  active.value = next
}

/**
 * 订阅进度条展示态边沿，驱动 bprogress start/stop（组件侧调用一次；
 * watch 随调用方组件作用域自动清理）。冷启动首屏导航先于组件挂载的窗口
 * 不补发 start（与原命令式绑定语义一致）。
 */
export function watchProgress(actions: ProgressActions): () => void {
  return watch(active, (next) => {
    if (next) {
      actions.start(START_POSITION, activeStartDelay.value)
    } else {
      actions.stop(STOP_DELAY_MS)
    }
  })
}

/** 业务请求开始（api-client 调用；引用计数，并发安全）。 */
export function progressStart() {
  pendingCount.value++
  sync()
}

/** 业务请求结束（api-client 调用；最后一个请求结束才停进度条）。 */
export function progressStop() {
  pendingCount.value = Math.max(0, pendingCount.value - 1)
  sync()
}
