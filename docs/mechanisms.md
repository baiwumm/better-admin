# 机制沉淀：跨端与框架行为的实测结论（§0-§60）

> 本文沉淀高频疑问的机制结论，供开发与排查快速查阅。
> 相关设计文档：`apps/nest/docs/database-design.md`（§1.1 超管全量位、§1.5 菜单可见性）、
> `docs/progress.md`（keepAlive 路由缓存 + 过渡动画重构条目）、`apps/nest/openapi/openapi.yaml`（API Contract）。
> 持续追加（最新：§60，2026-12-15）；各条按当时代码实现梳理，一律以代码为准。

---

## 0. 路由过渡（View Transition）的两条硬约束：位移必须留痕在主体盒内 + 进出场可分时（React / Vue 端）

**结论一：`::view-transition-old/new()` 只是挂在根级覆盖层里的位图，给它加 `overflow: clip`
在 Chromium 上不生效——位移多少，快照就真的会越过主体区边界盖到标签栏 / 顶栏 / 侧边栏上。**

- **机理**：`::view-transition` 是根上的固定层（UA `z-index: 2147483646`），只按**视口**裁剪；
  具名组的旧/新快照是两张位图，`transform` 施加在图片上。给伪元素声明 `overflow: clip`
  可计算值确实变成 `clip`（`getComputedStyle` 可验证），但**不参与绘制裁剪**。
  给实时元素加 `clip-path: inset(0)` / `overflow: clip` 也不影响已捕获的快照。
- **实测证据（本机 Chromium 152，CDP 驱动）**：`cover` 的 `translateX(100%)`（主体宽 960px）
  会让新页整幅横穿侧边栏；`rise` 的 `translateY(40px)` 会把页面内容顶进标签栏
  （像素级复现：t=400ms 冻结帧里黑色顶部内容条上移、红顶栏被吃掉一截）。
- **唯一可靠的两条路**：① 把位移/缩放幅度压到"出不了盒"（纵向 ≤ ~10px、缩放 ≤ 1.02、
  横向不做整幅平移；覆盖类改用**盒内 `clip-path` 擦除**，视觉上仍是"推入"）；
  ② 给**组盒** `::view-transition-group(main-content) { overflow: clip }` 兜底——
  实测可完全消除顶栏/侧边栏污染，且对忽略该属性的内核会退化为原行为、无害。
- **落地**：`apps/react/src/styles/route-transitions.css`（提交 `c0dd121`）与 Vue 端同源副本
  （规则层已逐条对齐，仅差 Vue 特有的 `.route-vt-main` 承载规则）；
  **Next 端已于 2026-09-11 同步，选择器形态不同但关键帧/变量语义逐字一致，见本节 §0.1。**

**结论二：View Transition 的旧/新快照默认同时起跑同时收尾（`startViewTransition` 的模型），
可用 `animation-delay` + `fill-mode: both` 拆成"旧页先行、新页压后"，且**总时长不变**。**

- **做法**：`:root` 派生 `--rt-exit`（0.6×基准）/ `--rt-enter`（0.65×基准）/ `--rt-stagger`（0.35×基准），
  旧页用 `--rt-exit`、新页用 `--rt-enter` + `animation-delay: var(--rt-stagger)`；
  `both` 填充保证延迟期间新页停在首帧（不提前露脸）、旧页延迟结束后停在末帧（不闪回）。
  0.6×420 + 0.35×420 = 399ms ≤ 基准，新页结束时刻 = 147 + 273 = 420ms = 基准总时长。
- **哪些预设不分时**：`fade` 的语义就是交叉淡化（保持全程重叠）；`reveal` / `circle` 本来就是
  "旧页静止被覆盖"，分时反而破坏观感。
- **验证口径**：`document.getAnimations()` 按 `effect.pseudoElement` 过滤后读 `effect.getTiming()`
  即可核对（实测：glide/rise/zoom/blur = old 252ms/delay 0 + new 273ms/delay 147ms；
  fade/reveal/cover/circle = 420ms/0）。
- **排查提醒**：`Page.captureScreenshot` 在本机 Chrome/Edge 上会把 VT 覆盖层拍成**终态**
  （暂停帧与真实时钟两种口径都试过），因此"过渡中帧"不能用它验证；用冻结帧 + 逐像素读取
  或用 `getComputedStyle(el, '::view-transition-…')` 读关键帧值更可靠。

### 0.1 Next 端同步落地（2026-09-11，原「待同步」清单已全部执行）

**结论：`apps/next/src/styles/route-transitions.css` 已按 React 端同源参数对齐「位移收敛 + 进出场分时」；
仅选择器形态因编排机制不同而不同，关键帧与 CSS 变量语义三端逐字一致。**

- **Why 选择器不同**：Next 端编排由 React `<ViewTransition update="rt rt-<id>">` 承担，组名由 React
  自动分配、无法静态书写，故只能按**共用类** `::view-transition-old/new(.rt-<id>)` 命中
  （`.rt` 只在路由 VT 期间挂到 `<main>`，第三方 VT（toast / 主题切换）无从命中，天然不需要门控）；
  React / Vue 用手动 `startViewTransition` + `view-transition-name: main-content`，故用
  `::view-transition-old/new(main-content)` + `html[data-route-vt]` 门控。
- **Next 已落地（对齐核对清单）**：
  1. `:root` 补 `--rt-exit`（0.6×基准）/ `--rt-enter`（0.65×基准）/ `--rt-stagger`（0.35×基准）；
  2. `glide` / `rise` / `zoom` / `blur` 改为**分时**：old 用 `var(--rt-exit)`、
     new 用 `var(--rt-enter) … var(--rt-stagger)`（总时长 = `--rt-duration` 不变）；
  3. `reveal` / `circle` 去掉 `calc(var(--rt-duration) + 60ms)` 尾巴，回归 `var(--rt-duration)`；
  4. 幅度收敛：`glide` 横向 14% / 22% → 4% / 5%；`rise` 位移 -20px / 40px → -6px / 10px；
     `zoom` 1.08 / 0.94 → 1.02 / 0.99；`blur` 去掉 `scale`、blur 10px → 8px；
  5. `cover` 由整幅横向平移改为**盒内 `clip-path` 擦除**（`rt-cover-in` 换成
     `inset(0 0 0 100%) → inset(0 0 0 0)`），新增 `rt-cover-in-reverse` 与
     `html[data-rt-direction="back"]::view-transition-new(.rt-cover) { animation-name: rt-cover-in-reverse }`；
  6. 组盒兜底 `overflow: clip`——用 `::view-transition-group(.rt)` 形式并收在
     `@media (prefers-reduced-motion: no-preference)` 内（无动画时不生效，也不波及第三方 VT）；
     reduced-motion 分支补上面三个变量归零。
- **保持不分时的预设**：`fade`（语义即交叉淡化，全程重叠）、`reveal` / `circle`（本就是
  「旧页静止被覆盖」）——与 React 端一致。
- **验证**：经项目真实 CSS 管线（Tailwind v4 `@tailwindcss/postcss`）编译 `globals.css` 通过；
  产物中确认反向擦除规则、组盒兜底、`var(--rt-stagger)` 分时均在位，旧参数
  （`scale(1.08)` / `translateX(22%)`）已消失；`prettier --check` 通过。

---

## 1. `/api/permissions` 的请求与缓存（React 端）

**结论：不是进入应用就加载，也没有持久化；全项目共用一份内存缓存，按需懒加载。**

- **触发时机**：`usePermissions()`（`apps/react/src/hooks/use-permissions.ts`）是普通
  TanStack Query hook，没有任何入口级 prefetch。第一个消费它的组件挂载时才发请求。
  登录成功后只有 `/api/menus` 会被预取（`auth-store.ts`，供路由 beforeLoad 同步判权）。
- **消费方**：权限管理页、菜单管理页（页面 / 树表 / 表单弹窗）、以及 PageHeader 的
  `useHasPermissionKey`（页面声明了「新增」按钮权限位时）。因此进入这类页面即触发请求。
- **项目共用**：全局单例 `QueryClient`（`apps/react/src/lib/query-client.ts`），
  `queryKey: ["permissions"]` 全项目共享——多组件同时挂载只发一次请求（自动去重）。
- **缓存策略**：该查询单独 `staleTime: 5 分钟`（覆盖全局默认 1 分钟），理由是权限点
  枚举为编译期固定值；全局 `refetchOnWindowFocus: false`。stale 后重新挂载会后台刷新。
- **无持久化**：无 localStorage / persist 插件，纯内存缓存；刷新页面即重取，所有
  使用方卸载后约 5 分钟被 GC（默认 gcTime）。
- **与用户权限位分离**：该接口返回的是权限点**枚举定义**（value/label/bits），
  与具体用户无关；当前用户拥有的权限位在登录响应里，存于 zustand `auth-store`，
  两者配合 `lib/permission.ts` 的位运算做按钮级门控（`useHasPermissionKey`）。

## 2. 多标签页与保活（KeepAliveOutlet / 实例池）

**结论：所有访问过的页面进实例池由 `<Activity>` 切换显隐；菜单 `keepAlive: true` 的
页面长驻保活且与标签页绑定（关闭标签 = 销毁实例）；池上限 10，超限先淘汰过渡实例、
再在保活实例间 LRU。**

- **实例池**：核心在 `apps/react/src/layouts/components/keep-alive-outlet.tsx` +
  `apps/react/src/lib/keepalive-pool.ts`（纯函数池逻辑，vitest 单测覆盖）。
  hidden 实例保留组件 state 与 DOM、卸载 effects——React Query 订阅暂停、恢复可见时
  数据 stale 自动 refetch（「保活 ≠ 数据冻结」）。
- **permanent / transient 两级**：
  - 菜单 `keepAlive: true` → **permanent** 长驻，且必须「已打开且未关闭」：
    `reconcileWithTabs` 在标签变化时清除已关标签的实例（关闭标签即销毁保活）；
    刷新直入页面时先登记为 transient，菜单到达后自动转正。
  - 其余页面 → **transient**，仅为路由过渡期提供旧帧（供 View Transition 拍摄），
    导航提交后由 `commitNavigation` 清除，语义等同普通路由切换。
- **池上限与淘汰**（`MAX_POOL_SIZE = 10`，`trimPool`）：超限时先淘汰最早的
  transient（排除当前呈现页与目标页）；仍超限则在 permanent 间 **LRU**（淘汰最久
  未访问且非当前页者，该页组件 state 丢失、再访时重新挂载）；dev 下告警一次，
  视为菜单 keepAlive 配置失当的信号（减少配置或调大上限）。
- **边界**：池为纯内存，刷新后重建；页面滚动位置按产品约定不保活（每次切换回顶）；
  loading / 菜单校验失败走 overlay，池保持挂载不销毁；403（无权访问）自
  2026-08-30 起改为 replace 跳转独立 /403 页——离开 `_authenticated` 布局，
  池随组件树销毁（跳转过渡帧以 loading 覆盖层兜底，误登记的标签页随跳转撤销）。

## 3. 菜单可见性与 super_admin 的指定（NestJS 端）

**结论：侧边栏菜单由 `GET /api/menus` 按用户聚合权限位过滤；super_admin 不是代码
硬编码的角色，而是「聚合权限位 = 全量掩码」的用户——新增菜单对超管天然可见，
未经授权的菜单只对普通用户隐藏。**

- **过滤逻辑**（`apps/nest/src/modules/menus/menus.service.ts` `buildAllowedMenuIds`）：
  1. 用户聚合权限位等于全量掩码（`9223372036854775807`，内部 `-1n`）→ 返回 null
     表示全量可见，**跳过 role_menus 过滤**，返回完整菜单树（含新建菜单）；
  2. 普通用户 → 取其所有角色在 `role_menus` 中直接授权的 menu_id 去重集合，
     再向上追溯 `parent_id` 补全祖先链（保证树形完整）；未授权菜单不可见。
- **超管身份的推导**（`apps/nest/src/auth/auth.service.ts` `aggregatePermissions`）：
  用户权限位 = 其所有角色的 `role_menus.permissions` 按位 OR。
  运行时（菜单过滤、`permissions.guard.ts` 接口鉴权）只判定**位掩码的值**是否为
  全量掩码，不识别角色码——`super_admin` 只是种子数据里权限位恰好全 1 的角色名。
- **指定方式**：`seed.ts` 创建 `code: 'super_admin'` 角色并对每条菜单授权
  `SUPER_ADMIN_BITS`（-1n，注释明确禁止硬编码 127 等部分掩码），`admin` 用户绑定
  该角色。**再指定一个超管 = 把某用户绑到 `super_admin` 角色即可**（数据操作，
  无需改代码）。反向推论：把任意普通角色的所有菜单位配成全量位，绑定它的用户
  效果上等同超管。
- **角色管理的授权边界**：给角色勾菜单 / 配权限位只影响**绑定该角色的普通用户**；
  对超管无效。验证方式：造一个绑定普通角色（如种子里的 `admin` 角色，授权位为
  `menuFullBits` 具体组合）的测试账号，未授权菜单不可见，授权后可见。
- 前端另有 `filterHiddenMenus` 过滤 `hideInMenu` 显示属性，与授权过滤是两层，互不参与。

## 4. 列表缓存展示策略：条件代际号 epoch（React 端）

**结论：列表查询的 queryKey 中含一个单调递增的 `epoch`（条件代际号）——「条件重构」
（搜索提交 / 筛选变更 / 重置）使 epoch +1，key 必然全新、无缓存可回放，由
`keepPreviousData` 保住旧条件结果直到新数据返回（消除重置 / 搜索时的 stale 缓存
闪回）；「数据导航」（翻页 / pageSize / 排序 / 页面切换返回）不变 epoch，目标 key
仍可命中缓存加速。**

### 4.1 问题背景（为什么需要 epoch）

- `use-list-query.ts` 的 queryKey 含全部影响列表结果的字段；React Query 对
  「key 变化但缓存已有该 key 数据」的行为是 stale-while-revalidate：**同步回放缓存
  （无论新旧）+ 后台 refetch**。
- 后果：搜索 B 后点重置（回到默认条件 A），若 A 的缓存条目还在（gcTime 5 分钟内），
  表格**立即**闪回旧 A，接口才开始加载；且全局 `staleTime: 60_000` 内重置甚至不发请求。
- `placeholderData: keepPreviousData` 对此无能为力——placeholder 只在**新 key 无任何
  数据**时兜底，有缓存时轮不到它。`staleTime` 只控制是否 refetch，**不控制是否展示
  缓存**，纯配置无法解决。

### 4.2 实现契约（硬约定）

- `create-list-store.ts`：`ListState.epoch` 初始 0；`setSearch` / `setFilters` / `reset`
  三个 action 递增（**同值幂等跳过**：重复提交相同搜索词、对已是初始态的 store 调
  reset 不 bump、不发请求）；`setPage` / `setPageSize` / `setSorting` 不递增。
- `use-list-query.ts`：导出 `buildListQueryKey`（hook 与单测共用），**epoch 位于
  prefix 之后、其余字段之前**。改 key 结构时必须同步该函数与
  `hooks/__tests__/use-list-query.test.ts` 的契约测试。
- 缓存失效兼容：各 feature 增删改后的 `invalidateQueries({ queryKey: ["roles"] })`
  为前缀匹配，命中所有 epoch 的 key；同时只有当前 epoch 的 query 处于 active，
  失效后仅 refetch 当前视图。
- 缓存碎片无需处理：同一时刻仅一个 active key，旧 epoch 条目无 observer、无渲染 /
  网络成本（KB 级静态对象），由 gcTime（5 分钟）自动回收。

### 4.3 各操作 UX 规则

| 操作 | 保留旧数据？ | 允许展示目标缓存？ | 强制请求？ |
| --- | --- | --- | --- |
| 首次加载 | — | 否（无缓存） | 是 |
| 分页 / 排序 / pageSize | 是（无缓存时 keepPreviousData） | 是（fresh 直接展示；stale 回放 + 后台刷新） | 否（fresh 期间零请求） |
| 搜索 / 筛选 / 重置 | 是（保持上一条件结果直到返回） | 否（epoch 隔离） | 是 |
| 手动刷新（refetch） | 是 | —（即当前 key） | 是 |
| 页面切换返回 | 是（keepAlive 实例存活则原样保留） | 是（条件未变，epoch 不变，同数据导航策略） | 否（stale 时后台刷新） |

- Loading 三态（v5 术语）：`isPending`＝当前 key 从未有过数据（空表 + 全量 Spinner）；
  `isPlaceholderData`＝keepPreviousData 生效中（旧数据 + 半透明遮罩）；
  `isFetching && !isPlaceholderData`＝后台刷新（当前数据 + 半透明遮罩）。
  `use-list-query.ts` 对外返回字段名保持 `isLoading`（页面层以该名解构），实现映射
  `query.isPending`（查询始终 enabled，二者等价）。
- 「页面切换返回」不是闪回：闪回的定义是**展示结果与当前查询条件不匹配**；返回时
  条件未变，展示的缓存即当前条件对应的数据。列表状态存于 feature 内 zustand store
  （非 URL），专为按 fullPath 分池的 keepAlive 实例设计（见 §2 与 store 头注释）。
- 竞态：由 React Query per-key 隔离保证——条件连续变更时，慢响应只写入自己 key 的
  缓存条目，不影响当前视图；`use-list-query.test.ts` 有显式用例覆盖。
- 边界定义：搜索 / 筛选 / 重置＝**条件重构**（强制新请求）；翻页 / 排序 / pageSize /
  页面返回＝**数据导航**（允许缓存加速）。重复搜索同一词永远重新请求（经 §4.4
  搜索按钮的 refetch 分支实现），属预期行为；
  未来若要「重复搜索秒出」，可叠加工具栏 hover 时 `queryClient.ensureQueryData` 预热
  （独立增量，未实现）。
- 收益范围：所有使用 `useListQuery` 的列表（当前 users / roles，后续模块迁移即得）；
  dicts / menus 为各自独立查询（tree/detail 场景），不在该链路上。

### 4.4 搜索按钮的「提交 / 刷新」双语义（react / next / vue 三端一致）

**结论：搜索按钮不因「条件未变化」禁用——点它要么提交新条件、要么刷新当前列表，
永远不会无反应。**

- **背景**：搜索按钮原先在 `searchDirty`（输入与已生效条件不一致）为 false 时禁用，
  但「提交新条件」与「刷新列表」是两个语义，禁用会杀死后者——用户想刷新列表时
  无入口可点。而直接放开禁用也不行：`setSearch` 同值幂等（§4.2），同值点击是
  no-op，按钮「点了没反应」比禁用更差。
- **实现**（`useListQuery.submitSearch(input)`，核心为独立导出的纯函数
  `submitListSearch`，react / next / vue 三端逐字同构）：
  - 输入与已生效条件**不同** → `setSearch`：正常提交（epoch +1、回第 1 页）；
  - **相同** → `setSearch` 同值幂等不会发包（§4.2），改走 `refetch()` 强制绕过
    缓存重新请求：当前页码 / 筛选 / 排序全保留，`keepPreviousData` 保住旧数据
    不闪空（对应 §4.3 表格「手动刷新」行）。
- **组件层**：`DataTableSearchReset` 搜索按钮仅在 `isFetching` 时禁用 + pending
  （防重复点击）；`searchDirty` prop 已删除（`searchDirty` 变量仍可参与页面
  `canReset` 计算）。纯本地过滤页（menus / permissions / dicts 类型树）无请求
  语义，搜索恒可点、同值应用为 no-op，无刷新诉求。
- **覆盖页面**：服务端分页页（users / roles / org posts / logs / notices /
  org directory / dicts 字典项）全部接入 `submitSearch`；对应提交回调从
  `setSearch(...)` 换为 `submitSearch(...)`。
- **与 §4.2 的关系**：store 层同值幂等保持不变（URL 同步 effect 等隐式调用仍依赖
  它防重复请求）；「同值也发请求」只发生在**用户显式点搜索**这一路径上，
  §4.3 边界定义中「重复搜索同一词永远重新请求」自此经 refetch 分支真正成立。
- **单测**：`apps/react/src/hooks/__tests__/use-list-query.test.ts` 与
  `apps/vue/src/composables/__tests__/use-list-query.test.ts` 的 `submitListSearch`
  两分支用例（异值 → epoch+1 回第 1 页；同值 → refetch 且不 bump epoch）。

## 5. 用户写操作保护：本人 / admin / super_admin 三层规则（NestJS 端，契约 v1.4.6）

**结论：用户的删除 / 批量删 / 停用 / 重置密码 / 编辑停用在 `users.service.ts` 统一过
`assertTargetOperable` 保护，规则顺序＝本人（400 SELF_OPERATION_FORBIDDEN）→ 内置
admin（403 ADMIN_USER_PROTECTED）→ super_admin 绑定用户（403
SUPER_ADMIN_USER_PROTECTED）；前端只做入口隐藏止损，后端为契约级强制校验。**

- **判据实现**（`apps/nest/src/modules/users/users.service.ts`）：
  1. 本人：`target.id === operatorId`（`operatorId` 来自 JWT，前端传什么都不算数）；
  2. 内置 admin：`target.username === 'admin'`（seed 固定创建，模块内常量
     `ADMIN_USERNAME`）；
  3. super_admin 绑定：`filterSuperAdminIds` —— `user_roles` inner join `roles`
     where `roles.code = 'super_admin'` 的**直接绑定查询**。
- **关键边界：绑定查询 ≠ 聚合权限位。** §3 的反向推论（把普通角色配成全量位，
  绑定它的用户在接口鉴权 / 菜单可见性中等同超管）在用户写保护中**不成立**：
  保护判据只认 `roles.code === 'super_admin'` 的直接绑定，不认聚合位。即「全量位
  普通角色」的用户可以删除/停用/重置普通用户与"伪超管"，但不是保护豁免主体。
  两套判据并存是有意为之：接口鉴权回答「能不能做」，保护规则回答「对谁不能做」。
- **豁免安全性**：操作者自身绑定 super_admin 时可操作其他 super_admin 用户
  （`assertTargetOperable` 内二次查询操作者绑定）。豁免不会锁死系统——admin 用户
  受规则 2 绝对保护删不掉，**用户级操作**（删 / 停 / 重置）不可能使超管归零
  （绑定层归零风险由 v1.9.0 不变量守卫关闭，见末条）。前端以
  `AuthUser.roles.includes('super_admin')` 同口径对齐（登录响应 roles 为角色 code
  列表，`auth.service.ts`）。
- **启用不受保护约束**：三层规则仅在「危险方向」生效——停用（`updateStatus` 仅
  status=disabled 时校验）、删除、重置密码；启用任何用户（包括自己、admin、
  super_admin 用户）不校验。前端行操作据此按目标状态分别判定按钮显隐，而非整行
  隐藏停用/启用。
- **批量全有全无**：`batchRemove` 先做存在性校验（INVALID_OPERATION），再
  `assertBatchOperable`——任一目标命中规则即整体拒绝，错误码取最高优先级命中项。
- **编辑旁路已关闭**：`PUT /users/{id}` 的 DTO 含 `status`，目标为受保护用户且
  请求 `status=disabled` 时同权拦截（编辑邮箱/昵称/角色不受限）。
- **super_admin 角色绑定变更已拦截**：`POST /users` 与 `PUT /users/{id}` 的
  `roleIds`（含全量替换）经 `assertValidRoleBindingChange` 校验——非超管操作者
  移除或添加 super_admin 绑定一律 403 `SUPER_ADMIN_ROLE_BINDING_PROTECTED`，
  操作者自身绑定 super_admin 时豁免（超管间互操作不锁死系统），
  判定粒度为「单请求内最终 roleIds 集合」。
  组合场景口径已随**契约 v1.9.0** 评审落地（2026-09-12，Nest 与 Next server 同构实现）：
  ① **不变量守卫**——`PUT /users/{id}` 移除 super_admin 绑定时，事务内先对
  super_admin 角色行 `FOR UPDATE`（串行化并发摘绑，关断校验 TOCTOU），再校验
  除目标外仍有「`status=active` 且未删除」的超管绑定，否则 403
  `SUPER_ADMIN_LAST_PROTECTED`；停用用户不计入活跃数——无法登录即不具备超管
  能力，防「停用最后一个其他超管后自摘」绕过。`POST /users` 仅添加绑定，
  不涉及本守卫；② **归零不可达**——最后一个活跃超管必然是操作者本人，本人
  删 / 停 / 重置已被 `assertTargetOperable` 规则 1 拦死；「先摘后挂」式转移
  按「先挂后摘」顺序执行（先为承接人加绑、再自摘），摘除方向的中间态不再可能
  触达归零；③ **并发编辑**——roleIds 全量替换按 PUT last-write-wins 语义接受
  （丢更新影响极低，不引入乐观锁，记录在案）。

## 6. 前端权限快照与同步机制：登录快照 + 挂载时 /auth/me（React 端）

**结论：权限有「服务端实时」与「前端快照」两层——服务端每请求实时聚合、永远权威；
前端快照（user.permissions / 菜单缓存）只决定渲染。快照的生效语义是「刷新页面
生效」：AdminLayout 挂载时请求 GET /auth/me 覆盖登录快照，SPA 会话内不再同步。**

- **服务端实时层**：`jwt.strategy` 每请求经 `loadUserWithPermissions` 实时聚合
  `user_roles → role_menus` 权限位；`GET /menus` 每次现算可见性；`PermissionsGuard`
  按实时位拦截。因此**前端快照过期只造成 UI 展示滞后，永远不会越权**——点了
  已无权的按钮会被 403 拒绝。
- **前端快照层**（两份独立快照，更新时机不同）：
  1. `user.permissions`（按钮门控 `useHasPermissionKey` 的唯一依据）：登录响应
     计算一次，zustand persist 落 localStorage。**同步通道只有 `useAuthSync`**——
     `AdminLayout` 挂载时请求 `/auth/me`（后端实时聚合，契约已存在），用返回值
     覆盖 auth-store 的 user（`setUser`）。F5 / 首次进入即最新；SPA 会话内
     （不刷新）保持登录时的值，属接受的权衡（会话内不额外发请求）。
  2. 菜单树（`useMenus`，queryKey `["menus"]`，staleTime 60s）：数据本身来自
     后端实时接口，F5 后 React Query 缓存重建即重取最新；SPA 会话内由
     staleTime 控制陈旧窗口，管理员保存角色授权弹窗时会 invalidate 操作者
     自己的菜单缓存。
- **缓存卫生**：`clearSession` / `resetAuth` 时 `removeQueries(AUTH_ME_QUERY_KEY)`，
  防止换账号登录后命中上一账号的快照缓存。`AUTH_ME_QUERY_KEY` 定义在
  auth-store（下层）供 `use-auth-sync` 引用，避免 store ↔ hook 循环依赖。
- **设计取舍**：管理后台权限变更为低频事件，未采用推送（WebSocket/SSE）或
  权限版本号探测等「在线即时生效」方案；如未来需要即时生效语义，演进路径为
  权限版本号（API 响应携带版本，前端发现变化重拉 /auth/me + invalidate menus），
  无需引入长连接。

---

## 7. 组织架构图谱与通讯录 Excel 导出（React 端，阶段 4）

> 更新日期：2026-09-17。对应代码：`apps/react/src/features/org/org-chart*.ts(x)`、
> `directory-export.ts`、`directory-page.tsx`、`routes/_authenticated/org/{chart,directory}.tsx`。

### 7.1 React Flow v12 只读配置（@xyflow/react 12.11）

- 编辑能力全部关闭：`nodesDraggable={false}`、`nodesConnectable={false}`、
  `elementsSelectable={false}`、`edgesFocusable={false}`、`zoomOnDoubleClick={false}`；
  Controls 用 `showInteractive={false}` 隐藏「锁定交互」按钮，只留 Zoom In / Out / Fit View。
- `nodeTypes` 必须是模块级常量——组件内字面量会随渲染重建触发 React Flow 性能警告。
- 折叠 / 展开 = 受控 nodes/edges 重算：`collapsed: Set<string>` 按可见子树 relayout
  （父节点居中于子树 span），不自动 fitView（保持用户视角）；初始值 = 深度 ≥ 1 的全部
  节点 id（默认仅展开前两级；2026-09-17 起移除顶部「Better Admin」虚拟根节点，
  顶级组织直接作为根层）。初始化时序：React / Next 以 `OrgChartView` 子组件在树数据
  就绪后才挂载、惰性 `useState` 求值（避免树异步到达前首帧全展开闪现）；Vue / Nuxt 用
  `watch(tree, …, { immediate: true })` + `collapsedInitialized` 标志一次性初始化
  （树刷新不重置用户已展开 / 收起的状态）。
  节点 data 中的 `onToggle` 由页面 `useCallback` 提供（functional setState 保证引用稳定）。
- Handle 隐藏后仍可锚定连线：`style={{ visibility: "hidden" }}` + `isConnectable={false}`。
- 懒加载：`React.lazy(() => import("./org-chart"))`，@xyflow/react 及其 CSS 独立 chunk
  （约 180KB / gzip 58KB），不进主包；`import "@xyflow/react/dist/style.css"` 写在图谱组件模块内。

### 7.2 手写树布局替代 d3-hierarchy

- 组织树为严格树 + 固定节点尺寸（240×112），「子树宽度先序分配」即可：
  叶子宽 = 节点宽；内部节点宽 = max(自身, Σ子树宽 + 兄弟间距)；子树布完后父节点居中于子树 span。
  约 60 行零依赖，不引入 d3-hierarchy（阶段 4 选型评审约束：确认需要前不提前引入）。
- 正确性前提：节点 DOM 尺寸必须与布局常量一致（org-chart-node 用 style width/height 锁定）。

### 7.3 write-excel-file 4.x API 与旧版 / 常见文档的差异（踩坑）

- exports 无裸 `"."` 入口：必须 `write-excel-file/browser`（浏览器）/ `/node` / `/universal`
  子路径导入，否则 rolldown 构建报 "not exported under conditions"。
- 行数组模式下 `columns[].cell` 是**按行回调** `(object, objectIndex) => Cell`，不是静态样式对象。
- **`columns[].header` / `columns[].cell` 不会被 `writeXlsxFile` 内部消费**（4.1.1 运行时
  initializeSheets 无 header 逻辑）——直接把 objects + columns 传给 writeXlsxFile 时
  表头行不生成、全部单元格样式丢失（值倒是会按数组直写）。**必须先调库导出的
  `getSheetData(objects, columns)` 转成 SheetData**（自动拼表头行 + 应用单元格样式），
  再把 SheetData 传给 writeXlsxFile；`stickyRowsCount` 保持在 sheetOptions。
  排查手段：xlsx 即 zip，解包看 `xl/sharedStrings.xml`（有无表头文字）与
  `xl/worksheets/sheet1.xml`（行数、`s=` 样式索引是否分化）即可定位数据层 / 样式层。
- `writeXlsxFile(objects, sheetOptions, options)` 的 options 只有 fontFamily / fontSize / features
  ——**没有 fileName**；返回 `{ toBlob(): Promise<Blob>, toFile(fileName): Promise<void> }` 句柄，
  浏览器下载走 `.toFile("xxx.xlsx")`。
- 动态 `import("write-excel-file/browser")` 放在导出动作内，通讯录页初始包不受影响。
- 4.x 样式属性命名与常见文档 / 直觉不同：字体色是 **`textColor`**（非 `color`）、
  垂直对齐是 **`alignVertical`**（非 `verticalAlign`）；四边统一边框用
  `borderColor` + `borderStyle`（'thin' 等）。
- objects 模式下单元格的**值与样式统一由 `columns[].cell(object, objectIndex)` 回调产出**
  （这一转换发生在 `getSheetData` 内，须返回 `{ value, ...style }`）；
  `columns[].header` 为列头 Cell——只要有一列配了 header，`getSheetData` 即自动生成表头行，
  此时 objects 只含数据行，`objectIndex` 自第一条数据行起 0 计（斑马纹按此索引）。
- 全局字体 / 字号走第三个参数 `Options { fontFamily, fontSize }`（仅 fontFamily /
  fontSize / features 三类字段，无 fileName / 样式）；`stickyRowsCount: 1` 冻结表头
  在第二个参数 sheetOptions。

### 7.4 URL Query ↔ list store 双向同步（KeepAlive 页面）

- URL → store：effect 内先 `store.getState().filters.deptId` 比较、不同才 `setFilters`，
  避免手动回写 URL 触发的 effect 空转（防 epoch 重置循环）。
- store → URL：树点击 / 清除时 `navigate({ replace: true, search: {...} })`（replace 不塞历史）；
  `validateSearch` 在 route 文件声明 `deptId?: string`。
- 效果：图谱跳转 `/org/directory?deptId=xxx` 后，刷新 / 分享 / 前进后退均恢复筛选；
  页内操作地址栏实时跟随。

## 8. Vue 端启动挂载时序：必须 `router.isReady()` 后再 `app.mount()`（Vue 端，M1 验收修复）

**结论：`main.ts` 在 `router.isReady().then(...)` 中挂载应用；提前挂载会在公共页
（如 `/sign-in`）误挂 AdminLayout 并引发「401 → 整页刷新」死循环。**

- **竞态根因**：`app.mount()` 时 vue-router 的初始导航尚未解析，`useRoute()` 返回
  初始占位路由（`path: "/"`）。AppShell 的 `useAdminLayout` computed 读 `route.path`
  → 在 `/sign-in` 上误判为认证页 → 挂载 AdminLayout。
- **连锁反应**：布局内 `useMenus()` 发起无 token 的 `GET /menus` → 401 →
  api-client refresh 失败 → `redirectToSignIn()` 执行
  `window.location.assign("/sign-in")` → 整页刷新 → 回到「挂载时占位路由为 /」
  → 无限循环（每次刷新写一条 error.401 日志，~7 次/秒打满主线程，表现为
  「页面卡死 / 白屏」）。
- **修复**：`apps/vue/src/main.ts` 改为 `router.isReady().then(() => app.mount("#app"))`。
  挂载时初始导航已完成，`route.path` 即真实路径，公共页不再误挂布局。
- **排查手法（可复用）**：怀疑页面死循环时，给关键组件 `onMounted` 挂
  `navigator.sendBeacon` 探针发到本地日志代理（记录 `location.href` /
  `localStorage` 快照），beacon 在页面卸载/冻结前也能发出，比 console 可靠。

## 9. vue-query 查询信封对象的属性在模板中不会自动解包（Vue 端，M1 验收修复）

**结论：`const q = useQuery(...)` 的返回对象是普通对象，其属性是 Ref；模板里
`v-if="q.isLoading"` 判定的是 Ref 对象本身（恒 truthy），必须解构（`const { isLoading } =
useQuery(...)`）或显式 `q.isLoading.value`。**

- **事故**：`DictsPage.vue` 左栏 `v-if="typesQuery.isLoading"` 恒真 → 字典类型列表
  永远渲染骨架屏（接口实际已 success 且计数显示 3，表象矛盾）。
- **为什么其他页没事**：MenusPage 等均按官方写法解构 `const { data, isLoading,
  isFetching } = useQuery(...)`，顶层 ref 在模板中自动解包。
- **判据技巧**：怀疑此坑时，通过
  `document.querySelector('#app').__vue_app__._instance` 遍历组件树读
  `setupState.xxxQuery.isLoading`，若为 `{ isRef: true }` 即中招；同理可读
  `__vue_app__._context.provides` 中的 QueryClient 直接检查缓存各查询的
  `status / fetchStatus`，区分「接口问题」与「响应性问题」。

## 10. KeepAlive 池内路由组件禁止严格匹配 useSearch/useParams（React 端）

**结论：实例池渲染的路由组件脱离了路由树 MatchContext，在「match 已移除但组件
仍在渲染」的窗口内，`Route.useSearch()` / `Route.useParams()` 等严格匹配 hook 会抛
`Invariant failed: Could not find an active match from "<routeId>"`。池内路由读
URL 参数一律用 `useSearch({ strict: false })` / `useParams({ strict: false })`
全局读取；`validateSearch` 保留负责写入校验。**

- **机制**（`@tanstack/react-router` 1.168.x）：严格匹配经
  `useMatch({ from })` → `router.stores.getRouteMatchStore(routeId)` 派生 store
  读 match；导航提交（`setMatches`）会把离开页面的 match 从 `matchStores` /
  `matchesId` 中删除，snapshot 变 `undefined`，selector 的 `shouldThrow` 分支即抛
  上述 Invariant（`apps/react/src/routes/_authenticated/my-notices.tsx` 注释为首例记录）。
- **偶现根因是竞速**：离开页面时池面板的过渡帧仍 visible；开启路由 VT 动画时，
  池提交（`startViewTransition` 回调，下一帧）晚于 matches 提交（`onReady`
  微任务）→ 窗口必踩；无动画时 `useLayoutEffect` 同步提交先行 → 不崩。次级路径：
  hidden 保活实例被全局状态更新（标签增删/刷新、菜单刷新等）拖动被动重渲染
  （`keep-alive-outlet.tsx` 注释中的已知边界「隐藏实例仍订阅 Router Context」）。
- **项目先例**：`my-notices.tsx`、`org/directory.tsx` 用
  `useSearch({ strict: false })`；`notice-detail-page.tsx` 用
  `useParams({ strict: false })`（全仓唯一动态路由
  `org/notices_.$noticeId.tsx`）。登录页 `sign-in.tsx` 的 `Route.useSearch()`
  在 `(auth)` 布局、不入池，不受影响。
- **防回归守卫**：`apps/react/src/lib/__tests__/strict-route-hooks.test.ts` 静态
  扫描池内组件源码范围（`routes/_authenticated` + `features` / `layouts` /
  `hooks` / `components`），拦截 `Route.useXxx()`、`useXxx({ from })`（含
  `shouldThrow: false` 豁免）与无参 `useParams()`（池内读到布局层 params
  恒空对象，静默取值 bug）；`pnpm test`（vitest）阶段即报红，附修复指引。
- **strict:false 的读取路径**：从最近 match（池内即 `_authenticated` 布局
  match）的 `match.search` 读取；search 自全量 location search 逐层继承，父级
  match 含 URL 上全部参数（含子路由参数），故能读到。但它**不经过**本路由
  `validateSearch` 的规整（`?deptId=` 空串原样返回），读取侧需按同样规则自行
  规整。
- **Next.js 端无此问题**：App Router 无实例池（页面切走即卸载），且
  `useSearchParams()`（`next/navigation`）读当前 URL、不依赖 route match。

---

## 11. 列表排序口径：权重 / 序号 / 流水 / 内容四型 + id 兜底（NestJS 端，契约 v1.7.2）

**结论：全站分页列表统一为「主排序列 → createdAt 降序 → id 降序」的兜底链；
主排序列按实体语义分四型，sort 方向不搞全站一刀切。**

- **四型口径**（契约 v1.7.2，实现为各 service 的 `orderBy`）：
  - **权重型**（sort 降序，数字越大越靠前）：角色列表、部门树/分页列表。
    语义是「权重大的在前」，新增想置顶填大数字即可，无需批量调整存量。
  - **序号型**（sort 升序，小在前）：菜单树（`/menus`、`/menus/tree`）、字典项。
    菜单 sort 是**导航序号**（seed：系统管理=1 在前），字典项 sort 是**枚举序**
    （启用=0 在前、下拉顺序依赖它）——翻转方向 = 全站侧边栏/字典下拉倒序，
    且需迁移线上共享库数据，故方向锁定为升序，靠注释与契约说明防误改。
  - **流水型**（createdAt 降序）：日志、站内信、字典类型列表、岗位成员列表。
  - **内容型**（置顶优先）：公告列表 `isTop DESC → 主排序列 → createdAt DESC → id DESC`。
- **id 兜底是分页正确性而非风格**：PostgreSQL 对非唯一排序列不保证稳定顺序，
  createdAt 精度内同秒多条时，仅按时间排序翻页会出现重复行/丢行；全表主键为
  text nanoid（唯一稳定），`id DESC` 作为最终 tie-breaker 消除该问题。
- **表头排序只替换主排序列**：`GET /users`、`/org/posts`、`/org/directory`、
  `/org/depts`、`/notices` 接受 `sort`（白名单防注入）+ `order` 参数，仅覆盖链首
  业务列；次级 `createdAt DESC + id DESC` 固定（主列即 createdAt 时不重复拼接）。
  菜单/角色/字典项列表为写死排序，不支持表头排序参数。
- **角色摘要同口径**：用户管理 / 我的账户内嵌的 roles 摘要列表排序与角色管理
  列表一致（`sort DESC, name ASC`），避免「角色列表排第一的角色在用户详情里
  排最后」的错位观感。
- **教训**：改动 sort 方向前必须先核对 seed 与存量数据的语义方向——
  「统一方向」只对权重语义成立；序号语义的实体（菜单/字典项）方向由数据定义，
  代码跟着数据走，不跟「统一」走。



---

## 12. 用户/密码输入长度约束：bcrypt 72 字节截断是隐性口径（NestJS 端，契约 v1.7.3）

- **bcrypt 只取前 72 字节（UTF-8）**：项目用原生 `bcrypt` 6.0.0，其 README 明确
  超出 72 字节的输入「被忽略」——不报错、**静默截断**。后果是「设置 100 位密码，
  前 72 字节即可登录」，与用户预期不符；且 72 是**字节**不是字符（中文/emoji 每字符
  2-4 字节）。DTO 层 `@MaxLength(72)` 是字符级近似（全 4 字节字符时字节数仍可超 72），
  把风险从「无限长」收敛到「最多 288 字节」，边缘场景接受截断不报 500。
- **前后端口径统一为「6-72 位」**：服务端三处 DTO（`CreateUserDto.password` /
  `ResetPasswordDto.newPassword` / `UpdateAccountPasswordDto.newPassword`）补
  `@MaxLength(72)`；React 三处表单（用户新增 / 重置密码弹窗 / Account 改密卡）zod
  同步 `.max(72)`，i18n 文案写「6-72 位」。上限常量 `PASSWORD_MAX_LENGTH` 由
  `user-form-dialog.tsx` 导出、重置密码弹窗复用。
- **文本字段两端同规**：username / displayName 后端补 `@MinLength(1) @MaxLength(50)`
  + `@Transform` trim（与前端 zod `.trim()` 口径一致——trim 后的值才参与唯一索引与
  `ADMIN_USERNAME` 精确比较，带空格绕过保护属于脏数据）；email 补 `@MaxLength(100)`；
  employeeNo 原本就有 `@MaxLength(50)`。前端 4 字段（username / displayName / email /
  employeeNo）用 `InputGroup.Suffix` 实时字数 `x/上限`（参考 `dict-type-form-dialog`）。
- **注意**：`ValidationPipe` 需 `transform: true`（`main.ts` 已配）Transform 才会在
  validate 前执行——trim 后的值参与 `@MinLength(1)` 校验，纯空格输入会被拦截。

---

## 13. vue-i18n 与 i18next 文案语法冲突：裸 `@` 编译崩溃 + Reka Select 空串 value（Vue 端）

- **裸 `@` 是 vue-i18n linked message 语法前缀**：`sync-locales` 从 react 复制的
  文案含 `@`（如 `features.users.form.emailPlaceholder` = `name@example.com`）时，
  vue-i18n 把 `@e...` 解析为 linked format，消息编译抛 `SyntaxError: Invalid linked
  format`（unhandledrejection），**引用该文案的组件渲染中断**——表现为「点击新增
  用户弹窗不打开、控制台报错」。i18next 无此语法，react 真源无需修改。
- **修复机制在同步脚本**：`apps/vue/scripts/sync-locales.mjs` 在 `cpSync` 后递归遍历
  `locales/<locale>/*.json`，把消息值中的 `@` 统一转义为字面量插值 `{'@'}`；先还原
  已有 `{'@'}` 再统一转义保证**幂等**。JSON 往返用 `JSON.stringify(msg, null, 2)`，
  与源格式（2 空格缩进扁平键）一致，diff 仅含转义行。注意 `readdirSync` 不递归，
  locale 是两级目录结构，必须自写递归收集。
- **Reka UI 保留空串 SelectItem value**：Nuxt UI `USelect` 底层 Reka UI 约定空串
  value 是「清除选择回到 placeholder」的保留值，业务空选项（性别「未设置」
  `{ value: '' }`、主岗「无主岗」）会刷 `A <SelectItem /> must have a value prop
  that is not an empty string` 告警。修法：**哨兵值 + 提交/回显映射**——组件内定义
  `GENDER_UNSET = "unset"` / `MAIN_POST_NONE = "none"`，schema 枚举含哨兵，提交经
  `toNullable(value, sentinel)` 转 `null`（泛型 `Exclude<T, S>` 保持 API 入参字面量
  类型），回显 `null ?? sentinel`；列表 store 联动 watch 需排除哨兵避免误重置。
- **排查提醒**：`UModal` 关闭后 teleport DOM 残留（视觉已卸载、a11y/DOM 查询仍可见），
  自动化判定弹窗开关必须按 `display`/`offsetParent` 过滤或以截图为准（M1 已知问题在
  用户表单验证中再次出现）。

---

## 14. UInputDate 与字符串日期字段桥接：writable computed，state 语义不变（Vue 端）

- **`UInputDate`/`UCalendar` 的模型是 `DateValue`（`CalendarDate`）对象**，而项目
  API 契约与 UForm zod schema 的日期字段是 `YYYY-MM-DD` 字符串。不要把 schema/state
  改成对象语义——用 writable computed 桥接：`get` 把 `state.entryDate` 字符串经
  `parseDate`（`@internationalized/date`，非法抛错 catch 后返回 undefined = 未设置）
  转为 `CalendarDate`，`set` 用 `toString()` 转回 `YYYY-MM-DD`（`CalendarDate.toString()`
  即 ISO 扩展格式）。这样 zod 校验（`ENTRY_DATE_RE`）、编辑回显、提交 `|| null` 映射
  全部零改动，`UCalendar` 弹层与 `UInputDate` 共用同一 computed 即可双向同步。
- **`UInputDate` 的 `placeholder` prop 是日期不是文本**（Reka DatePickerRoot 的
  占位 `DateValue`，控制无值时日历聚焦月份），传字符串会 TS 报错；分段输入的空态
  占位（yyyy/mm/dd）由组件内置渲染，无障碍名用 `aria-label` 提供。
- **日历弹层结构**：`#trailing` 插槽内 `UPopover :reference="input?.inputsRef.at(-1)?.$el"`
  把日历锚定到最后一个分段输入（官方示例 `inputsRef[3]` 同义，`.at(-1)` 对粒度变化
  更稳）；popover 打开后自身也是 `[role=dialog]`（与业务 UModal 同角色），自动化
  判定弹窗可见性需按内容区分；日期单元格定位用 `div[data-reka-calendar-cell-trigger]`
  [data-value="YYYY-MM-DD"]（v4 不渲染 `table[role=grid]`）。既有范例：
  `NoticeFormDialog` 发布日期 / `UserFormDialog` 入职日期。

---

## 15. Vue 端路由过渡 VT 编排：守卫内启动 + afterEach 放行（Vue 端，M3）

**结论：Vue Router 没有 React 端 `displayedPath` 双缓冲的等价物，路由过渡在导航
流程内编排——`beforeResolve` 里启动 ViewTransition（此时浏览器捕获真实旧帧），
`await` 快照回调被调用后再放行导航；导航提交、RouterView 渲染新页并在
`nextTick` 落到 DOM 后 resolve 回调的 Promise，浏览器据此捕获新帧并播放 CSS 预设。**

- **为什么不在 KeepAliveOutlet 里自管呈现路径**：RouterView 作用域插槽的 VNode 由
  内部 `matchedRouteRef` 驱动，pending 期间继续渲染旧 VNode 需要克隆并与其内部
  状态博弈；Nuxt `experimental.viewTransition` 验证过的守卫编排更稳。Vue 端
  `router.beforeResolve/afterEach` 在 KeepAliveOutlet `setup` 内注册、
  `onUnmounted` 注销——登录页等布局外场景天然无路由动画（React 端为整树替换语义）。
- **回调放行链**：`beforeResolve` 创建两个 promise——`ready`（VT 快照回调被调用时
  resolve，放行导航）与 `rendered`（`afterEach` 后 `nextTick` resolve，表示新页
  DOM 已提交）。回调返回 `Promise.race([rendered, 2s 超时])`，超时兜底防极端情况下
  页面被快照层冻结。快速连续导航：新导航覆盖 `pendingNavigation` 时先放行旧回调，
  旧 VT 随新 `startViewTransition` 自动 skip；`afterEach` 按 `to` 引用匹配仅处理
  本次登记（守卫与 afterEach 收到同一 `toLocation` 引用），被取消的导航无论成败都
  放行避免回调悬挂。
- **主体区命名**：UDashboardPanel 的 body（滚动容器）经 `:ui="{ body: 'route-vt-main' }"`
  绑定 `.route-vt-main { view-transition-name: main-content }`——不能用 React 端的
  `data-vt-name` 属性方案（无法给组件内部元素加属性），主题切换摘名规则同步改为
  `html[data-theme-transition] .route-vt-main`。React 端曾在
  `05f5cff` 全宽布局改造时误删 `<main>` 上的 `[view-transition-name:main-content]`
  类（仅剩 data-vt-name 标记，main-content 快照组不存在、路由动画静默失效），
  `3939abe` 已补回——Vue 端实现 UI 组件 `:ui` 无法附加属性时的 class 等价方案。
- **门控与 toast**：`lib/route-vt.ts` 的 `startRouteVt` 在 VT 期间设
  `html[data-route-vt]`，route-transitions.css 的动画选择器要求该标记与常驻
  `data-route-transition` 同时存在；已核实 Nuxt UI / Reka UI 的 toast 走 CSS
  transition 不启动根级 VT，门控为纯防御。标签「刷新」复用同套门控：已应用序号
  （`appliedRefreshSeq`）与 store 分离，VT 回调内提交序号 + include 摘一拍。

---

## 16. Vue 端 M4 冒烟四条机制结论（常驻挂载查询 / 动态标题 / Nuxt UI locale 缺键 / 无渲染组件）

> 更新日期：2026-09-11。对应代码：`apps/vue/src/features/roles/use-grant-tree.ts`、
> `apps/vue/src/lib/route-access.ts`、`apps/vue/src/router/guards.ts`、`apps/vue/src/layouts/AdminLayout.vue`、
> `apps/vue/src/components/layout/TagsBar.vue`、`apps/vue/src/components/common/progress-provider/progress-bridge.vue`。

### 16.1 常驻挂载的浮层组件：依赖 props 的 useQuery 必须显式 `enabled` 门控

**结论：Vue 端浮层（Drawer / Modal / Slideover）以 `v-model:open` 受控、组件常驻挂载时，
props 上的业务 id 在关闭态是空值；任何以该 id 为参数的 `useQuery` 都必须加
`enabled: computed(() => id !== "")`，否则页面加载即发出畸形请求。**

- **实例**：`RolesPage` 的 `<RoleGrantDrawer>` 无 `v-if`、关闭时传 `:role="null"`，
  抽屉内 `roleId = props.role?.id ?? ""`；`useGrantTree` 的 `roleMenusQuery` 无门控
  → 角色页一加载就请求 `GET /roles//menus`（双斜杠、空 id）→ 404 并污染控制台。
- **为什么 React 端没有**：React 端 `role-grant-drawer.tsx` 的 query 在抽屉组件内部，
  而抽屉由 HeroUI Modal 按需挂载（关闭即卸载），`roleId` 恒为有效值——
  **这是「框架挂载语义差异」而非业务逻辑差异**，跨端移植时容易漏。
- **修法**：`enabled: computed(() => roleId() !== "")`。注意 `queryKey` 用 computed
  时，`enabled` 同样需为响应式（`MaybeRefOrGetter`），否则切换角色不会重新取数。
- **同类排查面**：所有「列表页常驻渲染抽屉/弹窗 + 抽屉内按 id 取详情」的组合
  （用户重置密码、日志详情、岗位成员、公告详情等）都要检查同一模式；
  症状是页面初载出现 `/xxx//yyy` 或 `/xxx/undefined` 类请求。

### 16.2 文档标题 / 面包屑 / 标签标题必须支持动态路由前缀匹配

**结论：以 `Record<path, titleKey>[route.path]` 精确匹配的标题映射表无法覆盖动态路由
（`/org/notices/:noticeId`），必须补「精确优先 + 最长前缀兜底」的解析函数，且文档标题、
面包屑、多标签页标题三处共用同一函数。**

- **症状**：公告详情（站内信消费路由）文档标题回退为裸品牌名 `Better Admin`，
  面包屑与标签标题同时缺失。
- **实现**（`lib/route-access.ts`）：新增 `ROUTE_TITLE_PREFIX_KEYS`
  （`"/org/notices/": "menu.pageTitle.notices"`）+ `resolveRouteTitleKey(pathname)`
  （先查 `ROUTE_TITLE_KEYS`，未命中则取最长匹配前缀）。
- **三个消费点**：`router/guards.ts` 的 `afterEach`（`document.title`）、
  `layouts/AdminLayout.vue` 的面包屑兜底、`components/layout/TagsBar.vue` 的标签标题。
  改成解析函数时必须三处同改——只改一处会出现「文档标题对了、标签还缺」的割裂。
- **与 React 端对齐**：React 的 `staticData.titleKey` 挂路由定义上，动态路由天然继承
  同一 titleKey（`notices_.$noticeId.tsx` 与列表页同键），Vue 端需用前缀表手工等价。

### 16.3 Nuxt UI 4.11.0 locale 包缺键：组件回退会把**原始键名**渲染到界面

**结论：Nuxt UI 组件的兜底写法是 `props.x || t("someKey")`；当组件新增了文案而 locale
包未同步补键时，缺失的不是空白而是字面键名（用户可见）。项目内对这类组件必须显式传
文案 props，不能依赖 locale 包。**

- **实例**：`UDashboardSearch` 的 `:title="props.title || t('dashboardSearch.title')"`
  与 `:description` 同理，而 `@nuxt/ui` 4.11.0 的 `zh_cn.js` / `en.js` 中
  `dashboardSearch` 分组**只有 `theme` 键**（无 title / description）→ 命令面板顶部
  直接显示 `dashboardSearch.title` / `dashboardSearch.description`。
- **判据**：`UApp :locale` 已正确配置（同页面的分页、表格「暂无数据」等文案均为中文），
  仍出现 `xxx.yyy` 形态文本 → 即 locale 包缺该键，而非 i18n 未接入。
- **修法**（`AdminLayout.vue`）：显式传 `:title="t('layout.command.palette')"` /
  `:description="t('layout.command.search')"`，复用应用语言包（React 端 `layout.command.*`
  同键）。**不修改 node_modules**，也不因上游缺键引入 locale 覆盖层。
- **通用检查**：升级 `@nuxt/ui` 后，对新增/改动的组件文案键比对
  `node_modules/@nuxt/ui/dist/runtime/locale/en.js` 是否已提供，缺失即在调用处显式传入。

### 16.4 无渲染桥接组件的空模板触发 `vue/valid-template-root`

**结论：仅含注释的 `<template>` 会被 eslint-plugin-vue 判为「模板缺少子元素」；
无渲染组件应写 `<slot />`（默认插槽为空即不产出节点），而不是空注释模板。**

- **实例**：`progress-bridge.vue`（桥接 `useProgress()` 到模块级状态机的无渲染组件）
  长期携带 1 个 lint error，导致 `pnpm lint` 非零退出（M3 已记录为「未处理」）。
- **修法**：`<template><slot /></template>`，语义不变（无调用的默认插槽不渲染内容），
  `pnpm lint` 恢复 0 error。
- **注意**：`<slot />` 会把组件变成「透传默认插槽」，若误传内容会被渲染；
  真正的「零输出」语义需靠调用方不提供插槽内容维持，故该类组件应保留「无渲染」注释说明。

### 16.5 「是否要求登录」与「是否全屏」是两个维度：`PUBLIC_PATHS` 不可两用（Vue 端）

**结论：路由集合按职责拆分——`PUBLIC_PATHS` 只表达「无需登录」（仅登录页），
`FULLSCREEN_PATHS` 表达「不套 AdminLayout」（登录页 + 独立错误页）。两者此前由同一个
数组兼任，使「错误页匿名可访问」这一与 React / Next 不一致的行为被固化。**

- **历史成因**：`PUBLIC_PATHS = ["/sign-in", "/403", "/404", "/500"]` 同时被
  `isPublicPath()`（守卫放行）与 `isAdminLayoutRoute()`（布局分支 + VT 编排）消费。
  要让错误页要求登录时，直接删元素会连带把错误页判成「认证态页面」→ 套上
  AdminLayout（带侧边栏的错误页），与「全屏错误页」语义冲突。
- **正确拆法**：`isAdminLayoutRoute()` 判据改为 `!isFullscreenPath(path)`；守卫的
  `isPublicPath()` 随之只剩登录页——错误页自然落到「① 登录拦截」分支，未登录即
  `/sign-in?redirect=<原路径>`（对齐 React `beforeLoad` / Next `proxy.ts`）。
  catch-all 404 仍由路由 name（`/[...all]`）单独判定，不进 `FULLSCREEN_PATHS`。
- **验证口径**（2026-09-11 实测，后端可用时取得）：
  - 匿名访问 `/403` `/404` `/500` `/exception/403` `/settings/users` / catch-all
    → 全部跳 `/sign-in?redirect=…`；
  - 已登录访问 `/403` `/404` `/500` → 全屏渲染（正文仅错误页内容，无侧边栏 / Header），
    文档标题为 `errors.*.title`；
  - 已登录访问 `/exception/403` → 仍套 AdminLayout（异常页菜单语义不受影响）。
- **连带影响面**：`isAdminLayoutRoute` 同被 `AppShell`（布局分支）与 `KeepAliveOutlet`
  （路由过渡编排：仅布局内页面切换才播放）消费——拆分后错误页不再参与主体区 VT，
  与 React（VT 挂在 admin-shell 的 `<main>` 上、全屏页不在其中）口径一致。
- **判定原则**：新增「全屏但需登录」的页面（如未来的独立结果页 / 授权回调页）时，
  只加入 `FULLSCREEN_PATHS`，**不要**加入 `PUBLIC_PATHS`。

## 17. Vue 端命令式浏览器 API 收敛 VueUse + 进度条状态机响应式化（Vue 端，2026-09-12）

**结论：「注册即忘」类监听（fullscreenchange / window keydown / ResizeObserver）一律用
VueUse composable 托管，禁止手写 onMounted 注册 + onUnmounted 摘除对；非组件上下文
（api-client / 路由守卫）与组件的通信一律「组件订阅响应式状态」，不做「组件向模块注入
命令式引用」。**

- **VueUse 三处等价替换的关键语义**（替换前已核对已安装 `@vueuse/core@14` 源码）：
  - `useFullscreen()` 不传 target 默认作用于 `document.documentElement`，
    内部 `tryOnMounted` 挂载时同步一次全屏态（等效原 onMounted 手动 sync）；
  - `useEventListener(window, 'keydown', fn)` 注册随 setup 作用域自动摘除；
  - `useResizeObserver([el1, el2], cb)` 支持数组 target（template ref 挂载后注册、
    卸载自动断开）；ResizeObserver 规范保证 observe 后必派发一次初始回调，
    等效原 onMounted 的手动首调，无需再显式初始化。
- **进度条状态机（`lib/progress.ts`）响应式化**：原 React 平移的 `bindProgress()` 命令式
  桥接（组件向模块注入 start/stop 引用 + 时序参数）改为——状态（`pendingCount` /
  `routePending` / `active`）全部 ref 化，api-client / 路由守卫直接改状态；组件侧
  progress-bridge.vue 只 `watchProgress()` 订阅展示态边沿驱动 bprogress。时序参数收敛为
  状态机内常量（Vue 版 useProgress 不暴露 Provider 的时序 props，单一来源只能有一处）。
- **边沿 delay 必须同步判定，不能放进 watch 回调**：watch 回调异步（flush 批处理），
  若在回调里现算 delay，同 tick 内「路由触发后又来请求」会把路由场景 0ms 误判成请求
  场景 200ms。故 `sync()` 在边沿时刻同步把 delay 写入 `activeStartDelay`，订阅侧只读取。
- **冷启动窗口语义保持**：首屏导航在 `app.use(router)` 即触发，先于 Provider 内 bridge
  挂载；期间置位的 `routePending` 不补发 start——与原 `bindProgress` 不回放 sync 的行为
  一致（bprogress 冷启动首屏本就不出条）。

---

## 18. Next 端路由标题服务端化：generateMetadata + 语言 Cookie，与 usePageTitle 双轨（Next 端，2026-09-12）

**结论：App Router 下叶子路由的 `page.tsx`（薄服务端组件）直接导出 `generateMetadata`，
经 `lib/server/route-metadata.ts` 的 `generateRouteMetadata(titleKey)` 按语言 Cookie 渲染
标题进初始 HTML；`admin-shell` 的 `usePageTitle` 保留，负责运行期语言切换即时刷新。**
titleKey 与 React 端 TanStack Router 的 `staticData.titleKey` 一字不差（同一套扁平 i18n 键）。

- **为什么不用菜单树派生服务端标题**：标题来源本就是「每路由一个静态 i18nKey」
  （React 端 staticData 即如此，菜单树只影响侧边栏/面包屑）；静态 key 取词只读 Cookie
  + 内存语言资源，零 DB / 网络开销。走菜单树（getSessionUser + findMenuTree）会给每次
  客户端导航增加服务端查询，且与 proxy 的路径门控重复。
- **RSC 铁律：服务端模块只能引 `@/i18n/config`**——`@/i18n` 入口会连带评估
  react-i18next（其 createContext 在 react-server 构建中不存在）而崩溃。
  故 `createI18nInstance` 从入口下沉到 config.ts，入口仅 re-export 维持客户端
  （providers.tsx）引入路径不变。
- **`"use client"` 页面不能导出 metadata**：sign-in 页是唯一客户端页面本体，
  经新建 `app/(auth)/sign-in/layout.tsx`（服务端薄壳，仅导出 metadata + 透传 children）提供。
- **与 usePageTitle 的一致性**：两者消费同一套 key，终态字符串相同，无闪烁冲突；
  为此 `route-title.ts` 补登记 `/exception/403|404|500`（→ `menu.exception.*`，对齐 React）——
  否则服务端 metadata 的标题会被 hook 在水合后回写成应用名（先对后错的回归）。
- **边界（2026-09-22 复核已闭环，原表述作废）**：`/org/notices/[noticeId]` 详情页**已有** `generateMetadata`
  （`page.tsx:6-7` → `generateRouteMetadata("menu.pageTitle.notices")`，键与 React
  `staticData.titleKey` 一字不差），且页面是服务端壳、无需取数；当年「加 metadata 会造成首帧正确→水合后
  退化」的成因已解除——`lib/route-title.ts:66-96` 补了 `[noticeId]` 模板匹配，hook 不再把详情路径打回应用名。
  注意区分两层：**标签页标题**由 metadata 给（父级「公告管理」），**具体公告标题**走 tabs `syncMeta`
  （`notice-detail-page.tsx:84-92` 写 `title: notice.title` + `parentTitle`），与 React / Vue / Nuxt 同构。
- **验证**（2026-09-12 实测，next start + curl）：`/sign-in` 无 Cookie →
  「用户登录 - Better Admin」；带 `better-admin-language=en` → 「Sign In - Better Admin」
  （语言感知生效）；全屏错误页未登录被 proxy 重定向，属 §16.5 既有语义。
  叶子路由全部编译为动态渲染（ƒ），与根 layout 读 Cookie 的既有形态一致。
- **语言切换即时刷新的分工（2026-09-12 补）**：metadata 只在请求时计算，客户端切语言不会
  重跑——运行期刷新由订阅语言的客户端逻辑承担：管理区是 admin-shell 的 `usePageTitle`；
  sign-in 页在 admin-shell 之外，组件内新增 effect 订阅语言 store 重写标题（key 与 layout
  的 metadata 同源，终态一致）。Vue 端同问题同解：标题从 `router.afterEach` 迁至根级
  `composables/use-document-title.ts`（App.vue 挂载，watch「route.path + locale」，
  React `use-document-title` 的等价物）， afterEach 删除避免双源——afterEach 只随导航
  触发，切语言不导航标题即滞留旧语言。

---

## 19. React / Next 端进度条状态机 zustand 化 + useEventListener 收敛（React / Next 端，2026-09-12）

**结论：非组件上下文（api-client / 路由进度钩子）与组件的通信，React/Next 端的惯用解是
「模块内 zustand store + 组件侧订阅」；「注册即忘」类事件监听收敛到项目级
`hooks/use-event-listener.ts`。与 Vue 端 §17 同语义的 React/Next 收尾。**

- **行为零改动的关键论据**：zustand 的 `subscribe` 在 `setState` 时**同步**触发——
  原 `sync()` 里「边沿判定 → 直接调 actions.start/stop」的时序，改为
  「边沿判定 → setState → 订阅回调同步执行」后逐调用点等价（含快速连点下
  `pendingNavigation` 式覆盖语义由边沿判定天然保证）。
- **next 端同步动作不能走订阅**：`progressStart` 首个飞行请求的 `disableAutoStop()`
  必须在当拍同步发生（早于 @bprogress/next 在宏任务里检查 isAutoStopDisabled），
  与展示态边沿无关——故 `watchProgress` 登记模块级 `boundActions` 供模块同步调用，
  stop / enableAutoStop 才走订阅；退订时按引用相等清理登记。
- **时序常量收敛**：startPosition=0.3 / delay=200 / stopDelay=0 收进 progress.ts
  （取值与两端 Provider props 一致；那三个 props 仅影响未启用的锚点进度场景）。
  组件侧订阅经 `useEffect(() => watchProgress({...}), [actions])` 挂载，退订函数
  即 effect 清理，StrictMode 重复挂载安全。
- **`useEventListener` 约定**：target / type / listener / options 变化即重订阅；
  listener 传 `null` 表达「条件生效」监听（bulk-actions 未选中行不订阅 Esc 的
  原语义以此保留）；options 传对象需调用方记忆化。两端各一份（无共享包，允许
  各自演进）。
- **有意保留的手动监听**：tags-bar（React / Next）的 pointer / wheel / scroll
  监听群是拖拽编排核心且拖拽排序在途迭代，不纳入本次收敛。

---

## 20. dnd-kit 拖拽与 react-aria pressable 共存：激活事件必须走 React 捕获阶段（React / Next 端，标签栏拖拽排序）

**结论：当 dnd-kit 的 sortable/draggable 节点内部包含 react-aria pressable（如 HeroUI Button）
时，PointerSensor 的激活事件应改走 React 捕获阶段（自定义 Sensor 子类把 activator 的
`eventName` 设为 `onPointerDownCapture`），否则会被 `usePress` 的缺省 `stopPropagation`
切断，表现为「只能拖一次」或「完全无法拖拽」。**

- **机理**：react-aria `usePress` 的 `onPointerDown` 冒泡 handler 调用 `triggerPressStart`，
  其返回值 `shouldStopPropagation` **缺省为 `true`**——只有 `onPressStart` 回调里显式
  `event.continuePropagation()` 才翻为 `false`；`onPressStart` 未传时同样执行
  `e.stopPropagation()`。React 合成事件的 `stopPropagation` 会同时终止原生传播，
  挂在外层容器上的 dnd-kit 合成 `onPointerDown` 永远收不到事件。
- **双层失效链（标签栏实测）**：① 初始态：按下即被 stopPropagation → 完全无法拖拽
  （`onPressStart=continuePropagation` 可修）；② press 状态机卡死态：拖拽后若吞掉
  click 的传播，`usePress` 依赖 click 复位 `isPressed` 的路径断裂，后续 pointerdown
  走「已按下」分支跳过 `triggerPressStart`、缺省 stopPropagation 再次生效 →
  「只能拖一次」——放行 click 不能完全根治（状态机还有其他错过收尾时机的路径）。
- **根治**：自定义 Sensor 子类覆盖 `activators`（`eventName: "onPointerDownCapture"`，
  handler 自查 `isPrimary` / `button` / 排除关闭热区）。React 合成捕获阶段先于冒泡阶段
  的 `stopPropagation` 分派，结构性免疫；dnd-kit 运行时仅把 eventName 当 listeners 的
  React prop key，类型上的字面量限制用断言绕过即可。
- **配套约束**：排序后的 click **不要吞传播**（交给 RAC 收尾状态机），防误导航改为在
  `onPress` handler 里检查 `sortMovedRef`（onPress 先于 onDragEnd 触发——RAC 的
  pointerup 在 target 上、dnd-kit 在 document 冒泡——ref 须在 `onDragStart` 置位，
  `requestAnimationFrame` 兜底复位）；关闭热区（原生捕获截停的 span）加 `data-tab-close`
  供 capture handler 排除。
- **落地**：`apps/react/src/layouts/components/tags-bar.tsx` 与 `apps/next/src/layouts/components/tags-bar.tsx`
  （`TabPointerSensor` + `SortableTabItem`，2026-09-12）；背景与验证详见 `docs/progress.md`
  对应条目。本文档原编号 §10（与 KeepAlive 池条目撞号），2026-09-12 指针清理时重编为 §20。

---

## 21. Nuxt 端 KeepAliveOutlet 保活宿主：Vue host 形态失效机理与 NuxtPage 内置 keepalive 重写（Nuxt 端，M4）

**结论：Vue 端「按路径命名宿主组件 + KeepAlive include=path」的保活形态，在 Nuxt 的
NuxtPage 动态渲染下不可用；必须改用 NuxtPage 内置 `keepalive` prop（include 按**页面
组件名**匹配），path → 组件名的映射经 `route.matched` 实时记录并随 sessionStorage 持久化。**

- **失效机理（两种形态均实测+取证）**：
  1. **slot 直通形态**（`<KeepAlive><component :is="host"><slot /></component></KeepAlive>`）：
     宿主停用期间其渲染 effect 依然活跃，路由变化时 slot 内的 NuxtPage 会跟随新路由
     重渲——停用的 users 宿主内部被「污染」为 roles 页内容，切回时状态已丢。
     实证：弹窗探针（users 页开新增弹窗 → 切 roles → 切回）跨导航不保留。
  2. **冻结 vnode 形态**（Vue 端蓝本：宿主 `h(props.page)` 渲染 NuxtPage 作用域插槽给出的
     页面 vnode）：缓存 Map（`__v_cache`）里宿主实例确实保留（`__v_cache` keys 含 path、
     kept=true、include 正确），但页面组件实例 uid 在切走切回后变化（1784 → 4194）——
     宿主被 KeepAlive 复用后 props/children（slot）仍会随父渲染更新，页面组件被新 vnode 重建。
- **取证手法**：`el.__vueParentComponent` 向上遍历组件链核对 KeepAlive 的 include 与缓存；
  KeepAlive 缓存 Map 挂在实例 `__v_cache`；页面实例身份用 `inst.uid` 对比（DOM 节点对比
  不可靠——UTable 内部 ReusableTemplate 会干扰）。
- **重写要点（`apps/nuxt/app/components/layout/KeepAliveOutlet.vue`）**：
  `<NuxtPage :keepalive="{ include: cachedNames, max: 10 }" :page-key="pageKey" />`；
  include = 已打开标签的**组件名**集合 ∩ 菜单 keepAlive 路径 ∖ 刷新中；组件名从
  `route.matched[0].components.default.__name` 取（watch matched 记录 + sessionStorage）；
  刷新 = `pageKey`（path#seq）递增强制重挂载 + include 摘一拍剪除旧缓存。
- **已知近似**：同名页面组件（控制台 `index.vue` 与 `settings/index.vue` 组件名同为。**（2026-09-22 更新：分组兜底页 `settings/index.vue` 已随 launch-audit #47 删除，当前不再有同名 index 组件对，该近似处于不触发状态；机制本身仍成立——将来若再引入同名页面组件会复现，故保留本条结论不删）**
  `index`）关闭其一将一并剪除两者缓存——仅损失缓存不影响正确性。
- **路由 VT 编排不受影响**：beforeResolve 捕旧帧 / afterEach 放行 / 方向感知照 Vue 蓝本
  挂同一组件（app.vue slot 包装、admin 区外编排条件已过滤）。
- 落地：`apps/nuxt/app/components/layout/KeepAliveOutlet.vue`；背景与取证过程详见
  `docs/progress.md` M4 条目（2026-09-13）。

## 22. @nuxtjs/i18n v10 接线三坑：vueI18n 路径 / files 加载绕过归一化 / 非组件取词（Nuxt 端，M0）

**坑一：`i18n.vueI18n` 路径相对于 restructureDir（`<rootDir>/i18n`），不是项目根。**
配 `vueI18n: 'i18n/vue-i18n.config.ts'` 会静默 WARN "not found, Skipping"（包内源码：
`findPath(layer.i18n.vueI18n, { cwd: layer.i18nDir })`）——应配 `'vue-i18n.config.ts'`。

**坑二：语言包不走 `locales[].files` 加载。** 语言包沿用 React 端 i18next 双花括号插值
（`{{status}}`），vue-i18n 用单花括号——Vue 端在 createI18n 前运行时归一化；若走 i18n
模块的 files 加载会绕过归一化，插值占位符显示为字面量。解法：在 `i18n/vue-i18n.config.ts`
显式 import 七域 JSON 合并 + 同一份 `normalizeInterpolation`（与 Vue 端同构，源 JSON 与
React 零漂移）；nuxt.config 的 locales 仅保留 code/language/name 元信息。扁平键 resolver
照常在该配置声明（`messageResolver` 直接对扁平 map 精确查找）。

**坑三：非组件模块取词。** Vue 端 i18n 是模块级单例（`i18n.global.t`）；Nuxt 端实例由
@nuxtjs/i18n plugin 创建（`nuxt.$i18n` = `getI18nTarget(i18n)` 即全局 Composer，包内源码
`Object.defineProperty(nuxt, '$i18n', { get })`）。api-client 等非组件模块经
`i18n-bridge`（plugin 启动时注入 getErrorMessage / setGlobalLocale，与 bindAuthSnapshot
同一解耦惯例），语言持久化仍由 language-store 管 localStorage（detectBrowserLanguage 关闭）。

- 落地：`apps/nuxt/i18n/vue-i18n.config.ts`、`apps/nuxt/app/plugins/i18n-bridge.ts`、
  `apps/nuxt/scripts/sync-locales.mjs`（@ 转义幂等，check-locales 对比前归一化还原）。

## 23. Nuxt 期依赖治理三条：TS 大版本 / 索引严格检查 / 名义类型双实例（Nuxt 端，M0-M2）

**① TypeScript 6.0.3 → 5.9.3**（Nuxt 模板默认 6.0.3，Next 5.6.3 / Vue 5.9.3）：TS 6 对
drizzle 0.45 的数组解构（`const [row] = await db.select()`）类型推断产生 30+ 处
`T | undefined` 误报，Next / Vue 同代码无报错——降级对齐 Vue 端实际解析版本。

**② 关闭 `noUncheckedIndexedAccess`**（Nuxt 4 默认开启，Next / Vue 未开启）：同上平移代码
误报源之一。注入通道：`typescript.tsConfig.compilerOptions` 可达 app tsconfig，但**写不进
nitro 生成的 server tsconfig**（该选项按顶层键合并）；server 侧需经 `hooks['nitro:config']`
设 `typescript.tsConfig.compilerOptions.noUncheckedIndexedAccess = false`（defu 深合并）。
`allowArbitraryExtensions`（Nuxt 4 默认开）会因 @nuxt/ui 的 `.d.vue.ts` 静态 shim 绕过
Volar SFC 泛型推断产生 UInputDate 误报，但根因是下条的双实例，修复后该选项保持默认。

**③ `@internationalized/date` 双实例**：模板期 lockfile 固化 reka-ui → 3.12.1，`pnpm add`
装出 3.12.4 根实例；该库类含私有字段（名义类型），跨实例不兼容导致 UInputDate 的
`CalendarDate` v-model 全部报型不匹配（错误信息 `InputDateModelValue<boolean>` 有误导性）。
pnpm-workspace overrides 统一到 3.12.4 根治。**教训：往既有 lockfile 的项目装依赖后，
凡出现「同版本号应兼容的库间类型不兼容」，先查 `.pnpm` 是否存在同名包多实例。**

## 24. 图标运行时零外网：serverBundle.collections 整包 + fallbackToApi:false（Nuxt 端，M0）

**结论：`icon.clientBundle` 没有 collections 选项**（包内类型仅 icons / scan /
includeCustomCollections / sizeLimitKb——已删的 nuxt-plan §4 初稿「clientBundle(collections)」
表述有误）；SPA 模式的整包集合由 **`icon.serverBundle: { collections: ['lucide', 'logos'] }`**
承担——本地 collection 打进 Nitro server bundle，运行时经本地 API `/api/_nuxt_icon`
提供（ssr:false 下 Nitro server 照常运行），配 **`fallbackToApi: false`** 禁止回退
Iconify CDN，实现运行时零外部网络依赖（DB 动态菜单图标名的唯一稳妥兜底；
静态写法的图标另经 `clientBundle.scan: true` 进客户端 bundle）。

- 落地：`nuxt/nuxt.config.ts` icon 块；背景见 `docs/progress.md` M0 条目（2026-09-12）。

## 25. Nuxt 端登录页无限循环：缺省 admin 布局在未登录首帧挂载，其副作用发出 401 请求（2026-09-14）

**现象**：未登录直访任意业务页，登录页反复整页重载（用户观感「进入登录页就又刷新一次」；早期版本表现为 `/sign-in?redirect=/` ↔ `/sign-in` 循环与白屏）。Vue / React 端无此问题。

**根因链（3002 冷启动实例 + server middleware 文件打点实证）**：
1. **`app.vue` 布局选择 `route.meta.layout ?? 'admin'`**：初始导航未完成（`route.meta` 为空）或守卫把业务路径重定向到 `/sign-in` 前的首帧，缺省解析为 **admin 布局**——未登录态下 admin 布局被短暂挂载，其副作用立即执行：布局自身的 `useMenus()`（无 `enabled` 门控，三端同构、均靠布局隔离）发 `GET /api/menus`、`NoticeBell` 发 `GET /api/notifications/unread-count`（文件打点实证：清存储直访 `/` 后 04:45:13/14 两条 noauth 请求）；
2. 无 token → 401 → api-client `refreshAccessToken` 无 refreshToken 失败 → `redirectToSignIn()` → 旧实现在登录页分支 `location.assign('/sign-in')`——**assign 同 URL 也是整页重载**；
3. 重载后模块级 `redirectingToSignIn` 防重标志归零，首帧再次挂载 admin 布局 → 再次 401 → 无限循环（URL 表现随 redirectToSignIn 是否带参而异）。
   Vue 端无此问题的本质：根组件按**认证态**控制布局，未登录时 AdminLayout 根本不挂载；React 端同理（根路由按 auth 分支）。M0-M5 走查均为已登录态，未复测干净未登录直访，故未暴露。

**修复（三层，缺一不可）**：
1. **治本**（`apps/nuxt/app/app.vue`）：`layoutName` 缺省分支改为 `auth.isAuthenticated ? 'admin' : 'auth'`——未登录时 admin 布局树完全不挂载，对齐 Vue / React 端「布局跟随认证态」语义；显式 `meta.layout`（登录页 auth / 错误页 empty）优先不变；
2. KeepAliveOutlet 菜单查询 `enabled: auth.isAuthenticated` 门控（一轮修复保留；该组件全局挂载属于 Nuxt 端特有形态，防御性保持）；
3. **防御**（`apps/nuxt/app/lib/api-client.ts`）：`redirectToSignIn` 在 `pathname === '/sign-in'` 时直接 return（assign 同 URL 也是重载，会造成「登录页闪刷新」；未登录访问受保护页面的跳转由路由守卫统一处理）。

**redirect 参数规则（用户拍板，对齐 Next 端 `proxy.ts` `buildSignInRedirect` 既有规则）**：`target === "/"` 跳 `/sign-in` **不带参数**（首页本就是登录后的默认落点），其余路径带 `redirect=<完整路径>`（encodeURIComponent）。nuxt 端路由守卫①（`auth.global.ts`）与 `redirectToSignIn` 两处同规则。**跨端现状（2026-09-22 逐端复核，替换原「React / Vue 仍为一律带参 / 一律裸跳旧形态」的过期备案）**：**路由守卫层四端已收敛**（React `routes/_authenticated/route.tsx:17` / Next `proxy.ts:36-46` / Vue `router/guards.ts:52-56` / Nuxt `middleware/auth.global.ts:50-54` 均为根路径裸跳、其余带参）；唯一残留分歧在 **api-client 的 401 硬跳层**——React `lib/api-client.ts:68`、Next `:41`、Vue `:83` 一律裸跳，Nuxt `app/lib/api-client.ts:91-97` 按本规则带参。四端消费侧都有 `isSafeRedirect` 校验，故裸跳不构成安全问题，只是回跳体验差异（该层触发时用户已登录态失效，多数场景仍在原页）。**已按方案 C 收敛（2026-09-22，用户拍板）**：Nuxt 的 `redirectToSignIn` 改为与其余三端同形的裸跳，但**保留**其独有的「已在 `/sign-in` 则早退」防御（别端缺这条，登录页收到意外 401 会整页重载）；同时把 `redirectingToSignIn = true` 移到该早退之后——原写法在此路径下（:80 置位 → :84 返回）会把标志位永久置真，之后真正的会话失效跳转反被自身挡掉。结论：**守卫层带参、api-client 层裸跳**是四端统一形态。

- 验证场景矩阵（IAB 实测 + 3002 冷启动实例文件打点，三轮修复后复测）：无痕清存储直访 `/` → 一步裸 `/sign-in`，**全程零 /api 请求、无整页重载**（navType=navigate）✅；业务路径 `/settings/users` 直访 → `/sign-in?redirect=/settings/users` ✅ → 登录后回跳原页渲染正常、登录后全部请求带 Bearer ✅；已登录访问登录页 → 弹回 `/` ✅；lint 净 + test 9 文件 95 用例全绿。

**后续调整（同日）：修复 1 改为纯路径判定——认证态驱动布局在登录 / 退出流程产生错乱帧**

- **现象**：登录成功后「登录页表单变成控制台页面，然后再进入 AdminLayout」，退出同样错序。
- **根因**：
  1. **退出**——`logout()` 内 `clearSession()` **同步**置 `isAuthenticated=false`，此刻 route 仍停在业务页（无显式 `meta.layout`），修复 1 的缺省分支立刻回退为 `auth`：**auth 布局套着尚未离开的控制台页面**渲染，直到撤销请求返回、`router.push('/sign-in')` 完成才出现表单。窗口 = 一次网络往返（`AbortSignal.timeout(5_000)` 上限），每次退出必现。
  2. **登录**——Nuxt 布局经 `#build/layouts` 以 `defineAsyncComponent(() => import(...))` 注册（`nuxt/dist/index.mjs` `layoutTemplate`），**不属于 vue-router 导航期加载的路由组件**（`preloadRouteComponents` 亦不覆盖），导航确认后 admin 布局才首次拉取，首载窗口内 `NuxtLayout` 渲染异步占位、整个视口空白（slot 中的 `NuxtPage` 随之不渲染）。叠加 `KeepAliveOutlet.beforeResolve` 只判 `isAdminLayoutRoute(to)` 未判 `from`，登录导航（/sign-in → /）也被纳入路由 VT：afterEach + nextTick 放行时布局尚未就绪，VT 捕获的新帧为空白，动画结束后布局与页面才「跳」出来。
  3. 蓝本为何无此问题：Vue 端 `AppShell.vue` 布局判定是 `isAuthLayoutPath(route.path)` / `isAdminLayoutRoute(route)` **纯路径驱动 + 静态 import 同步渲染**，布局与页面在同一渲染周期原子切换；React 端 KeepAliveOutlet 挂在 AdminLayout **内部**，跨布局导航根本不经过它。修复 1 当时对齐的「Vue / React 按认证态控制布局」表述不准确——两端实际是**按路由位置**控制布局，认证态只决定守卫是否放行。
- **三处修正**：
  1. `app.vue` `layoutName` 缺省分支改为纯路径判定：`isAuthLayoutPath` → `auth`；`isAdminLayoutRoute` → `admin`；否则 `empty`（显式 `meta.layout` 仍优先）。**修复 1 的防护为何依然成立**：Nuxt 客户端入口 `nuxt/dist/app/entry.js` 为 `await applyPlugins` → `app:created` → `app:beforeMount` → `vueApp.mount`，而 `nuxt/dist/pages/runtime/plugins/router.js` 在 applyPlugins 阶段**无条件** `await router.isReady()`——首帧渲染时初始导航（含全局中间件与守卫重定向）已完成，未登录直访业务路径时 route 已是 `/sign-in`（显式 auth），不存在「meta 为空 / 重定向前的首帧」；「未登录 + 业务路径」的组合只出现在退出窗口，此时 admin 布局本就挂载、无新增副作用，且与 Vue 端同一窗口的行为完全一致（蓝本已长期验证）。
  2. `KeepAliveOutlet.beforeResolve` 增加 `!isAdminLayoutRoute(from)` 早退：仅 AdminLayout 内的页面切换播路由 VT（落实 route-access.ts 注释原意「仅布局内的页面切换才播放主体区动画」）。
  3. `sign-in.vue` setup 内 `void import('@/layouts/admin.vue')` 预热 admin 布局 chunk。Vite import analysis 将其解析为与 `#build/layouts` loader **完全相同**的模块 URL（dev 下含同一 HMR 时间戳：`/_nuxt/layouts/admin.vue?t=…`，经 dev server 转换产物比对实测一致；build 下为同一 chunk），登录切布局时 loader 直接命中模块缓存、同步渲染。
- **复测**：IAB 无痕直访 `/settings/users` → 一步 `/sign-in?redirect=/settings/users`，`navType=navigate`、**零 /api 请求**、admin 布局未挂载 ✅；登录页渲染正常 ✅；lint 净 + test 9 文件 95 用例全绿。登录 / 退出的端到端视觉复测需真实凭据，待用户自测。

## 26. Nuxt 端 `useRoute()` 是快照：NuxtPage `page-key` 取自它会形成「输入依赖输出」的同步死锁（2026-09-14）

**现象**：菜单进入异常页 `/exception/403`，再点 404、500——页面主体正确切换，但标签栏不新增标签、激活态与面包屑（含文档标题）一直停在 403。

**机制（Nuxt 源码，`nuxt/dist/pages/runtime/`）**：

1. **`useRoute()` 不是 vue-router 的实时路由**：`plugins/router.js` 把 `nuxtApp._route` 定义为 `shallowRef(router.currentRoute.value)` 快照，只在两处同步：`afterEach` 判定 to / from **末级页面组件相同且 route key 相同**时立即 `syncCurrentRoute()`；否则等 **NuxtPage 的 Suspense `onResolve`** 里 `nuxtApp._route.sync()`（`page.js`，随后触发 `page:finish`）。设计意图是布局层（面包屑 / 标题）与页面渲染同步更新、不在过渡期提前跳变。
2. **Suspense 是否 resolve 取决于分支 vnode 是否「换根」**：Vue `patchSuspense` 中 `isSameVNodeType(newBranch, activeBranch)`（同 type 且同 key）为真时只做普通 patch、**不 resolve**；为假才走 pending → resolve → `onResolve`。NuxtPage 的分支 vnode 是 `RouteProvider`，`key = generateRouteKey(routeProps, props.pageKey)`——**传了 `page-key` 就以它为 key**；开启 keepalive 时 NuxtPage 还会按 **页面组件名** 缓存派生的 `PageRouteProvider`（dev 下 `routeProviderKey = componentName`，prod 下为组件对象），同名页面复用同一个 provider 组件类型。
3. **死锁链**：`KeepAliveOutlet` 的 `pageKey = useRoute().path#seq` —— 取的是 `_route` 快照。导航后 RouterView 已用实时路由渲染新页面组件（内容正确），但 `pageKey` 仍是旧路径；若新旧页面的 provider **type 也相同**（同名组件），Suspense 判定同 vnode → 只 patch → 不 resolve → `_route.sync()` 永不调用 → `_route` 冻结 → 所有 `useRoute()` 消费者（TagsBar `openPath` / 面包屑 / `useDocumentTitle` / `pageKey` 自身）停在旧值。**输入（pageKey）依赖输出（`_route`）**。
4. **为何异常页首先暴露**：三个异常页平移时因组件自动导入去掉了 `<script setup>`，成为纯模板 SFC——编译产物**没有 `__name`**，dev 下三页共用 `defineRouteProvider(undefined)` 同一 provider 类型，正好凑齐「同 type + 同 key」。普通页面各有 `__name`，靠 type 变化触发 resolve 而未暴露，**但 key 先旧后新导致每次切页页面组件被挂载两次**（第一次 key 为旧路径，`_route.sync()` 后 pageKey 变化再换根一次）。另经编译产物实证 `pages/(authenticated)/index.vue` 与 `settings/index.vue` 的 `__name` 同为 `index`，控制台 ↔ 系统设置切换踩的是同一个死锁。

**修复**：
1. `KeepAliveOutlet.pageKey` 改取 **`router.currentRoute.value.path`**（vue-router 实时路由）——这正是 NuxtPage 不传 `page-key` 时 `generateRouteKey` 用 `routeProps.route`（RouterView 实时路由）的等价行为。导航一确认 key 即变化 → Suspense 换根 → resolve → `_route.sync()` → 布局层随之更新；页面组件也回到单次挂载。组件内其余 `route.*` 读取（滚动回顶、刷新判定、组件名记录）保留 `useRoute()`——它们消费的正是「与页面渲染同步」的语义。
2. 三个异常页补回 `<script setup lang="ts">`（对齐 Vue 端写法），编译产物恢复 `__name` 为 `403` / `404` / `500`，dev 与 prod 的 provider 划分一致，`KeepAliveOutlet` 的 path → 组件名映射也能登记它们。

**规则沉淀**：Nuxt 端凡是**驱动** NuxtPage 渲染的输入（`page-key`、keepalive include 派生源等），一律取 `useRouter().currentRoute`，不得取 `useRoute()`；`useRoute()` 只用于**消费**页面渲染结果的布局层展示（面包屑 / 标题 / 标签激活态）。页面 SFC 不得省略 `<script setup>`（组件名是 Nuxt keepalive 分支与本项目保活映射的键）。

- 验证：eslint 净 + test 9 文件 95 用例全绿；dev server 编译产物比对——异常页 `__name` 从空变为 `403/404/500`，`pageKey` 已读取 `router.currentRoute.value.path`。异常页 / 同名 index 页的切换端到端复测需登录态，待用户自测。

## 27. HeroUI 全局 BEM 组件类会命中第三方库输出的同名 className（React / Next 端，Playground Phase B）

**现象**：Playground 代码块页（vendor 自 rare-ui，`prism-react-renderer` 高亮）中 JSX 标签属性之间的空格全部消失，`<Modal.Backdrop isOpen={...} onOpenChange={...}>` 渲染成 `<Modal.BackdropisOpen={...}onOpenChange={...}>`；纯 JS 行（`import` / `const`）不受影响。

**机制**：`@heroui/styles` 以**全局 BEM 类名**发布组件样式（`.button` / `.card` / `.chip` / `.tag` / `.label` / `.link` …），并非 CSS Modules 或前缀命名空间。prism 为每个 token 输出语义 className（`token tag` / `token attr-name` / `token punctuation` …），其中 **`tag` 与 HeroUI Tag 组件的 `.tag` 撞名** → JSX 标签 token 的 `<span>` 被套上 `display: inline-flex` 等 Tag 组件样式；flex 容器会丢弃仅含空白的匿名文本，于是属性间的空白 token（同为 `tag` 类型）折叠为零宽。已扫描 `@heroui/styles/dist/*.css` 逐一比对 prism 全部 token 名，**目前仅 `tag` 一处撞名**，但机制是通用的：任何向 DOM 输出通用英文单词 className 的第三方渲染器（语法高亮、Markdown 渲染、图表库 legend 等）都可能被 HeroUI 组件样式误染。

**修复**：token `<span>` 只取 `getTokenProps()` 的 `style` / `children`，不透传 `className`——prism-react-renderer 的主题颜色本就走内联样式，className 仅语义用途，丢弃无损（`apps/react/src/features/playground/code-block/code-block.tsx`）。

**规则沉淀**：React / Next 端引入会自行输出 className 的第三方渲染组件时，先 grep 其可能输出的类名是否与 `@heroui/styles` 组件类（`.<component>` 单词级）撞名；能不透传 className 就不透传，必须保留时在组件根上加作用域并用 `[&_.tag]:...` 之类的后代选择器复位。

- 验证：修复后 DOM 文本与像素级渲染均恢复空格；`display` 回到 `inline`。

## 28. Vue `<Transition mode="out-in">` 遇高频 key 变化会让内容永久不可见：并行进出 + 离场 absolute 才是 popLayout 的等效写法（Vue / Nuxt 端，Playground Phase B）

**现象**：Grid Reveal 演示页「模拟生成」期间，说明条应显示「AI 正在生成 X%」，实际完全看不到文字；生成前的「等待生成…」与生成后的「生成完成」均正常。用户本地 GUI 发现（2026-09-16）。

**机制**：说明条文案切换写成 `<Transition mode="out-in"><span :key="caption">…</span></Transition>`。生成期间百分比每 80ms 递增一次，`caption` 与 key 随之变化。`out-in` 是**串行**语义——旧元素的 leave 过渡（0.14s）完成后才插入新元素；变化频率（80ms）快于 leave 时长，每次变化都在上一轮 leave 未结束时到来，挂起的新元素被更新的元素替换、始终不插入 DOM，即便 leave 偶尔完成、刚 enter 的元素也在 80ms 内再次被送去 leave。稳态就是文字长期处于 opacity 递减 / 未挂载状态。key 稳定的两个态不触发切换，故不受影响。React 端 rare-ui 用的是 `AnimatePresence mode="popLayout"`：新元素**立即插入并占位**，旧元素 `position: absolute` 脱离文档流并行淡出，任何变化频率下新文字都可见。

**修复**：去掉 `mode="out-in"`（默认并行进出），`.gr-text-leave-active { position: absolute; left: <容器内边距> }` 让离场文字脱流、新文字立即占位（`apps/vue/src/features/playground/grid-reveal/GridReveal.vue`、Nuxt 端同款）。副作用是容器宽度随文字长度即时变化（React 端的 `layout` 宽度动画不复刻）。

**规则沉淀**：Vue / Nuxt 端把 motion 的 `AnimatePresence mode="popLayout"` 翻译成 Vue Transition 时，等效写法是**默认并行模式 + `*-leave-active { position: absolute }`**，不是 `mode="out-in"`；`out-in` 只适用于 key 切换间隔明显大于 leave 时长的低频场景（如手动点击切换 Tab）。凡是由计时器 / 进度 / 实时数据驱动 key 变化的文案与数字，一律用并行模式。同理 `<TransitionGroup>` 的离场元素也应 absolute 脱流，其余元素的 FLIP 才能立即计算终点（AnimatedCounter 已按此实现）。

- 验证：用户本地手动测试通过（Vue 端 5174，2026-09-16）。

## 29. HeroUI 组件样式在 `components` 层、Tailwind 工具类在 `utilities` 层：工具类无条件覆盖组件样式（React / Next 端，Playground 主题切换动画页）

**背景**：主题切换动画演示页要把 HeroUI `Button` 做成「渐变描边圆钮」——`variant="ghost"` + **实心圆底**（用于遮出 1px 渐变环）+ 正圆 + 自定义图标尺寸。直觉上会担心工具类打不过组件自带样式，从而去写 `!important` 或内联 style。

**机制**：`@heroui/styles/dist/index.css` 第 1 行即 `@layer theme, base, components, utilities;`，`./components/index.css`（含 `button.css`）**经 `layer(components)` 引入**。`apps/react/src/styles/globals.css` 又在其后 `@import "tailwindcss"`。CSS 级联中**层序优先于选择器优先级**，`utilities` 晚于 `components`，因此**任何 Tailwind 工具类都无条件覆盖 HeroUI 组件样式**——不需要 `!important`，也不受组件选择器特异性（如 `.button--icon-only.button--sm` 双类、`.button svg:not(...)` 后代选择器）影响。

**三条推论**：

1. `bg-surface` 覆盖 `.button--ghost { --button-bg: transparent }`（`.button` 的 `background-color: var(--button-bg)`）——这正是「外层 `rounded-full p-px` 打渐变底 + 内层按钮实心底遮出圆环」可行、无需内联样式的原因。
2. `rounded-full` 覆盖 `.button` 的 `rounded-3xl`；自定义 `size-*` 覆盖 `.button svg:not([data-slot=…])` 的图标尺寸规则。
3. **反向副作用（易踩）**：HeroUI 的 `:hover` / `&[data-hovered=true]` / `&:active` 背景与 `transform` 规则同样在 `components` 层，会被**无条件**工具类（如 `bg-surface`）一并顶掉 → 悬停不再有背景变化、`scale(0.97)` 按压反馈也可能被 `hover:scale-*` 顶掉。需要交互反馈时应换用不冲突的属性（本项目改用 `shadow-sm hover:shadow-md`）或显式补 `hover:` / `active:` 变体。

**尺寸事实（读自 `components/button.css`）**：`.button--icon-only.button--sm` = `w-9 h-9`（`md:` 断点 `w-8 h-8`）；默认尺寸（md）= `w-10 h-10`（`md:` `w-9 h-9`）。同一断点下宽高相同，**icon-only 按钮本身就是正方形**，配 `rounded-full` 即正圆，**不需要**强设 `size-*` 或内联 `borderRadius`。

**规则沉淀**：React / Next 端要改 HeroUI 组件外观（背景、圆角、尺寸、图标大小）时，**直接用 Tailwind 工具类**，按需叠加层序保证；不要在组件上写 `!important` 或内联样式兜底。但改动前先想清楚「是否会连带顶掉状态样式」，交互反馈另找属性或显式声明状态变体。

- 依据：`apps/react/node_modules/@heroui/styles/dist/index.css`（层声明）与 `components/button.css`（变体 / 尺寸 / 状态规则）实读；本轮改动 `tsc --noEmit` / eslint / `check-locales` / vitest（8 文件 93 用例）全绿。页面对应运行时视觉（渐变环是否被正确遮出、亮暗两态观感）待用户本地目视确认。

## 30. HeroUI `Drawer.Body` 是高度受限的滚动容器：再让它兼任 flex 列容器，子项会被 flex-shrink 压缩溢出（React / Next 端，公告详情抽屉）

**现象**：公告管理「查看详情」抽屉里，「加载更多」与「一键催办」两个按钮叠在未读名单的条目上、随滚动浮动；Vue / Nuxt 端同结构的抽屉正常。用户查 DOM 定位到：名单容器 `min-h-40` 没有随内容撑开，按钮就排在 160px 之后，条目溢出画到按钮上方。

**机制**（读自 `@heroui/styles/dist/components/drawer.css`）：`.drawer__dialog` 为 `flex flex-col`，`.drawer__body` 为 `flex-1 min-h-0 overflow-y-auto`——Body 是**高度受限**（跟随抽屉高度）的滚动容器。React 端又给它加了 `className="flex flex-col gap-4"`，Body 同时成为 flex 列容器；当内容总高超过 Body 高度时，flex 布局先按 `flex-shrink` 压缩子项再谈滚动。子项默认 `min-height: auto` 本可阻止压到比内容还小，但两类子项失去这层保护：① **显式 `min-h-*`** 覆盖了 `auto`（名单容器 `min-h-40` → 被压到 160px，条目 overflow visible 溢出）；② **`overflow` 非 visible** 的子项 `min-height: auto` 按规范解析为 0（正文 `max-h-96 overflow-y-auto` → 可被压到一行）。只给名单容器加 `shrink-0` 会把全部压缩转嫁给正文（实测正文只剩一行），治标不治本。

**Vue / Nuxt 端为何正常**：`USlideover` 的 `#body` 内容是 body 滚动容器里的普通 div，高度不受限，其子项不参与收缩。

**规则沉淀**：`Drawer.Body` 内容布局用块流（`space-y-*`）或在 Body 内包一层内容 div，**不要把 Body 自身写成 `flex flex-col`**；需要固定在底部的操作（如「一键催办」）放 `Drawer.Footer`（Dialog 直接子级，位于滚动区之外，`.drawer__body + .drawer__footer` 自带 `mt-5` 间距）。已有的 `flex flex-col` Body（`post-members-drawer.tsx`）子项无显式 `min-h` / overflow 容器，受 `min-height: auto` 保护不触发，可不动，但新写抽屉一律按本条执行。

- 依据：`drawer.css` 实读 + React 端浏览器复现（修 `space-y-4` 后正文完整显示、名单不再溢出、「加载更多」在名单末尾、「一键催办」固定底部）；React / Next `tsc --noEmit` / eslint 全绿。Next 端运行时效果由用户本地验证。

---

## 31. Next 端 layout 级 `<ViewTransition>` 会把 `<main>` 内的任何一次 DOM 提交都当作「路由更新」：页内异步揭示重播整页过渡（Next 端，概览页 / 异常页，2026-09-19）

**现象**（三条，同一病根）：① 进入 Next 概览页动画播两遍——先播一次页面切换，内容出来后又播一次，「看着像刷新页面」；② 在概览页刷新必播；③ 在异常页 403 / 404 / 500 三个标签之间来回切，**偶发**（非必现）整页过渡重播。React 端同页面同操作完全正常。

**机制**：Next 的路由过渡挂在 **layout 级、跨导航持久存在**的边界上（`src/app/(authenticated)/admin-shell.tsx`）：

```tsx
<ViewTransition default="none" update={`rt rt-${routeTransition}`}>
  <main>{children}</main>
</ViewTransition>
```

`admin-shell.tsx` 原注释即写明「导航时内部 children 被替换即触发 update」——**Next 端把「页面切换」实现成了这个边界的 `update`**。而 React 对 `update` 的语义是「该边界子树内发生了任意 DOM 提交」，不区分这次提交是导航带来的、还是页内异步数据带来的。于是任何落在 `<main>` 里的第二次提交都会再播一遍整页动画。

两个具体的二次提交来源：

1. **概览页必然两段式渲染**：SSR 恒出骨架 + `enabled: mounted` 门闩，等 `/api/stats/overview` 返回才换成内容。数据到达即第二次提交 → 必播。（与移植无关，概览页一上线就有，只是被后续视觉打磨放大到显眼。）
2. **`(authenticated)/layout.tsx` 是 async RSC**，每次导航都重新 `await getSessionUser()` + `await findMenuTree(user)` 下发 `user` / `menuTree`，**对象身份每次都变** → `admin-shell.tsx` 里 `useEffect(…, [user])` / `useEffect(…, [menuTree])` 在导航提交之后再跑一轮 store 更新 → 第二次渲染。RSC 载荷到达时机是竞态的 → 表现为「偶发」。异常页组件本身是纯静态（零 state / 零 effect），所以二次提交不可能来自页面自身，只可能来自这条。

**排查中排除掉的错误修法（重要，别再走一遍）**：在页面内部套一层 `<ViewTransition update="none">` 包住骨架 / 内容 / 错误三个分支，指望「DOM 变更归属最近的 ViewTransition 祖先」。**无效**——React 会把变更向上传给所有外层边界，外层 `update="rt-*"` 照样触发。用户实测确认动画仍重播。

**规则沉淀**：路由过渡的开关必须绑定「路径刚变化」这一事实，而不是「边界内发生了提交」。落地写法（`admin-shell.tsx`）：

```tsx
const [animatedPath, setAnimatedPath] = useState(pathname);
const isFreshNavigation = animatedPath !== pathname;
useEffect(() => {
  if (isFreshNavigation) setAnimatedPath(pathname);
}, [isFreshNavigation, pathname]);

<ViewTransition default="none"
  update={!isFreshNavigation || routeTransition === "none" ? "none" : `rt rt-${routeTransition}`} />
```

导航提交时 `isFreshNavigation` 为真 → 照常播；effect 追平 `animatedPath` 后，任何非导航提交拿到的都是 `none`。中途把 `update` 从 `rt-*` 翻回 `none` 不会打断已在跑的过渡——React 是在**发起**过渡时一次性读取类的（用户实测验证）。

**自查口诀**：Next 端「某个页面动画多播一次 / 偶发重播」→ 先找该页在导航之后还有没有第二次 DOM 提交（异步取数揭示、store 同步 effect、RSC props 身份变化引发的重渲染），而不是去查动画本身。把偏好设置里的路由过渡调成「无」若重播消失，即可确认是这个边界语义，而非别的原因。

**附带结论**：`pruneTabs` / `openPath` 也在同一批导航后 effect 里，但它们改的是 TagsBar（`<main>` 之外），不会触发动画——判据是「变更是否落在 VT 边界子树内」。

- 依据：`admin-shell.tsx` / `(authenticated)/layout.tsx` 代码实读 + 用户本地浏览器实测（过渡设为「无」后重播消失 → 定位病根；改为 `isFreshNavigation` 门控后重播消失且导航动画与方向感知照常）。Next `tsc --noEmit` / eslint 0 error / `next build` 全绿。
- 关联：`docs/progress.md` 2026-09-19 条目；本条修正上一条 Next 对齐条目中「chartsReady 门闩后 VT 只播一次」的不完整结论（该门闩只合并了同一次揭示内的多次提交，管不了揭示本身相对导航是第二次提交）。

## 32. Nuxt UI v4 无内置图表组件 + 组件样式本身就是 utilities 工具类：Vue / Nuxt 端特性 CSS 不能写进 `@layer components`（Vue 端，Dashboard 概览，2026-09-19）

**结论一 · Nuxt UI v4 不再自带图表组件，图表按「非 UI 组件库」单独选型。** `@nuxt/ui@4.11.0` 的 `dist/runtime/components/` 全量列举无任何 `Chart*`，`dist/` 内也不出现 `chart.js` / `ChartArea` / `ChartDonut` 字样（v3 的图表系列已移除），**不要去 `node_modules` 里找 `UChart`**。但「Nuxt UI 没有」不等于「只能手写」：图表库不属于 `AGENTS.md` §21「UI 组件库唯一」的约束对象，走 §21 三级评审（记录理由 + 替代方案评估）后可引入第三方库。本条即该评审记录，它推翻了本条早期版本「Vue / Nuxt 端做图表只有手写内联 SVG 或新增 chart.js 两条路」的结论。

两端现状：**Nuxt 端 = nuxt-charts 3.0.0**（底层 vccs，Recharts 的 Vue 移植，与 React 基准同源）；**Vue 端 = Unovis 1.7.0**（d3 + SVG）。两端不强求同源引擎，图表只对齐功能与信息口径（同一数据 / 同一交互语义 / 同一 `--ui-*` 取色），不对齐像素级观感——这是用户明确拍板的取舍。

选型实测数据（隔离目录 `pnpm add` + 读安装包 `.d.ts` + Vite 8 构建量产物，非文档转述）：

| 候选 | Dashboard 两图 gzip | 通用 Legend | 渲染 | 安装体积 | npm 月下载 |
| --- | --- | --- | --- | --- | --- |
| Unovis 1.7.0 | 93 KB | ❌ 无（需自写列表） | SVG | 167 MB | `@unovis/vue` 60 万 |
| Chart.js 4.5.1 + vue-chartjs | 87 KB | ✅ | canvas | — | 373 万 |
| ECharts 6.1.0 + vue-echarts | 237 KB | ✅ | canvas | — | 157 万 |
| vue-chrts 2.2.3（nuxt-charts 的 Vue 姊妹包） | 不可用 | — | — | — | 8 万 |

淘汰理由：`vue-chrts` **没有 v3**（npm `latest` 停在 2.2.3，3.x 版本数 0，上游 `packages/vue` 仍带 DagreGraph / GanttChart / Maps，未迁 vccs），仍是当年被否决的 Unovis 之外另一套不同源引擎；Highcharts 商用授权；ApexCharts 官方 Vue 封装 peer 仍是 `vue ^2.5` 且许可证非标准 SPDX；直接引 vccs 要在 Vue 端重写 nuxt-charts 的 token 映射与 Legend/Tooltip 适配层，并复制 `docs/progress.md` 记过的 Vite alias 兜底成本。Chart.js 与 ECharts 之间最终选 Unovis，判据是**用户后续菜单只需要饼 / 柱 / 面积这类常规图**（Unovis 全覆盖）+ 轻量优先 + **SVG 可用纯 CSS 把 `--vis-*` 映射到 `--ui-*`**（canvas 类库必须 `getComputedStyle` 取 JS 值并随 `.dark` 重建实例）。

Unovis 已确认的代价（落地时按已知项接受，不要当成 bug 排查）：无 Radar / Funnel / Gauge / 日历热力；`VisArea` 无 gradient 属性（渐变要自写 `<linearGradient>` defs，经库的 `svgDefs` 注入）；包内无任何 `.css` 文件、样式由 `@emotion/css` 运行时注入（`import '@unovis/ts/style.css'` 实测解析失败）；地图/3D 库列为 dependencies（167MB 安装体积，但实测产物零泄漏）。图例是内置的 `VisBulletLegend`（本条早期版本曾误判为「无通用 Legend」，实际它就是官方 Donut 示例所用；其 item 只有 `name`、无 value 字段，数值需并进 name）。API 细节见 `docs/nuxt-ui-guide.md` §9。

**结论二 · 与 §29 互为镜像的层叠陷阱。** §29 说的是 HeroUI：组件样式在 `components` 层，所以 Tailwind 工具类**能**覆盖它。Nuxt UI 恰好反过来——组件的外观是由 `cn()` 把主题类（`bg-default` / `divide-default` / `rounded-lg` / `p-4 sm:p-6`）作为**普通工具类**打到元素上，位于 `utilities` 层。于是：

- 自定义规则写进 `@layer components`（`src/styles/sign-in.css` 的既有写法）**会被组件自带的工具类盖掉**——本次 `dashboard.css` 若套 layer，欢迎横幅的三层 `radial-gradient` 背景会被 `UCard` 根节点的 `bg-default` 直接吃掉，光晕整块消失，且肉眼看不出是哪条规则赢了下层。
- 判据与写法：**需要覆盖组件自带工具类的特性 CSS，一律不套 `@layer`**。CSS 层叠里「层的顺序」优先于「选择器特异性」，而**未分层规则恒高于任何一层**，因此 `.dashboard-welcome { background: ... }` 写在层外才赢；验证手段是 `getComputedStyle(el).backgroundImage` 能读到三层渐变。不需要覆盖任何东西的纯动效 / 关键帧规则，套不套 layer 皆可（本项目历史写法保留）。

**结论三 · `UCard` 卡体默认不是弹性容器。** 主题里 body 只有 `p-4 sm:p-6`，根节点也不是 flex。要做到「同排卡片等高 + 内容撑满剩余高度」（KPI 卡的底部通栏 sparkline、图表卡的面积图 / 环形图），必须同时给根 `class="flex flex-col"` 与 `:ui="{ body: 'flex min-h-0 flex-1 flex-col' }"`——只给根上的 flex 不生效，因为 body 不是 flex item 就长不满。`ui` prop 的覆盖优先级高于主题默认（skill core rule 4），是官方正道，不要用 `!important` 或 `class` 硬压。

- 依据：`apps/vue/src/styles/dashboard.css` / `features/dashboard/{KpiCard,LoginTrendChart,RoleDistributionChart,DashboardPage}.vue` 落地实测（DOM `getComputedStyle` 取证：body class 为 `p-4 sm:p-6 flex flex-1 flex-col gap-2`、grow=1、欢迎横幅三层渐变可读出）；`@nuxt/ui@4.11.0` dist 目录与 `node_modules/.nuxt-ui/ui/*.ts` 主题文件实读。
- 关联：`docs/progress.md` 2026-09-19「Vue 端 Dashboard 概览对齐 React 基准」条目；§29（HeroUI 层的镜像情形）；§15 / `docs/nuxt-ui-guide.md` §1 组件优先级。

---

## 33. HeroUI 的组件 CSS 并非全部在 `@layer components`：`drawer.css` / `pagination.css` 等是未分层规则，普通工具类压不过、须用 important 后缀（React 端，关联用户 / 在职人员抽屉分页，2026-09-21）

**现象**：`Drawer.Footer` 里放 `Pagination` 想水平居中，`className="justify-center"`（Footer 上）与 `className="justify-center"`（Pagination 上）都不生效；两处都换 Tailwind v4 important 后缀（`justify-center!` / `self-center!`）才赢。

**机制**（读自 `@heroui/styles/dist/components/{drawer,pagination}.css`）：§29 的「HeroUI 组件样式在 `components` 层、工具类无条件覆盖」**并不覆盖全部组件**——`@heroui/styles` 产物里 `button.css` 等经 `layer(components)` 引入，但 `drawer.css` / `pagination.css` 是**无 `@layer` 包裹的普通规则**（文件头无 layer 声明）。CSS 级联规则：**未分层规则恒高于任何 layer 内的规则**（层序只比较层与层之间，unlayered 永远最后且优先）。于是 `.drawer__footer { justify-end }`、`.pagination { w-full justify-between }`、`.pagination__content { self-start }` 全部赢过 utilities 层的同名属性工具类。

**叠加的两个几何事实**（居中问题容易归因错）：
1. `.pagination` 根是 `w-full`——Footer（flex 容器）上的任何 justify 对它无效，必须进 nav 内部解决；
2. `.pagination__content` 是 `self-start`，且 nav 在 `<sm` 断点是 `flex-col`（主轴垂直）——420px 抽屉命中此档，水平位置由交叉轴的 `self-*` 决定，改 nav 的主轴 justify 没用。

**正确写法**（两处 important 后缀，缺一不可）：

```tsx
<Pagination className="justify-center!">
  <Pagination.Content className="self-center!">
```

**规则沉淀**：React / Next 端覆盖 HeroUI 组件样式前，先查该组件的 CSS 文件是否在 `@layer` 内（`@heroui/styles/dist/components/<组件>.css` 头部）：在层内（button 等）→ 直接工具类（§29）；未分层（drawer / pagination 等）→ 用 Tailwind v4 important 后缀（`类!`），或组件有结构槽位 prop（如 Nuxt UI 的 `ui`）时优先走槽位。**判据先行，别按 §29 一刀切。**

- 依据：`drawer.css` L251-254（`.drawer__footer`）、`pagination.css` L6-18（`.pagination` / `.pagination__content`）实读；角色 / 岗位成员抽屉落地实测（仅 Footer 加 important 不生效，nav + content 双 important 后居中）。`tsc` / eslint / vitest（93 用例）/ build 全绿。
- 关联：§29（components 层的正例与本文的反例互为补充）；§30（Drawer.Footer 位于滚动区外的结构事实）。

## 34. 菜单路由的权限门控方向在两端相反：React 默认拒绝、Vue / Nuxt 靠显式登记表（Vue 端，演示场加载动画页，2026-09-21）

**现象**：Vue 端演示场 `theme-switch-animation` 页已录入共用菜单库、React 端也受菜单权限约束，但 Vue 侧 `MENU_REQUIRED_PATHS` 与 `ROUTE_TITLE_KEYS` 两张表都漏了它——结果是**未获该菜单授权的角色直连 URL 仍能打开页面**（React 端此时 `navigate({ to: "/403" })`），文档标题也失去兜底。

**机制**：两端门控判据的默认值相反。

- **React**（`layouts/admin-layout.tsx`）：可达集合 `allowedPaths` 由菜单树经 `collectMenuPaths` 实时派生，判定式是「**凡不在 `LOGIN_REQUIRED_PATHS` / `LOGIN_REQUIRED_PREFIXES` 白名单内的认证路由，一律要求命中菜单树本身或其父路径**」→ **默认拒绝**，新页面天然受控，白名单漏项只会「多拦」（可见、可查）。
- **Vue**（`lib/route-access.ts` + `router/guards.ts`）：`MENU_REQUIRED_PATHS` 是「需要菜单权限校验的路径」**显式枚举表**，`guards.ts` 仅在 `isMenuRequiredPath(pathname) && !isLoginRequiredPath(pathname)` 为真时才查菜单树并跳 `/403` → **默认放行（登录即可）**，新菜单页**必须登记**，漏登即越权可达。
- **Nuxt**：`MENU_REQUIRED_PATHS` / `ROUTE_TITLE_KEYS` 与 Vue 同形态，同一口径适用（2026-09-21 已补 `/playground/theme-switch-animation` 与 `/playground/loaders` 两处登记）。**不要给尚未实现的页面预登记**——登记一条不存在的路径只是噪声，页面本身仍由 catch-all 404 兜底；登记须与页面文件同批提交。
- **Next**：`lib/route-title.ts` 只是**非菜单路由**的标题兜底（菜单路由标题来自菜单树），门控在 `proxy.ts` 侧按菜单判定，漏登记不影响权限。

**规则沉淀**：在 Vue / Nuxt 端新增「菜单树里存在的页面」时，页面文件与 `route-access.ts` 两张表（`MENU_REQUIRED_PATHS` + `ROUTE_TITLE_KEYS`）**必须同批提交**。自查口诀：**React 有白名单、Vue / Nuxt 有登记表；白名单漏项 = 多拦（可见缺陷），登记表漏项 = 少拦（安全缺陷）**——评审时优先看后者。

- 依据：`apps/react/src/lib/route-access.ts`（全文件仅两张登录白名单）、`apps/react/src/layouts/admin-layout.tsx`（`allowedPaths` / `isWhitelisted` / `isAllowedByParentPath` 与无权即 `navigate("/403")` 分支）、`apps/vue/src/lib/route-access.ts` 文件头语义注释、`apps/vue/src/router/guards.ts` 第三层守卫。

---

## 35. pnpm 供应链策略 minimumReleaseAge：agent 工具链 pnpm 与用户 Volta pnpm 默认值不同，新包「本机能装、用户端被拦」（2026-09-21）

**现象**：agent 环境 `pnpm add react-okr-tree@1.13.0` 成功（输出还带「✓ Lockfile passes supply-chain policies (verified 8h ago)」），用户端 `pnpm dev` 却失败：`ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION ... within the minimumReleaseAge cutoff`——lockfile 里已有该条目，用户端全新校验不放过。

**机制**：两台 pnpm 版本不同、`minimumReleaseAge` 默认值不同——

- agent 工具链（DSH 内置）pnpm **11.8.0**：`pnpm config get minimumReleaseAge` = `0`（无年龄限制），且安装时命中的是**数小时前的缓存校验结果**（"verified 8h ago"），新发布包直接写入 lockfile；
- 用户 Volta pnpm **11.24.0**（`C:\Users\Administrator\AppData\Local\Volta\tools\image\packages\pnpm\node_modules\pnpm\bin\pnpm.cjs`）：`pnpm config list` 无 `minimumReleaseAge` 键 → 走**该版本默认 1440 分钟（24h）**，发布不足 24 小时的包在全新校验时被拒（cutoff = 校验时刻 − 24h，与报错时间戳可对账）。

**解法（仓库既有模式）**：各端 `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 白名单按 `包名@版本` 精确放行——`apps/react` 早有 `@heroui/react@3.2.5` / `@heroui/styles@3.2.5` 两条同款先例，2026-09-21 为 `react-okr-tree@1.13.0` 补第三条。注意：

- 放行条目是**精确版本**；升级到仍不足 24h 的新版本时要同步补条目；
- agent 侧验证不要只跑自己的 pnpm——用 `node <Volta pnpm.cjs> install --frozen-lockfile` 复跑用户同款校验（补白名单前失败、后「✓ Lockfile passes supply-chain policies」即算过）；
- 后续 Next / Vue / Nuxt 端对齐时装 `vue3-okr-tree@1.13.0`（同日早数分钟发布）会踩同一坑：发布 24h 内实施需在对应端 `pnpm-workspace.yaml` 同步补白名单；
- lockfile 由低版本 pnpm 写入、高版本校验可过（frozen install 通过即证格式兼容），无需强制用 11.24 重写。

- 依据：两台 pnpm 的 `--version` / `config list` 对比实跑；Volta pnpm `install --frozen-lockfile` 补白名单前后各一次（前 `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`、后 653 条目全过），随后 Volta pnpm `dev` 正常启动（Vite ready 5173）。

---

## 36. 画布组件三坑：float 塌陷高度、reset 语义是「回原点」、拦双击必须捕获阶段（四端，组织架构树页，2026-09-22）

**一、float 布局的测量塌陷**：`react-okr-tree` / `vue3-okr-tree` 纵向模式节点全是 `float: left`，`.org-chart-container` 是普通 block——浮动的**宽度**参与 `width: max-content`（水平居中一直正确），**高度**却塌陷为 0：凡「按内容 offsetHeight 计算视口偏移」的逻辑（fit / 居中适配）都会算出偏移 ≈ 视口高的一半，内容整体被压到下半部。修复用 `display: flow-root`（BFC 包住浮动、高度恢复真实），不用 clearfix 或 `overflow`（各有副作用）。推论：任何按内容尺寸定位/缩放的组件，遇上 float 布局先验证测量元素高度是否真实。

**二、包内置 reset 的语义是「回原点」不是「回初始适配」**：`scope.reset` = zoom 1 + offset (0,0)，对 canvas 视口（translate 定位）就是左上角。页面有自己的初始适配（fit 钳位 + 居中）时，工具栏 reset 必须改接页面自己的 fit；且包把**双击视口**也绑成同一 reset，视口根元素又不透传事件 props（仅 className / style），内部包装层拦不住空白区域双击——须在画布**外层容器**以捕获阶段拦截：React 用 `onDoubleClickCapture`（合成事件模拟捕获序，祖先 capture 先于后代 bubble，`stopPropagation` 阻止后续合成派发）、Vue / Nuxt 用 `@dblclick.capture`（原生捕获监听）。工具栏区域的双击要放行（`target.closest('.okr-viewport-toolbar')` 早退），避免点按钮误触发重适配。

**三、SSR：`watch(..., { immediate: true })` 在服务端 setup 期也会执行**——2026-09-21 progress 条目「SSR 期 watch 回调不执行」说法有误，特此更正（此前未炸只是因为回调体是可选链、无浏览器 API）。immediate 回调里要调浏览器 API（`requestAnimationFrame` / DOM 测量）时必须加 `import.meta.server` 守卫（如本页 `fit()`）或把初始化移到 `onMounted`。

- 依据：`react-okr-tree@1.13.0` / `vue3-okr-tree@1.13.0` 的 style.css（`.vertical .org-chart-node { float: left }`）与 es.js（`onDoubleClick: reset`、根元素仅透传 className/style）取证；React / Vue 双端用户 GUI 实测复现（纵向偏下、reset/双击跳左上角）与修复后确认。

## 37. website 去 fumadocs-ui 改自绘 beUI 风格组件层：接缝全在 `mdx-components.tsx`，组件 API 兼容则 MDX 零改动（website，2026-09-23）

fumadocs 的 MDX 内容与 UI 层并非耦合：`fumadocs-core` 只承担 MDX 编译、路由生成与搜索索引，`fumadocs-ui` 提供的排版/组件层可以整层替换。做法是在 `mdx-components.tsx` 用 `useMDXComponents` 把默认映射全部覆盖为 `components/docs/` 自绘组件（docs-shell / sidebar-nav / doc-page / code-block / search-dialog / toc 等 15 个，黑白 beUI 风格），且**保持原组件 API 兼容（Callout / Card / Tabs / Steps / Accordion / Tabs.Tab 等）**——`content/**` 手写 MDX 一个字不用改。两点约束：① 搜索走静态导出，`/api/search` 须 `force-static` + 静态 GET（构建期固化索引，浏览器本地查），RootProvider 用 `type: 'static'`；② 静态导出下所有动态路由 / og / robots / sitemap 必须显式 `export const dynamic = 'force-static'`，缺一个 build 即报「dynamic/revalidate not configured on route」。

- 依据：`apps/website/mdx-components.tsx` 头注与映射表、`components/docs/*`、`app/api/search/route.ts`；静态导出构建通过验证（2026-12-18 复跑：sitemap 15 条页面 URL + 404 页）。

> **范围修正（2026-09-23 同日）**：§37 描述的「整层替换」落地数小时后按用户拍板**收窄**——beUI 自绘仅保留在首页（landing：按钮 / 卡片 / 顶部导航 / Badge / Questions 手风琴，`components/landing/accordion.tsx` 即迁移后的自绘组件）；`/docs` 文档区**回退 fumadocs-ui**（RootProvider / 侧栏 / 搜索 / TOC / Tabs / CodeBlock），靠 globals.css 的 `--color-fd-*` 覆盖段与站点黑白 token 对齐。「UI 层可整体替换」的机制结论本身仍成立，本节作为可行性取证保留。

## 38. 本项目不经过 Supabase Data API：新建表**不需要** GRANT，勿照 Supabase 权限邮件往迁移里加 `grant to anon / authenticated`（全端，2026-09-23）

Supabase 于 2026-10-30 起停止为**既有项目** `public` schema 的新建表自动授予 Data API 访问权（新表须显式 `GRANT` 才能被 supabase-js / PostgREST / GraphQL 读到；官方邮件的示例模板是 `grant ... to anon` + `to authenticated` + `to service_role`）。**该变更对本项目零影响**，机理是本项目的数据库访问链路根本不经过 Data API 这一层：

- **读写走 TCP 直连**：Nest 用 `pg` 的 `Pool`、Next / Nuxt 用 `postgres.js`，连 Supabase pooler（5432 session / 6543 transaction），以 `postgres` 角色 + Drizzle 生成原生 SQL；SSL 在代码层配 `ssl: { rejectUnauthorized: false }`、URL 不带 `sslmode`（见 §mechanisms 相关端口说明）。
- **迁移不走 Supabase 工具链**：`apps/nest/drizzle/*.sql` 由 drizzle-kit 生成、`pnpm db:migrate` 直连执行（`apps/nest/scripts/migrate.ts`），`CREATE TABLE` 的 owner 即连接角色 `postgres` 本身，直连读写天然有权。表也不带 RLS：十个迁移里 `GRANT` / `ENABLE ROW LEVEL SECURITY` / `CREATE POLICY` **零匹配**（AGENTS §5「不使用 Supabase Auth / RLS / Edge Functions」的直接结果）。
- **`anon` / `authenticated` 两个角色在本项目连接链路中不存在**，往迁移里加它们指向的授权是无意义噪音。
- **`@supabase/supabase-js` 只承担 Storage**：头像上传 / 删除走 `.storage.from('avatars')`、bucket 初始化走 `POST /storage/v1/bucket`（`apps/nest/scripts/init-storage.ts`），公开读走 `/storage/v1/object/public/...`——全是 Storage API，不是 Data API；且 Storage 内部表位于 `storage` schema，本次变更只针对 `public`。全仓（排除 lockfile）零处 `/rest/v1` / `postgrest` / `graphql/v1` / `supabase.from()`。
- 邮件未提及但同源的**旧 service_role JWT key 年底废弃**，项目已于 v1.5.0 起改用 `sb_secret_` 前缀密钥 + `apikey` 请求头（`apps/nest/.env.example`），已提前合规。

**处置（2026-09-23 用户拍板）**：代码与数据一律不动，Dashboard 侧亦不做变更（Data API 的 `public` 暴露面维持现状，不主动关闭）；本节仅作为**防误判依据**——后续任何 Agent 读到同类 Supabase 权限公告时，先核对本节再决定是否动手，禁止「顺手合规」往迁移 SQL 添加 GRANT。若将来确实引入 Data API 访问（目前无此规划），本结论即失效、须重估。

- 依据：`apps/nest/src/db/client.ts`、`apps/next/src/db/client.ts`、`apps/nuxt/server/db/client.ts`、`apps/nest/scripts/migrate.ts`、`apps/nest/drizzle/*.sql`（GRANT/RLS 零匹配）、`apps/nest/src/account/avatar-storage.service.ts` 与 Next / Nuxt 同构文件、`apps/nest/scripts/init-storage.ts`；上述 grep 取证于 2026-09-23 实测。

## 39. 免费层保活必须用 **HTTP(S) 类型**探活：PING（ICMP）对 Render 入口永远 Down，且「监控 Up ≠ 保活生效」的三步验证口径（Nest / Render，2026-09-23）

**机理**：UptimeRobot 的 PING 类型做的是 **ICMP echo 到主机**——它不发 HTTP 请求，URL 里 `/api/health` 这段路径对它毫无意义；而 Render 自定义域入口挂在 Cloudflare for SaaS 之后，边缘**不响应 ICMP**。两条叠加 ⇒ 该监控自配置起必然持续 Down，与被监控服务的真实健康完全无关。只有 **HTTP(S)** 类型才真正 `GET` 那个 URL，也才真正产生 Render 计入活跃判定的入站请求。

**一眼识别误配（下次不必再排查 6 小时）**：① 监控名带 `PING` 前缀、副标题写「Ping monitor for …」；② 编辑页字段标签是 **「IP or host to monitor」**（HTTP(S) 类型是「URL to monitor」）——UptimeRobot **不提供修改已有监控的类型**，只能新建 + 删旧；③ 面板显示「No response time data」；④ 同时 `Current status: Down` 而本机 `curl` 同一 URL 秒回 200。

**为什么这类失败特别危险**：它只发误报、不伤服务，于是很容易被当成「监控平台抽风」长期搁置；但它承载的是**免费层常驻**这个硬前提——它静默失效，等于 Render 15 分钟休眠从未被挡住，连带 Nest 进程内 `@Cron` 日志 / refresh_token 清理（每日 03:00 / 03:30 北京时间）失去常驻前提（该依赖链见 `.github/workflows/clean-logs.yml` 头注）。**结论：保活监控的告警必须当成真故障处理，判据是自己 curl 一次源站，而不是"看着像误报"。**

**验证口径（三步，缺一不可；单次 Up 不足以证明保活生效——实例可能只是刚被真实用户流量唤醒）**：

1. 面板 `Up` **且有响应时间数据**（本次实测 276ms）⇒ 证明探测确实拿到了源站 200，而不是 ICMP 层的假信号；
2. 连续多次 `curl https://nest.baiwumm.com/api/health` 读信封里的 `uptimeSeconds`，**相邻差值与真实时间差逐秒吻合** ⇒ 证明进程零重启（该字段来自零 DB 依赖的 `HealthController`，正是为此类判定准备的低成本探针）；
3. 关键阈值：`uptimeSeconds` 必须**明显大于 900** 仍在增长，才算跨过 Render 免费层 15 分钟休眠线。

- 依据：UptimeRobot 面板与编辑页取证截图（`PING nest.baiwumm.com/api/health` / Down 6h51m / No response time data）；`curl` 实测 2026-09-23 08:22:25→08:40:02 UTC 五次采样 `uptimeSeconds` 111→147→173→475→1168（差值 36/26/302/693 与真实间隔精确一致，末次 1168 秒 = 19 分 28 秒已跨过 15 分钟休眠线 ⇒ 上述三步口径全过，HTTP 200 / 0.7–0.9s）；改判 HTTP(S) 类型后面板 `Up / 100% / 276ms`；`nest.baiwumm.com` 解析到 Cloudflare 边缘 IP `216.24.57.18`（`CF-RAY …-LAX`）；`apps/nest/src/modules/health/health.controller.ts` + `apps/nest/src/main.ts:19`（全局前缀 `api`，故健康端点是 `/api/health` 而非 `/health`，后者实测 404）。执行记录与处置见 `docs/launch-runbook.md` §1.2 步骤 4 / §1.3 保活类型修正注记与 progress.md 对应条目。

## 40. beUI registry 组件落盘口径：条目 JSON 自带 lib 依赖、**无进度条也无通用 Card**，且 `AnimatedBadge` 不能当控件（website，2026-09-23）

beUI（<https://beui.dev>）是 shadcn registry，取用的是**逐字源码**而非 npm 包，因此「装了就是上游」：

- **取用端点**：`curl https://beui.dev/r/{slug}` 返回 registry item JSON，`files[].content` 即源码，且**条目会连带给出自己的内部依赖文件**——`button-base` 一条就附带 `components/motion/button/base.tsx` + `lib/ease.ts` + `lib/hooks/use-hover-capable.ts` + `lib/utils.ts`（外加一个 preview 文件，落盘时按路径白名单剔除）。⚠️ 不要用 `/r/{slug}/raw`：那是**单文件裸源码**，多文件条目拿不到依赖清单。全量清单在 `https://beui.dev/registry.json`（124 项），**没有 `/r/index.json`**（实测 404）。
- **能力边界（按 registry.json 全量筛过 title+description）**：徽章有 `animated-badge`、按钮有 `button-base/stateful/magnetic/metallic`；但**没有通用进度条**——只有 `scroll-progress`（阅读进度）、`range-slider*` 六变体（可拖拽滑块）、`agent-progress`（活动 glyph + 计时），语义全不对；**也没有通用 Card**（只有 `tilt-card` / `card-folder` / `infinite-masonry` 等专用件）。结论：首页「功能对齐 29/29」那根进度条与卡片/面板表面**必须继续自绘**，这不是偷懒而是库确实没有（用户已就此拍板保留自绘）。
- **依赖面**：beUI 源码的 `cn` 走 `@/lib/utils` = `clsx` + `tailwind-merge`（registry 自己在 `dependencies` 里声明），website 原先两者皆无 → 落盘即需引入这两枚精确锁版小依赖（`clsx 2.1.1` / `tailwind-merge 3.6.0`，与 theme-switch-animation docs 站解析结果同版）；`motion` / `lucide-react` 站点本就有。
- **语义边界（两条硬约束）**：① `AnimatedBadge` 渲染 `motion.span`，**不可用作可点击控件**（丢点击与键盘语义），带链接的公告胶囊条仍须原生 `<a>`；② beUI `Button` / `ButtonLink` **没有 `asChild` / Slot**，内部路由链接一旦用 `ButtonLink` 就退化成整页导航（丢客户端路由与预取）——这是 copy-paste 组件的固有代价，要保留 SPA 导航只能改上游组件，属偏离上游、已按「零覆写」口径放弃。
- **token 前提**：beUI 的实色 `bg-card` 表面成立的前提是 `--card` 与 `--background` 有分离度。website 亮色档原为纯白（`oklch(1 0 0)`，零分离）→ 按既定口径**改 token 层而非逐组件覆写**：`--card: oklch(0.97 0 0)`（与 beui.dev、theme-switch-animation docs 站同值）。影响面实测：`--card` 仅被首页容器层（`card-premium` / `panel-premium` / `window-premium` / `navbar-premium` / FAQ 手风琴）与 beUI 组件消费，`/docs` 区走 `--color-fd-*` 覆盖段、不受影响。
- **顺带两条 fumadocs 结论**：① `DocsLayout` 的 `links` 支持任意 `type: 'icon'` 自定义条目（icon 型落侧栏底部操作条，与主题切换同排），且 `fumadocs-core` 的 `Link` 对匹配 `^\w+:` 的绝对 URL **自动**渲染 `<a target="_blank" rel="noreferrer noopener">`（`node_modules/fumadocs-core/dist/link.js:5-11`），不必手写 target；② lucide 的 `Github` 品牌图标已废弃，品牌图标统一走 `apps/website/components/ui/brand-icons.tsx`（Simple Icons path）。

- 依据：`apps/website/components/motion/**`（与 registry `files[].content` 逐字一致）、`apps/website/lib/{utils,ease,hooks/use-hover-capable}.ts`、`apps/website/app/globals.css` 的 `--card` 与容器层注释、`apps/website/app/docs/layout.tsx`、`apps/website/lib/site.ts` 的 `DEMOS`；registry 取证于 2026-09-23 实测（`/r/button-base`、`/r/animated-badge`、`/registry.json` 124 项筛选、`/r/progress` 与 `/r/badge` 均 404）。

## 41. README 门面徽章取证：中文标签必须 percent-encode，Nest 冷启动会让 shields 实时探测误报 offline（仓库门面，2026-09-23）

- **中文标签**：shields 静态徽章把 label/message 放在 URL 路径段里，**原始 UTF-8 会被按 Latin-1 解码成乱码**（实测 `badge/功能对齐-29%2F29-…` 直接写中文 → 返回 `<title>¹¦ÄÜ¶ÔÆë: 29/29</title>`）。必须 percent-encode（`encodeURIComponent`）后才是 `<title>功能对齐: 29/29</title>`；message 里的 `/` 要写 `%2F`、`-` 要写成 `--`（`2026--09--23` 才渲染成 `2026-09-23`）。
- **不要用 shields 的 `website` 实时徽章探六端**：实测 `https://nest.baiwumm.com/api/health` 首次请求 **18 秒**才返回 200（Render 免费层冷启动，UptimeRobot 5min 保活挡不住首次），shields 的探测超时后当场判 `offline`（实测返回 `<title>NestJS: offline</title>`），会在 README 上长期误报。其余五端 1.1–6.4 秒返回 200。→ 六端状态用**静态徽章**（它是上线记录，不是监控），监控留给 UptimeRobot。
- **图标 slug 有效性判据**：无效 slug 不报错、只是不嵌图标，可用响应体积分档识别（本机实测：无效 slug 恒为 1226 字节，有效的 `react` / `vuedotjs` / `nextdotjs` / `nuxt` / `nestjs` / `postgresql` / `drizzle` 均 1.5–9.8 KB）。Next.js 的 slug 是 `nextdotjs`（`vercel` 是另一枚）。
- **GitHub README 的 logo 明暗双档**：`assets/logo/logo.svg` 是 `currentColor` 填充，在 `<img>` 里解析为黑色、暗色档下不可读 → 门面必须用静态变体，`<picture>` + `media="(prefers-color-scheme: dark)"` 映射（亮档 `logo-dark.svg`＝黑底白块、暗档 `logo-light.svg`＝白底黑块）。⚠️ `assets/logo/` 按「图形自身外观」命名、与 `apps/*/public/` 的「按主题」命名**语义相反**（`ui-spec.md` §19.3 命名陷阱表）。
- **license 徽章的前提是真有文件**：本仓库此前**既无 `LICENSE` 也无 `license` 字段**，徽章只能随文件一起补（2026-09-23 补 MIT，版权行 `Copyright (c) 2026 baiwumm`，与姊妹仓 `vue3-okr-tree` 同文本；`react-okr-tree` 用的是真名，两仓口径本就不一致）。GitHub 首页的 license 标识由它扫根 `LICENSE` 得出，需 push 到默认分支后才显示。

## 42. Nest e2e 的共享库 schema 隔离：search_path 连接串注入 + 迁移记录表/外键限定两处 drizzle 硬编码绕法（nest，2026-09-25）

- **隔离机制**：测试连接串追加 `options=-c search_path=e2e` 启动参数，注入后**所有**连接（应用 `db/client.ts` 的 Pool、seed 子进程、DDL）无代码改动即整体落进 `e2e` schema；global-setup 一次性 DROP/CREATE schema → 直执行 `drizzle/*.sql` 建表 → `pnpm db:seed`，teardown 删 schema（`E2E_KEEP_SCHEMA=1` 保留调试）。**必须 5432 直连**：PgBouncer（6543 pooler）事务池不支持 startup parameters，search_path 会被静默丢弃。防御：建表后断言 `users` 表 `table_schema='e2e'`，不满足立即中止且不清理现场。**Supavisor session pooler（pooler host 的 5432 端口）也不能用作 CI 测试库**：其对 `options` 启动参数的支持不稳定（实测连接偶发 `ECONNRESET` / `Connection terminated unexpectedly`，search_path 时有时无）——CI 的 nest-e2e job 改起本地 TLS postgres 容器（自签证书；应用 `db/client.ts` 硬编码 `ssl: { rejectUnauthorized: false }`，容器必须带 TLS），原生支持 startup parameters；本地开发继续用 Supabase 直连串。另注意 GitHub runner 无 IPv6 出站：免费层直连域名 `db.<ref>.supabase.co` 仅解析 IPv6，CI 上必然 `ENETUNREACH`。
- **坑 1——drizzle migrator 不能用**：`migrate()` 的迁移记录表硬编码在库级 `"drizzle"."__drizzle_migrations"`（**不受 search_path 影响**）。共享 Supabase 库的该表已有生产迁移记录，e2e 跑 `pnpm db:migrate` 会因「已应用」**静默跳过全部语句**且不报错。绕法：global-setup 按文件名字典序直接执行 `drizzle/*.sql`（全新 schema 无需增量记录，产物与 migrate 一致）。
- **坑 2——迁移 SQL 的外键带 `"public".` 限定**：drizzle-kit 生成的 SQL 里 `CREATE TABLE` 无 schema 限定（随 search_path 落进 e2e），但 `FOREIGN KEY ... REFERENCES "public"."xxx"` **显式限定**——共享库下会把 e2e 的外键悄悄挂到生产表（本例 e2e.user_roles 全部引用了 public.users）。绕法：执行前 `sql.replaceAll('"public".', '"e2e".')`。
- **坑 3——`pnpm db:seed` 全新库必炸（已修）**：seed 给两个一级目录菜单（系统管理/组织中心）写 `to: ''`，而 `menus_to_unique` 部分唯一索引 `WHERE "to" IS NOT NULL` **只豁免 NULL 不豁免空串**——两个 `''` 撞唯一冲突。生产库一直没炸是因为重跑时按 i18nKey 查回跳过插入、生产行本身是 NULL（2026-09-25 查证）。修复：seed.ts 两处 `to: ''` → `to: null`（重跑幂等路径零影响，新库/演示重置的数据形态与生产对齐）。
- **坑 4——refresh token JWT 无 jti，同秒重复登录 500（✅ 2026-09-25 已根治）**：`refresh_tokens.token_hash` 全局唯一，而 refresh token 是纯 JWT（payload `{sub, username, type:'access', ver}`、**无 jti**、`iat` 秒级精度）——同一用户**同一秒内两次登录**会签发出完全相同的 JWT 字符串，第二个 token 的哈希撞唯一索引 → 500 INTERNAL_ERROR。e2e 的 demo-login 连续快速登录同一池内用户稳定复现（CI 容器机器快，auth spec 也稳定命中）。**根治（用户拍板 jti 方案）**：两处签发点（`signTokens` 与 `refresh()` 轮换）的 refresh payload 加 `jti: nanoid()`——服务端不消费该值，仅保证每次签发的令牌串必然不同；存量无 jti 的令牌到过期自然淘汰，access token 不入库不受影响、不加。测试侧原有的轮间 sleep / login 节流规避已随之移除，demo spec 的无间隔连续登录保留为回归哨兵。
- **测试进程与业务解耦的手段**：`import 'express'` 在 pnpm 严格布局下解析不到（`@nestjs/platform-express` 的私有传递依赖，esbuild 也不擦除类型 import）——以 devDependency 补 `express@^5` 解决，不改业务源码。

## 43. Render 反代是 **3 跳**（CF for SaaS 边缘 + 私网代理）：`trust proxy` 按「猜的跳数」配置必然失准，限流 key 必须走 trust 语义、绝不能取 XFF[0]（nest / Render，2026-10-14）

- **实测链路（error 日志 `detail.xff` 取证，`trust proxy 3` 定值依据）**：`113.80.30.201(client), 104.22.66.147(CF for SaaS 边缘，104.16.0.0/13 anycast 大池), 10.24.6.4(Render 内部代理私网)` + socket 对端（最内层，不在 XFF）——共 **3 跳**。链路全貌：client → Cloudflare for SaaS（Render 平台自带边缘，与用户自管 CF zone 的灰云/橙云无关，见 §39 的 `server: cloudflare` 头事实）→ Render 内部代理 → 应用。`main.ts` `app.set('trust proxy', 3)` 后 `req.ip` 才落到真实 client；设 1 / 2 时落在 CF 边缘池**逐请求抖动**——auth 限流（`AuthThrottlerGuard` 按 `req.ip` 分桶）的桶被抖散，25 连发全 401 永远凑不满阈值，且服务本身毫无异常表现（401 正常返回），不主动压测发现不了。
- **XFF[0] 是伪造可控位，禁止当限流 / 封禁 key**：实测带 `X-Forwarded-For: 203.0.113.99` 的请求，上游把伪造值**保留在最左**、真实 client 被 append 在其后（xff 原串 `203.0.113.99,113.80.30.201,…`）。若按 XFF[0] 计数，攻击者每请求换一个伪造值即可完全绕过按 IP 限流。正确做法只有 Express `trust proxy` 跳数语义（`req.ip` / `req.ips`），配置依据是实测 XFF 段数而非文档或猜测——**本次 1 → 2 → 3 三次部署才定准，教训：换部署平台 / 代理架构变化时，先用一条 401 日志的 `detail.xff` 核实链路再定值**。
- **取证位（保留在代码里，勿删）**：error 日志 `detail.clientIp`（trust 解析后的 `req.ip` 本体）、`detail.xff`（原串）、`detail.reqIps`（trust 中间值）——行级 `ip` 字段取 `XFF[0]`（auth 日志既有行为，仅供展示参考），排查限流分桶必须看 `detail.clientIp`。验证限流是否真生效的口径：同 IP 25 连发应出现 429；全 401 且 `detail.clientIp` 逐请求变化 ⇒ trust 跳数配错。
- **对照面**：Next / Nuxt 在 Vercel，平台层 WAF 限流按 Vercel 自己识别的 client IP 计数，不经过应用层 trust proxy——同类坑只存在于 Render 侧自建限流（本条）与任何自反代场景（如将来前置 Nginx / CF 橙云，跳数需同步 +1）。依据：`apps/nest/src/main.ts`（trust proxy 3 注释含取证样本）、`apps/nest/src/common/guards/auth-throttler.guard.ts`、`apps/nest/src/common/filters/http-exception.filter.ts`（取证字段）；过程记录 `docs/progress.md` 2026-10-14 条目、`docs/launch-runbook.md` §1.3。

## 44. 独立回填查询用 `Promise.all` 并发后，必须按输入索引合并才能保持行序与 JSON 字段序（Next / Nuxt 用户列表，2026-12-04）

- **结论**：`attachDeptNames` / `attachPosts` / `attachRoles` 互不依赖，可并发发起；但 `Promise.all` 只保证结果数组与输入 promises **同序**，不保证查询完成顺序。合并时仍应以原始 `base` 行索引为准，不能按某个回填结果的遍历顺序重排。
- **字段序也是响应契约的一部分**：原串行实现依次得到 `base + deptName → posts → roles`，对象字段插入顺序固定。并行实现先展开 `withDept` 行，再显式补 `posts`、`roles`，保持 JSON 序列化顺序不变；回归测试用延迟查询验证三组查询全部启动后才允许任一完成，并断言最终字段顺序与回填值。
- **类型边界**：并行阶段的 `base` 尚无 `posts`，`attachRoles` 若继续要求 `Omit<User, "roles">` 会错误地要求 `posts` 已存在。将输入泛型收窄为 `T extends Omit<User, "roles" | "posts">`，返回 `T & { roles }`，既保留已有字段，也避免不安全 cast。
- **依据**：`apps/next/src/lib/server/users-service.ts`、`apps/nuxt/server/lib/users-service.ts` 及两端 `users-service-projection.test.ts`；审计条目 I-4。

## 45. DOMPurify 的真实行为测试需要 DOM 环境；Vitest 可按文件声明 `jsdom`，无需切换全仓测试环境（四端公告消毒，2026-12-04）

- **结论**：在 Node 环境直接 `import DOMPurify from "dompurify"` 得到的是未绑定 window 的工厂函数，`DOMPurify.sanitize` 为 `undefined`；只 mock 配置只能验证参数，无法证明 script / 事件属性 / 禁用标签确实被剥离。
- **做法**：React / Next 的消毒测试文件首行加 `// @vitest-environment jsdom`，该文件独立创建 DOM 环境，其余纯逻辑测试仍保持 Node；Vue / Nuxt 的 Vitest 本就全局使用 jsdom，无需文件头。React / Next 因此新增与 Vue / Nuxt 同版本的 `jsdom` 开发依赖，生产 bundle 不受影响。
- **验证口径**：断言消毒结果中不存在 `script`、`[onerror]`、`[onclick]`、`[style]`、`form`、`input`、`iframe`，`javascript:` href 被移除，同时常规 `p/strong/em/ul/a` 与安全属性保留。四端各 4 条回归用例，DOMPurify 升级后会在 CI 直接暴露行为漂移。
- **依据**：四端 `features/notice/sanitize.ts` 与 `features/notice/__tests__/sanitize.test.ts`；审计条目 I-5。

## 46. refresh 轮换必须用条件删除的受影响行数作为并发闸门（Nest / Next / Nuxt，2026-12-04）

- **结论**：「先查旧令牌 → 删旧行 → 插新行」即使包在事务里，也不能阻止两个并发请求都通过前置查询。只有 `DELETE … WHERE token_hash = $1 RETURNING` 的受影响行数才能说明哪个请求真正拿到轮换权；删除 0 行必须抛 401，不能继续插入新会话。
- **边界**：前置验签、过期与 `tokenVersion` 校验仍保留，用于快速拒绝无效令牌；条件删除是最后一道并发闸门。家族撤销 / 重放检测需要额外状态列，本轮未做。
- **依据**：三端 `auth.service.ts` / `auth/session.ts`；Nest 10 路并发 e2e 与 Next / Nuxt 探针均验证仅 1 路 200、其余 9 路 `REFRESH_TOKEN_INVALID`。审计条目 L-4。

## 47. 请求超时与调用方取消要用 `AbortSignal.any` 合并，不能互相覆盖（四端 api-client，2026-12-04）

- **结论**：`fetch` 只接受一个 `signal`。若直接传调用方 signal，会丢业务超时；若直接传 `AbortSignal.timeout(30_000)`，会丢组件卸载 / 快速翻页的取消能力。`AbortSignal.any([callerSignal, timeoutSignal])` 才能让任一来源中止同一请求。
- **查询层配合**：React / Vue 列表 hook 必须把 TanStack Query 提供的 `query.signal` 透传给 `fetchApiList`，否则 queryFn 仍不知道观察者已取消。
- **测试环境**：Nuxt 全局 jsdom 与 jose 的 `Uint8Array` 跨 realm 会导致验签误报，纯 Node 服务测试可用文件头 `// @vitest-environment node` 单独覆盖。
- **依据**：四端 `request-signal.ts` / `api-client.ts / use-list-query.ts`。审计条目 L-22。

## 48. 概览统计合并聚合时，昨日计数必须服从 UTC+8 半开日界（Nest / Next / Nuxt，2026-12-04）

- **结论**：一次 30 日 `type + date` 分组可同时派生今日、昨日、7 日 KPI 与 30 日趋势，但昨日必须取日期 Map 的 `yesterday`，不能再用 `>= yesterdayStart AND <= todayStart`——旧实现会把恰在 UTC+8 零点的记录同时计入今天和昨天。
- **等价性口径**：普通时间戳下 before/after JSON 完全一致；精确午夜边界是旧实现缺陷，单独用 e2e 守卫「零点只计今天」。查询次数从 15 降到 10。
- **依据**：三端 `stats-service.ts` 与 Nest `stats-overview.e2e-spec.ts`。审计条目 I-3。

## 49. Canvas 静止态降帧应跳过重绘而非停掉状态推进（四端 grid-reveal，2026-12-04）

- **结论**：无图且 `target/eased`、`wanted/split` 均收敛后，Canvas 重绘可降到 12fps；但 `elapsed`、`split` 等轻量状态仍逐帧更新，图片到达时才能立即恢复 60fps，不产生等待图期间的节奏断点。
- **实现**：`shouldRenderGridFrame` 只在「有图、首帧、未稳态、到达节流间隔」之一返回 true；`scene.split` 仍每帧更新，避免图片加载回调读到旧进度。
- **依据**：四端 `grid-reveal-frame.ts` 与组件循环。审计条目 M-25。

## 50. 同构漂移检测应比较 AST 打印结果，而不是原始文本（React ↔ Next，2026-12-04）

- **结论**：同构文件常因注释、Prettier 换行和 Next 的 `"use client"` 指令产生原始文本差异，直接 diff 会噪音淹没真实语义漂移。用 TypeScript `createSourceFile + Printer({ removeComments: true })` 归一化后比较，可忽略格式但保留标识符、字面量、调用与控制流差异。
- **白名单驱动**：只检查明确登记的配对文件（当前 10 组），避免把平台差异误报为缺陷；新增配对须评审。脚本挂在 CI `isomorphic-drift` job 并纳入 `gate`。
- **依据**：`scripts/check-isomorphic-drift.mjs`、`scripts/isomorphic-drift.json`。审计条目 I-6 第一阶段。

## 51. 数据库 TLS 加固必须“默认兼容、显式校验、CA 强制校验”（Nest / Next / Nuxt，2026-12-04）

- **结论**：直接把 `rejectUnauthorized` 改为 `true` 会打断本地无 TLS / 自签证书环境；保留固定 `false` 又无法获得服务端身份认证。可采取三态配置：未配置时维持兼容，`DATABASE_SSL_REJECT_UNAUTHORIZED=true` 使用系统信任链，`DATABASE_SSL_CA_CERT` 指定 PEM CA 后强制开启校验。
- **fail-fast**：布尔值只接受 `true/false`；CA 必须是 PEM；CA 与显式 `false` 同时出现直接抛错，避免“传了 CA 却仍未验证”的假加固。运行时、迁移和日志清理脚本必须共用同一解析口径。
- **依据**：三端 `db/ssl.ts`、Nest `scripts/migrate.ts`、Next / Nuxt `scripts/database-ssl.mjs` 与 `clean-logs.mjs`。审计条目 I-9。

## 52. 跨端入参校验应以契约为准，不能把某一端的 500 当基准（Nest / Next / Nuxt，2026-12-04）

- **结论**：M-1 中组织 `parentId: ""` 的 Nest 旧实现会绕过 DTO 后触发 FK 500，而 Next / Nuxt 归一为 null。对齐目标应是契约的非法输入 400，而不是复制某一端的错误状态码。
- **实现**：路由层复用枚举、非负整数、字符串长度、非空字符串 helper；`null` 保留合法清空语义，显式空串拒绝；列表 `keyword/search` 三端统一 trim 后再匹配。Nest DTO 同步补 `MinLength(1)`，OpenAPI 补 `minLength` 与版本注记。
- **依据**：三端用户 / 角色 / 菜单 / 组织 / 字典 / 查询路由，Nest `m1-validation.e2e-spec.ts`，Next / Nuxt M-1 路由探针。审计条目 M-1。

## 53. EdgeOne Makers 托管的构建与部署行为（静态站，2026-12-13）

- **`edgeone.json` 从控制台设置的「根目录」读取**：monorepo 子目录项目（根目录 `apps/<端>`）下放 `edgeone.json` 生效——构建日志出现 `Start validating the configuration file` 且 `BuildScript` 为文件里写的命令即证据。官方文档只写「在项目根目录中创建」，未区分仓库根与控制台根目录，以实测为准。
- **生产环境的关联分支可以修改**：官方构建指南写「生产、预览为系统环境，名称与关联分支固定，不支持修改」，实测 website 项目已由 `main` 改为 `website-release`——文档与实际不符。
- **生产环境自动部署关不掉**：解法是让生产环境只跟随专用 release 分支（`<端>-release`），分支由 GitHub Actions 按 `paths` 过滤后 force-push 维护；预览环境关联「所有未分配分支」，其自动部署必须手动保持关闭，否则无关推送触发另两个项目构建。
- **`installCommand` 必须固定 pnpm 版本**：裸 `pnpm` 走平台预装，平台升级预装版本后构建突然失败。pnpm 11.24.0 的 engines 要求 Node ≥ 22.13，Node 22.11.0 装不上——`nodeVersion` 与 pnpm 版本必须成对校验（`npx --yes pnpm@11.24.0` + Node 22.21.1）。
- **`nodeVersion` 还必须满足全部依赖（含 devDependencies）的 engines**：预装列表（2026-12-18 文档）为 `14.21.3 / 16.20.2 / 18.20.4 / 20.18.0 / 22.11.0 / 22.17.1 / 22.21.1 / 24.5.0 / 24.11.0 / 24.18.0`；Svelte 端 `pnpm-workspace.yaml` 开了 `engineStrict: true`，`jsdom@30.0.1` 的 engines 为 `^22.22.2 || ^24.15.0 || >=26.0.0`，预装 22 线最高只有 `22.21.1`，首次构建在 `pnpm install` 阶段即 `ERR_PNPM_UNSUPPORTED_ENGINE`（连本地构建都还没开始，CI Node 22 是最新 22.x 因而一路绿）。预装版本中只有 `24.18.0` 满足，故 Svelte 端 `edgeone.json` 取 `24.18.0`；React / Vue / website 无该依赖仍用 `22.21.1`。升级依赖或新增 devDependency 后要按 engines 复核本端 `nodeVersion`。
- **`redirects` 支持 `$host` / `$wwwhost` 变量**（仅自定义域名），可实现裸域 → www 的 301，路径与查询串保留；`rewrites` 只支持站内路径，静态资源优先匹配、未命中才回退（SPA 回退与 website 的 404 页由此区分）。
- **`*.edgeone.run` 平台域名有访问保护**：必须用控制台「预览」链接（`eo_time` + 签名 token，3 小时有效）访问，直连 401；绑定自定义域名后无此限制——自动化验证一律走自定义域名。
- **workflow 绿勾 ≠ 平台构建成功**：镜像 workflow 不校验 EdgeOne 构建结果；token-usage 曾因 `nodeVersion` 不在预装列表线上静默冻结两天而 CI 全绿。改配置后必须看控制台部署记录。
- **`/* → /index.html` 是平台唯一识别的 SPA fallback 固定配置**（2026-12-18 Svelte 首次上线实测）：`rewrites` 的 destination 不是 `/index.html` 时（如 Svelte 原来写 `/* → /200.html`），EdgeOne 把它当**普通重写**在静态资源匹配之前拦截全量请求——首页 200 返回 `200.html`，但 `/_app/...js`、`/favicon.svg`、`/site.webmanifest` 全部返回同一份 `text/html`（浏览器报 module script MIME 错 + manifest 语法错，页面白屏）；构建本身成功、产物文件齐全、`deploy-svelte.yml` 绿，只有外部请求才暴露。destination 为 `/index.html` 时平台走 SPA fallback 固定分支：静态资源与函数接口优先匹配，仅在未命中任何路由时回落 HTML（React / Vue 同配置一直正常）。故 Svelte 端 `adapter-static` 的 `fallback` 与 `edgeone.json` 的 rewrite destination 统一改为 `index.html`（本端无预渲染页，不存在与预渲染冲突）。

## 54. openapi-typescript 7 的 default→required 惯例与别名层的嵌套收窄（契约基建 A1，2026-12-13）

- **带 `default` 的属性在生成类型里是必填**，与契约 YAML 的 `required` 语义不符（OpenAPI 中 default 只表示服务端缺省值、客户端可省略）。解法是生成命令加 `--default-non-nullable false`，使生成物回到「以 YAML required 为准」。实例：`RoleCreateRequest.sort`（default 0）不加工具时生成 `sort: number`，导致 `Omit<SaveRoleInput, "code">` 派生的更新类型在「只传 name/enabled」的调用点报错；加开关后归位。
- **别名层收窄只作用于顶层属性，schema 内部 `$ref` 不传播**：`components["schemas"]["User"]` 收窄后，其 `roles` 的元素仍是生成物里的未收窄形态（契约实体缺 required 期间全字段可选）。整棵类型树口径一致需要把涉及实体的嵌套引用重新指向别名（`interface extends Omit<X, "roles"> { roles: UserRoleSummary[] }`，递归结构如 `MenuNode.children` 同法）。A2 契约补上 required 后这些收窄整体简化为直接别名。
- **`-?` 映射修饰只去 undefined、保留 nullable**：`{ [P in K]-?: T[P] }` 把 `tags?: string[] | null` 收窄为 `tags: string[] | null`（不引入 NonNullable，nullable 语义不丢）。
- **生成物 + Prettier 的漂移检查必须把格式化并进生成管线**：`check:api-types` = 重新生成（含 `prettier --write`）后 `git diff --exit-code`；只跑 openapi-typescript 的 `--check` 会因生成物已按各端 Prettier 风格格式化而误报差异。
- **契约为 3.0.3 时 Schema 校验库的坑**：`nullable: true` 不是标准 JSON Schema 关键字（132 处），ajv 等校验器需要 3.0→JSON Schema 转换层把它展开为 `type: [T, "null"]`；`MenuNode.children` 等循环 `$ref` 要求校验器支持递归注册。

## 55. 契约测试套件在 CI 的三处磨合（2026-12-13）

- **vitest 文件间模块图隔离**：每个 spec 文件是独立模块实例，模块级缓存（夹具按目标缓存 Map）跨文件不生效——依赖「同目标只建一次」的夹具逻辑在文件边界会重复执行。套件内一切落库资源的名字必须文件内自唯一（时间戳 + 序号后缀），不能依赖跨文件缓存。
- **实现的保护检查有顺序**：users 模块 SELF 检查（400 SELF_OPERATION_FORBIDDEN）先于 ADMIN / SUPER_ADMIN 保护（403）。套件操作者恒为 admin 本人时，对 admin id 的操作断言 400 而非 403——403 形态需要第二个管理员账号，属白盒范畴留在 nest e2e。
- **CI bash 默认 `-e`**：就绪探测循环里的 curl 连接拒绝（exit 7）会直接中止步骤，探测必须加 `|| true`；同理后台服务用 `( ... &)` 子 shell 包裹避免信号传导。
- **GitHub Actions 就绪探测**：Nest 有 `/health` 可 200 探测；Next / Nuxt 没有——用无效请求体的 `/auth/login` 探测（预期 400 JSON，服务可达即固定回 400），000 = 未就绪。

## 56. 跨端 GUI 冒烟的四条取证结论（阶段一验收补强，2026-12-13）

- **命令面板是四端唯一一致的「主题切换入口」，快捷键是 Ctrl/⌘+K**：React / Next 在页头 `keydown` 监听（`app-header.tsx`），Vue / Nuxt 由 Nuxt UI 的 `UDashboardSearch` 内置 `defineShortcuts`。**入口按钮的可访问名称并不统一**：React / Next 用应用文案 `layout.search.label`（中文「搜索」），Vue / Nuxt 用 `UDashboardSearchButton` 的内置文案（中文「搜索…」）。因此跨端冒烟不能点按钮，只能发快捷键；主题项在两端都是 `role=option`（HeroUI `ListBox` 与 reka-ui `ListboxItem` 一致），文案取 `layout.prefs.themeMode.dark`（「深色」）。选中后面板自行关闭，`dark` 类由主题 store 在 View Transition 回调里异步写入 `<html>`，断言必须轮询。
- **快捷登录的 admin 池是「随机一人」**：`/auth/demo-login kind=admin` 从 `sys_admin` 演示角色下随机取一个 active 用户（`auth.service.pickDemoUser`），显示名不固定。任何「按显示名定位用户菜单」的冒烟都不能写死名字——用例在点击「管理员」时截获该请求的响应、取 `data.user.displayName`，这是 CI 本地全栈与线上演示站能共用同一份用例的前提（线上没有 CI 专用账号 `契约演示管理员`）。
- **「排序参数真的生效」要用「逆序判据」，不要用 JS 的 `sort()` 直接比对**：PostgreSQL 的排序走数据库 collation，JS 的 `Array#sort` 按 UTF-16 code unit，含标点（`_`）或非 ASCII 字符串时两者可能不一致。唯一列下 `order=asc` 结果取逆序应恰等于 `order=desc`——这个判据与 collation 无关，也不依赖具体值序；断言前要求 `pagination.total <= pageSize`，否则分页会破坏逆序关系。
- **未实现路径的平台响应形态不同（X4 的判据依据）**：Next 对未知 `/api/health` 返回 404 HTML；**Nuxt 的 SPA 兜底返回 200 + 应用外壳 HTML**（不是 404）。因此「两端没有实现 /health」的判据不能写状态码 404，只能写「响应不是 JSON」（实现了必返回 `application/json` + `{ data }`），状态码接受 200 / 404 两种实测形态。2026-12-13 由契约套件实测确认。
- **`openapi-typescript` 7 会为 query 参数生成 JSDoc**：契约里给参数补 `description` 会改变四端 `api-types.generated.ts`（纯注释，类型不变），必须重跑 `gen:api-types` 并提交，否则 CI 的 `check:api-types` 必红；另外 OpenAPI 3.0 的 `example` 与 `examples` 互斥——把单值 `example` 改成命名 `examples` 后，生成物里原有的 `@example` JSDoc 会消失（换来的是多个错误码可被机器读取）。

## 57. jOOQ DDLDatabase 解析 Drizzle 迁移的坑与转译方案（Java 端 B0，2026-12-14）

- **jOOQ 3.21.9 的 DDLDatabase 没有 `translation` 属性**：部分文档 / 博客提到的「解析前替换」属性在该版本不存在（反编译属性清单只有 scripts / sql / encoding / sort / defaultNameCase / parseIgnoreComments / parseIgnoreCommentStart / Stop / logExecutedQueries / logExecutionResults）。转译必须自己做——`apps/java` 用 maven-antrun-plugin 把 `apps/nest/drizzle/*.sql` 拷贝到 `target/ddl-input/` 做正则替换，jOOQ 指向转译产物；不要直接引 Nest 目录（要保留迁移真源单向引用的同时避免写出无法插值的路径）。
- **H2 的 `text` 即 CLOB，主键无法建索引**：本项目 17 张表主键全是 `text`（nanoid 21 位），DDLDatabase 直接解析必炸 `Feature not supported: Index on column "id" CHARACTER LARGE OBJECT`。转译 `text → varchar`（其中 `text[] → varchar array` 必须先替换）后 17 表全绿；`jsonb → varchar`（H2 无 jsonb），生成类里列类型为 `String`，JSONB 的对象序列化在 B1 的 Java 层用 jackson 处理。
- **H2 默认 schema 是大写 `PUBLIC`**：迁移里写死的 `"public".` 限定（带引号、小写）匹配不上，报 `Table "menus" not found`；转译剥掉 `"public".` 即可——表本来都在 public schema，语义不变，jOOQ 生成类的 schema 引用仍正确。
- **jooq-codegen-maven 的嵌套 `<property><value>` 不做 Maven `${}` 插值**（第三方 JAXB 配置树）：`${project.basedir}` 字面量传进去导致文件匹配 0 命中且**无任何报错**（只显示 Tables fetched: 0）。`scripts` 用相对路径 `target/ddl-input/*.sql` 可用（Maven 进程 cwd = 模块目录，CI 与本机一致）；`sort=semanticVersioning` 本就是默认值（字节码 `getProperty("sort", "semantic")`），drizzle 的 `0000_xxx.sql` 数字前缀可正确排序；`--> statement-breakpoint` 是行注释、按 `;` 分语句不受影响；部分唯一索引（`WHERE … IS NULL`）与 `USING btree` H2 2.4.240 都能解析。
- **@nestjs/jwt 的 `JwtService` 可脱离 Nest DI 使用**：`new JwtService({ secret })` 即可 sign / verify（默认 HS256），跨栈互认脚本无需起 Nest 应用。注意 `jsonwebtoken` 不是 apps/nest 的直接依赖（pnpm 严格 node_modules），跨包脚本要用 `@nestjs/jwt` 入口或 `createRequire` 指到 `.pnpm` 内部路径。
- **jjwt 0.13.0 的 HMAC 弱密钥检查**：签名密钥 < 32 字节抛 `WeakKeyException`（jsonwebtoken 无此检查）——互认测试用的 secret 必须 ≥ 32 字节。互认结论：HS256 载荷（`sub` / `username` / `ver` / `type`，refresh 多 `jti`）与 bcrypt(cost 10) 双向互认全绿，方向 1 固化为 `apps/java` 的 `TokenInteropTest`（夹具由 Nest 真实 `JwtService` + bcrypt 生成、入库），方向 2 当次实测通过（2026-12-14）。


## 58. Java 端与 Nest 行为对齐的框架侧实测结论（Java 端 B1–B5，2026-12-15）

- **jjwt 0.13 的 HS256 弱密钥校验在 `compact()` 时触发，绕不过**：即使 `new SecretKeySpec(bytes, "HmacSHA256")` 直建密钥，`signWith` + `compact()` 仍按 RFC 7518 抛 `SignatureException: The signing key's size is 168 bits which is not secure enough for the HS256 algorithm`。Nest 的 jsonwebtoken 对密钥长度无下限，契约测试环境 `JWT_SECRET=contract-suite-secret`（21 字节 = 168 位）会让 Java 所有签发令牌的接口 500。解法：`JwtService` 用 JDK `Mac(HmacSHA256)` + Jackson 手写 HS256（短密钥按 RFC 2104 零填充，与 Node crypto 一致），jjwt 仅保留在 `TokenInteropTest` 校验 B0 夹具。
- **Spring MVC 会继承契约生成接口上的参数注解**：控制器实现 `*Api` 接口时，即使实现方法不写 `@Valid`，接口参数上的 `@Valid` 仍生效（`@RequestPart` 等绑定同理）。叠加 openapi-generator 默认把可选容器字段初始化为空数组（`tags = new ArrayList<>()`），`PUT /notices/{id}` 只传 `{isTop: true}` 时 `NoticeUpdateRequest.scopeTargets` 空数组触发契约 `@Size(min=1)` → 400。解法：pom 打开 `<containerDefaultToNull>true</containerDefaultToNull>`（可选容器缺省为 null，空值约束对 null 放行），响应列表字段由服务显式赋值。
- **生成模型无法表达 absent 与显式 null 的差异**：`PUT /account/profile`、`PUT /notices/{id}`、`PUT /users/{id}`、`PUT /roles/{id}`、`PUT /menus/{id}`、`PUT /dict/types/{code}`、`PUT /dict/items/{id}`、`PUT /org/depts/{id}` 与 `POST /users`、`POST /notices` 需要 presence / 原值校验。`JsonBodyCaptureFilter` 包 `ContentCachingRequestWrapper(request, 100*1024)`（Spring 7 必须传缓存上限，单参构造已移除），Jackson 读完后从缓存字节重读原始键集合（`RequestBodies.currentJson()` / `has()`），服务层按 `present ? dto值 : existing值` 赋有效值；可空枚举 `fromValue` 对未知值返回 null 与缺省不可区分，按原始 JSON 校验（`validateNullableEnumField`）。`AccountProfilePrefixAdvice`（`RequestBodyAdvice`）在 Bean Validation 之前剥离 website/githubUsername/xUsername 的 URL 前缀，否则生成模型的 `@Size` 会先误杀带前缀输入（服务层再剥一次幂等）。
- **jOOQ plain SQL 的 `OffsetDateTime` 绑定会被当 varchar 发送**：`dsl.resultQuery("... created_at >= ?", OffsetDateTime)` 在 PostgreSQL 报 `operator does not exist: timestamp with time zone >= character varying`；涉及 `timestamptz` 条件的查询改用类型化 DSL（`COL.ge(offsetDateTime)`）。
- **契约 `Notice.content` 可选但不可空，而 Nest 列表用 `undefined` 省略键**：Java 默认序列化 null 字段会多出 `"content":null` 被契约 schema（`additionalProperties:false` + 非 nullable）拒绝。用 Jackson Mixin 只对该字段 `@JsonInclude(NON_NULL)`（`NoticeJsonConfig`），不影响同模型其他 nullable 必返键。
- **Spring `ThreadPoolTaskScheduler` 的周期任务会拖住测试 JVM 退出**：默认非守护线程且 `ScheduledThreadPoolExecutor` 的 `shutdown()` 仍继续执行周期任务，`@SpringBootTest` 缓存上下文不主动关闭时 Surefire 要等 30s 强杀。配置 `setDaemon(true)` + `setRemoveOnCancelPolicy(true)` + `setContinueExistingPeriodicTasksAfterShutdownPolicy(false)` + `setExecuteExistingDelayedTasksAfterShutdownPolicy(false)` 后退出恢复即时；生产侧优雅停机由 `server.shutdown=graceful` 承担。
- **Vitest 默认 sequencer 按历史结果排序**：某文件上次失败则下次优先跑（同缓存目录复跑时 `zz-coverage.spec.ts` 会跑到最前而误报覆盖缺口）；CI 全新检出按文件体积降序（最大先跑、`zz-` 最小最后），首次运行口径正常，本机复跑前清理 `node_modules/.vite` 等缓存即可。

**阶段二验收修复补充（2026-12-15）**：

- **Spring 侧复刻 Express/Nest 横切行为的四处反直觉点**：① Spring 默认 `DefaultCorsProcessor` 对拒绝来源与预检会 403、允许预检默认 200，须在安全链之前用自定义 servlet 过滤器处理 CORS（拒绝来源预检 204 无 Allow-Origin、拒绝来源普通请求继续 200）；② 路由大小写不敏感要同时处理 MVC `PathPatternParser#setCaseSensitive(false)` 与 Security `permitAll` 匹配（自定义 `RequestMatcher`），尾斜杠要在 `HIGHEST_PRECEDENCE` servlet 过滤器重写 `getRequestURI`，`HttpRequestMethodNotSupportedException` 默认会被 `Exception.class` 兜底成 500 需显式映射 404；③ 方法级 `@PreAuthorize` 在 `HandlerInterceptor.preHandle` 之后拒绝，且 rethrow 给 `ExceptionTranslationFilter` 时 `triggerAfterCompletion` 先于 `accessDeniedHandler` 运行——API 日志拦截器需同时检查抛出的 `AccessDeniedException` 与入口点/拒绝处理器写入的 skip 属性，安全入口点 401/403 自身要显式写 error 日志；④ Spring Security 默认 headers 会追加 `Cache-Control/Pragma/Expires` 并写 `X-Frame-Options: DENY`，需 `.headers(h -> h.cacheControl(disable).frameOptions(sameOrigin))` 才能与 Nest/helmet 一致。
- **Jackson 3 标量宽松转换收紧**：默认会把数字/布尔转成字符串、字符串转布尔、浮点截断成整数；需 `withCoercionConfig(LogicalType.Textual/Boolean, …)` + `withCoercionConfig(String.class, …)`（容器元素）+ `disable(ACCEPT_FLOAT_AS_INT)`，失败经 `HttpMessageNotReadableException` 统一 400 VALIDATION_ERROR。**不要对 Integer/Float 禁止 String/EmptyString 转换**：Nest 对象 DTO 有 `@Type(() => Number)`（roles/menus/dict items/org depts 的 sort 等），`"5"` / `""` 会被 class-transformer 转为 5 / 0 后通过校验，过度收紧会让合法请求 400；`"abc"` 与浮点截断仍应 400。
- **无令牌访问未匹配路由的 401/404 分界**：Spring Security 的 `anyRequest().authenticated()` 在 MVC 路由匹配之前执行，无令牌访问未知路径会得到 401，而 Nest 未匹配路由不经过任何守卫直接 404。需在 401 `authenticationEntryPoint` 中先用 `RequestMappingHandlerMapping#getHandler` 判断是否命中 `HandlerMethod`（路径大小写不敏感由 MVC parser、尾斜杠由前置过滤规范化）：未命中则按 404 `NOT_FOUND` 响应并写 error 日志（不写 api 日志），已知受保护路由才 401；`/Auth/Me` 等大小写变体仍视为已知路由。
- **chunked 请求体限制**：`getContentLengthLong()` 对 `Transfer-Encoding: chunked` 返回 -1，只比较 Content-Length 会绕过 100KB 上限；需按流读取最多 MAX+1 字节并用可重复读包装分发。
- **Nest 缺陷不复刻（登记不修）**：JSON >100KB Nest 返回 500 而 Java 413；Nest 对显式 null/非法输入触发的 500（`PUT /notices/{id} scopeTargets:null`、`PUT /account/profile tags:null`、用户 `entryDate:"2026-02-30"`、avatar part 名写错、`PUT /org/posts/{id} rank:null`）Java 返回 400；`PUT /org/posts/{id} deptId:null` Nest 400 / Java 保持；契约 optional 响应键与 `readRate` 数值形态、`page=3000000000` 溢出、`PUT /account/profile` 空体/无 Content-Type 等差异为已登记故意保留项（完整清单见 `docs/progress.md` 阶段二验收修复条目）。

## 59. Svelte 端 M0 工程基建的实测结论（SvelteKit 3 + shadcn-svelte，2026-12-15）

- **SvelteKit 3 的三处写法差异**（与 SvelteKit 2 语料不同，以官方文档与安装版本为准）：库别名 `#lib`（`package.json#imports`，shadcn-svelte 的 `components.json` 的 `aliases` 也要全部配成 `#lib` 才能让拷入件内部的导入正确）；环境变量改 `src/env.ts` 的 `defineEnvVars` + `$app/env/public`（`$env/*` 已废弃、SvelteKit 4 移除）；配置写在 `vite.config.ts`（不再有 `svelte.config.js`）。
- **SPA fallback 命名 `index.html`**：`@sveltejs/adapter-static` 的 `fallback` 与 `edgeone.json` 的 rewrite 目标必须一致且为 `index.html`（`/* → /index.html`）。M0 曾按「避免与预渲染冲突」选 `200.html`，2026-12-18 首次上线发现 EdgeOne 只把 `/index.html` 当 SPA fallback 固定配置，`/200.html` 被当普通重写吃掉全部静态资源（见 §53）；本端无预渲染页，改用 `index.html` 后深链与静态资源同时正常。
- **`i18next` 扁平键必须关 `keySeparator`**：菜单 i18nKey 存在 `menu.settings` 与 `menu.settings.profile` 组键/子键共存，默认嵌套下钻取不到父键，须 `keySeparator: false` + 七个命名空间合并为单一 translation。
- **i18next 的 Svelte 响应式桥**：i18next 实例本身不是 rune，`$state` 不会追踪其语言变化；在 `languageChanged` 时递增 `$state({ version: 0 })`，`t()` 读取 `version` 建立模板/派生的响应依赖，语言切换即时重渲染。
- **bits-ui `Command` 的中文评分**：默认过滤 `computeCommandScore` 对中文按字符匹配——前缀命中 0.99、「管理」这种中间子串 0.17 仍 >0 可命中；纯拼音不命中（`"yh"`=0）。`Command.Item` 的 `keywords` 会拼进评分字符串，传 `["yh","yonghu"]` 后 `"yh"`=0.891、`"yonghu"`=0.9——M3 命令面板给菜单项配拼音 keywords 表即可同时支持中文与拼音前缀。
- **页面保活（无框架原语）的可行方案**：Svelte 5 官方命令式 API `mount()` / `unmount()`（svelte/imperative-component-api）可把组件实例挂到独立容器并保留状态；M3 方案是「标签页实例池」——每标签 `mount(页面组件, { target: 独立容器 })`，切标签只切显隐、关闭才 `unmount()`，SvelteKit 仍管 URL / 守卫 / 标题。⚠️ `$app/state` 的 `page` 是全局的：保活页内读取动态路由参数需自持快照，否则后台标签会跟随当前 URL 变化。
- **`onNavigate` + View Transition 的降级**：`onNavigate` 回调返回 Promise 时 SvelteKit 等其完成（官方文档）；不支持 `document.startViewTransition` 或 `prefers-reduced-motion: reduce` 时直接返回（不阻断导航）。
- **`mode-watcher` 三态**：`userPrefersMode.current` 是偏好（system / light / dark），`setMode()` 切换并向 `<html>` 写 `.dark`、持久化；根布局挂 `<ModeWatcher />`。
- **公开环境变量无前缀**：`defineEnvVars` 的 `public: true, static: true` 决定浏览器可见与构建期内联，变量名不需要 `VITE_`（AGENTS §9 的 Svelte 例外）；`vite build` 产物 chunk 里就是字面量值。
- **`@tanstack/svelte-table` v9 与 v8 API 不同**：v9 导出 `createTable` + `tableFeatures` + `FlexRender`（动态数据经 getter 暴露给 rune），不要照搬 v8 的 `createSvelteTable` 写法；包内自带 `skills/` 目录的官方迁移与用法文档。
- **表单不引 `sveltekit-superforms`**：其校验与渐进增强以 SvelteKit 服务端（form actions / load）为承载，本端 `ssr = false` 纯 SPA 无服务端场景；定稿 Zod 4 + `Field` 的 `data-invalid` / `aria-invalid` / `Field.Error`。
- **构建与测试注意**：`svelte-check` 需先 `svelte-kit sync`（`check` 脚本已包含）；Vitest 用 `environment: 'node'`，测试里 `$app/env/public` 取默认值并打印 `[env] ... 未设置，使用默认值` 提示，属预期噪音。

## 60. Svelte 端 M1（认证 / 我的账户 / 六模块）实现结论（2026-12-15）

- **SvelteKit 3 的 `goto` 选项是 `replace`，不是 `replaceState`**：沿用 SvelteKit 1/2 语料的 `goto(url, { replaceState: true })` 在类型检查与运行时不生效（会走普通 push，登录后点后退又回到登录页）；改为 `goto(url, { replace: true })` 后登录 / 路由守卫跳转（`(app)/+layout.svelte` 的 403、`sign-in` 回跳）行为与 React 端「替换当前历史记录」语义一致。
- **头像裁剪不引依赖的可行边界**：React 端依赖 `react-easy-crop`，Svelte 侧没有对应绑定；用原生 Pointer Events 维护 `x / y / zoom / rotation`、视口与输出共用 `crop-image.ts` 同一变换公式（`coverScaleOf` + 屏幕像素偏移 / 旋转 / 缩放级别），即可做到所见即所得且零新增依赖；`canvas.toBlob('image/webp')` 不支持的浏览器会静默回退 PNG，后端两种类型都接受，不需要额外兼容分支。项目级自定义组件原因已写入文件头注释（AGENTS §22 组件优先级）。
- **`@tanstack/svelte-table` v9 的响应式列定义要用 getter**：`createTable({ features, get columns() { return columns; } })`——列数组是 `$derived` 时，直接传值会冻结首次求值（语言切换 / 权限变化后的列头不更新）；getter 让 v9 在每次读取时重新求值。表特性用 `appTableFeatures`（table-core 的 sorting / pagination / selection）集中声明，避免每页漏配。
- **Toast 与错误本地化的分层**：API 层只抛 `ApiClientError`（含契约 `code`），各模块 `get*ErrorMessage()` 负责 code → `errors.*` 翻译、页面用 `toast.error()` 呈现；不把翻译塞进 api-client（与 React / Vue 端保持同一分工），登录失败等表单内错误走 `Field.Error` 而非 toast。
- **`<Dialog>` / `<Sheet>` 等浮层的开合用 `bind:open`**：shadcn-svelte（Bits UI）根组件用 `bind:open` 受控，关闭时由子组件写回父级；`Select` / `DropdownMenu` 的选项需在 Group 内（否则上下文缺失）。这是 Svelte 端与 React `useOverlayState()` 等价的状态契约（AGENTS §7.2 的 Hero UI 规则不适用于 Svelte）。
- **验证记录（2026-12-15 自检；最终上线验收见 progress 2026-12-18 条目与 `launch-runbook.md` §8）**：`apps/svelte` 六门禁全绿（lint / check / check-locales / check:api-types / test 9 文件 48 用例 / build）；本地 Playwright `--project=svelte` 冒烟（登录 → 首屏 → 用户 / 角色 → 页头主题入口切深色 → 登出）通过；CI `app` 矩阵与 `e2e-smoke` 随后接入并通过。

## 61. Svelte 端验收修复的框架行为与对齐结论（2026-12-16）

- **`goto()` 不接受跨域 URL**：SvelteKit 3.5.2 的 `goto` 对 `https://` 外链无条件抛 `navigation_external_url`（dev / prod 均抛，未捕获会成为 unhandled rejection），菜单外链项必须 `window.open(to, '_blank', 'noopener')` 打开（React 基准同）；契约菜单 `to` 允许 `/` 与 `https://` 两种，不能只按站内路由处理。
- **Bits UI（shadcn-svelte）Dialog 默认 ESC / 点遮罩即关闭**：`Dialog.Content` 挂 `EscapeLayer` + `DismissibleLayer`，业务侧通过透传 props `onEscapeKeydown={(e) => e.preventDefault()}` 与 `onInteractOutside={(e) => e.preventDefault()}` 即可禁用两种关闭（对齐 React 表单弹窗 `isDismissable={false}` + `isKeyboardDismissDisabled`）；这两个回调在 `$props()` 里被工具类型推断为 `any`，模板中的内联箭头函数必须显式标注 `KeyboardEvent` / `PointerEvent` 才能过 `no-unsafe-*`（svelte-check 不报、ESLint 会报）。
- **任意 lucide 图标按需加载**：`@lucide/svelte` 静态导入只能覆盖白名单；用 Vite `import.meta.glob('/node_modules/@lucide/svelte/dist/icons/*.svelte')` 建立按名懒加载表（约 2184 个图标各拆一个 chunk，仅命中时加载；React 端 `lucide-react/dynamic` 构建已有 2199 个资产，Svelte 构建后 2209 个 chunk，产物形态一致）；常用图标仍走静态 `MENU_ICON_MAP`，避免首屏多一次异步闪烁；查无此名回退 `CircleAlert`。
- **Svelte 5 `$effect` 里的状态写入依赖**：`/auth/me` 快照同步去掉「同 id 跳过」守卫后每次 `data` 变化都 `setUser(data)`，与 React `useAuthSync` 对齐（权限位调整在会话内 refetch 后也能生效）；不要再用只在 id 变化时写的缓存变量。
- **侧栏折叠态与多级菜单**：Svelte 版折叠态对齐 React `CollapsedMenu`——只显示一级项，分组点击后经 Popover 浮出子菜单面板（面板内分组可递归展开）；展开态递归渲染任意层级（`MenuSubItem` + `MenuSub` 嵌套）；`defaultOpen` 仅在节点首次出现时初始化一次，用户手动折叠后不被路由副作用覆盖。`Sidebar.Inset` 自身就渲染 `<main>`，业务布局内层不能再包 `<main>`（会出现两个 main 地标）。
- **表格列宽与换行**：shadcn `Table.Cell` 默认 `whitespace-nowrap`，长日期 / 角色徽章会把 1440 宽度下的「操作」列挤出首屏；DataTable 单元格改下载 `whitespace-normal`（cn 合并覆盖），内容自然换行后各列宽度与 React 基准接近（1920 下不溢出）；剩下列宽由内容自动分配，不逐个写死。
- **进度条防闪延迟**：在状态机输出 `progressState.active` 前加 200ms `showTimer`（对齐 React `START_DELAY_MS = 200`）；延迟期内条件消失直接取消定时器，活跃期间不重复计时；停止立即清除展示。
- **`sort` 字段校验与用户列排序**：TanStack v9 的 `getCanSort = (columnDef.enableSorting ?? true) && (table.enableSorting ?? true) && !!column.accessorFn`——只写 `id` 的列恒不可排序；可排序列必须给 `accessorFn`（用户页 `username` / `status` / `createdAt`）；`sortFieldSchema`（Zod 0-999 整数）加入菜单 / 字典项表单 schema，越界报错而非静默截断。
- **独立错误页守卫**：`/403` `/404` `/500` 的 `+page.ts` 统一调 `requireAuth(url)`（未登录 `redirect(302, '/sign-in?redirect=...')`），与 React 错误页 `beforeLoad` 同语义；`[...rest]` 仍是先 307 到 `/404` 再被守卫送登录页（实测 React 未知路由未登录落到 `/sign-in?redirect=%2F404`，行为一致）。
- **表单选项数据源**：React 每次打开弹窗重挂载内层 Modal（查询随打开重新拉取）；Svelte 弹窗常驻挂载时需用 `toStore(() => ({ ..., enabled: open }))` 把 `roleQuery` / `deptTreeQuery` / `postsQuery` / 角色授权 `menusQuery` 限定在打开时启用，才具备「打开时按需拉取、失败可重试」的语义。
- **验收修复验证（2026-12-16）**：`apps/svelte` 七门禁全绿——lint 0 error、svelte-check 0 error 0 warning、check-locales 14 文件一致、check:api-types 无 diff、test 9 文件 48 用例、build 通过（约 14s，2209 个 chunk）、format:check 通过；本地 GUI 复测：外链菜单新窗口打开、用户页表头三列排序按钮出现并能切换、未登录访问 `/403` `/404` `/500` 与未知路由均跳登录页并带回跳、表单弹窗 ESC 不关闭、关闭按钮中文可访问名、嵌套 main 仅剩 1 个、写链路全部通过；**CI 实跑全绿**（run `49704457876`：svelte 六组合 + `e2e-smoke` + `gate` 均 success）。

## 62. Svelte 端 M2（组织中心 / 公告 / Dashboard）实现结论（2026-12-16）

- **Tiptap v3 在 Svelte 5 的命令式挂载**：`@tiptap/core` 3.34.0 无官方 Svelte 绑定，`rich-text-editor.svelte` 在 `$effect` 中 `new Editor({ element, extensions: [StarterKit], content, editorProps, onUpdate, onTransaction, onSelectionUpdate })`，cleanup 调 `instance.destroy()`；**重建 effect 只追踪 `element`**，初始 `value` / `ariaLabel` 用 `untrack` 读取，外部 `value` 变化走另一个 effect `editor.commands.setContent(html, { emitUpdate: false })`，避免「输入 → onUpdate → 父组件回写 value → setContent」的回环；工具栏激活态由 `revision` 计数 + `$derived.by` 读取 `editor.isActive()` 派生，撤销/重做按钮用 `editor.can().undo()` / `.redo()`。
- **svelte2tsx 陷阱：局部变量不能叫 `state`**：组件内声明 `const state = ...` 后，`$state` 会被 TypeScript 当作对 `state` 的 store 自动订阅（`$state` 读写解析为 `state` 的 `subscribe`/`set`），报 `Block-scoped variable '$state' used before its declaration` 与 `Untyped function calls may not accept type arguments`；改名（如 `activeState`）即恢复。
- **响应式集合 / URLSearchParams 规则**：`eslint-plugin-svelte` 3.24.1 的 `svelte/prefer-svelte-reactivity` 对 `.svelte` 内的 `new Set(...)` / `new URLSearchParams(...)` 报错，组件状态 / 派生改用 `svelte/reactivity` 的 `SvelteSet` / `SvelteURLSearchParams`（`$state<SvelteSet<string> | null>(null)`、`new SvelteSet(prev)` 复制后更新）；纯 `.ts` 工具文件（`org-chart-layout.ts` 的 `collectDefaultCollapsed`）不受该规则约束。可写计算值用 `let searchInput = $derived(search)`，不要用 `$state` + `$effect` 回填（`svelte/prefer-writable-derived`）。
- **`$props` 回调与 snippet 参数类型**：模板中传给组件回调的箭头函数参数若由 `any` 推出，svelte-check 不报但 ESLint `@typescript-eslint/no-unsafe-*` 会报错，需显式标注（`onChange={(next: string) => ...}`、`onSelect={(node: DeptTreeNode) => ...}`）；`{#snippet cell({ cell, row }: { cell: { column: { id: string } }; row: { original: X } })}` 同理。`.svelte` 实例脚本 `export interface` 不要跨文件导入类型——它在类型层被解析为 `any`（`$derived.by<ScopeOption[]>` 的返回值会报 no-unsafe-return），把共享类型放到独立 `.ts` 模块（`scope-types.ts`）。
- **DOMPurify 3.5.0 消毒与 jsdom 回归**：`sanitizeNoticeHtml` 用单例 DOMPurify（`USE_PROFILES: { html: true }`，`FORBID_TAGS: ['style','form','input','iframe']`，`FORBID_ATTR: ['style','onerror','onload','onclick']`）作为编辑器输出与 `{@html}` 渲染的唯一出口；Vitest 单测文件首行加 `// @vitest-environment jsdom` 即提供 DOM（`jsdom@30.0.1` 仅 dev 依赖）；`{@html}` 需按行 `<!-- eslint-disable-next-line svelte/no-at-html-tags -- 原因 -->`。
- **Unovis Svelte 1.8.1（`@unovis/svelte` + `@unovis/ts`）**：`VisXYContainer` / `VisSingleContainer` 自带样式注入（无需额外 css import），容器需显式高度（`class="h-72 w-full"`）；轴 / 图形颜色通过 CSS 变量（`--vis-axis-grid-color`、`--vis-axis-tick-color`、`--vis-donut-*` 等）在语义类（`.dashboard-trend-chart` / `.dashboard-donut`）内覆盖——其内置暗色选择器不含 `.dark`，不能依赖自动暗色；`VisCrosshair` 的 Svelte 类型要求 `x` / `y` 必填，`template` 返回 `HTMLElement | string`（用 DOM 构造 `.dashboard-chart-tooltip`）；`VisTooltip` 自定义类名走 config `className`（不是 `class`），环形图 tooltip 触发用 `triggers={{ [Donut.selectors.segment]: fn }}`（`Donut` 来自 `@unovis/ts`）；分类色用 `oklch(from var(--primary) l calc(c * 0.72) calc(h + N))` 轮转，不写死色值。
- **`@xyflow/svelte` 2.1.0**：`<SvelteFlow>` 需 `class="h-full w-full"` 并有确定高度的父容器；`nodeTypes` 必须是模块级常量（不要每次渲染新建对象，否则节点反复重挂）；节点数据类型与 `nodeTypes` 放独立 `.ts`（`org-chart-types.ts`），自定义节点组件用 `Handle` 声明连接桩；`fitView` 等 props 透传；折叠展开在 `org-chart-view.svelte` 用 `SvelteSet` + `filterVisibleTree` 计算可见树后重排 `nodes` / `edges`。
- **`write-excel-file` 4.1.1 浏览器入口**：`const { default: writeXlsxFile, getSheetData } = await import('write-excel-file/browser')`，`getSheetData(objectRows, columns)` 生成二维数组后 `writeXlsxFile(data, { columns, fileName }).toFile(name)` 或在浏览器入口直接 `.toFile`；动态 import 使该库独立分包，不进入首页 bundle；`total > 10000` 在拉取前拦截。
- **`@number-flow/svelte` 0.4.2**：默认导出组件，`<NumberFlow value={n} />`，自定义类经 `$$restProps` 落到自定义元素（`class` 可传），数字变化自带滚动动画，尊重 reduced-motion。
- **`svelte-autofixer` 结论**：36 个改动 / 新增 `.svelte` 文件 `issues: []`；仅提示若干 `$effect` 内写入状态的建议（弹窗打开重置 / 编辑回填 / Tiptap 实例重建 / 名单分页拉取），均为受控外部同步或命令式实例生命周期，属有意写法。
- **M2 验证（2026-12-16）**：`apps/svelte` 七门禁全绿——lint 0 error、svelte-check 0 error 0 warning、check-locales 14 文件一致、check:api-types 无 diff、Vitest 14 文件 / 76 用例（新增 `notice-datetime`、`read-stats-paging`、`sanitize`、`dept-tree-utils`、`org-chart-layout`）、build 通过、format:check 通过。

## 63. Svelte 端 M3（偏好 / 多标签保活 / 列设置 / 命令面板 / 路由过渡）实现结论（2026-12-16）

- **设计偏好 store 与 `mode-watcher` 并存**：`design-theme-store.svelte.ts` 用 8 个 `$state` 字段 + localStorage 扁平 key（与 React 同名 `better-admin-*`）落地偏好；`initDesignTheme()` 在根布局启动时读存储并把 `data-design-theme` / `.dark` / `data-theme` / `data-color-vision` / `data-radius` / `data-route-transition` / `data-rt-speed` 写到 `<html>`；主题模式同时调 `mode-watcher` 的 `setMode` 保持 `mode.current` 消费方（侧栏 logo / sonner）一致，但 `.dark`/`data-theme` 由本 store 同步写入，确保 `runViewTransition` 的 update 回调内 `await tick()` 后新帧即含新外观。`runViewTransition` 启动前临时摘掉 `data-route-transition`、写 `data-theme-transition` 与 `--tt-from`，结束（含 AbortError）还原；重置在其 `finally` 还原旧路由动画属性后需再 `applyRouteTransitionToDOM(this.routeTransition)` 校正。`radius` 默认档 `medium` 移除 `data-radius`；`designThemeId=default` 移除 `data-design-theme`；`colorVision=normal` 移除 `data-color-vision`；`routeTransition=none` 移除属性、`speed=normal` 移除 `data-rt-speed`。
- **主题揭示与路由动画互斥**：主题/模式/色彩模式切换的 `::view-transition-new(root)` 用 `theme-reveal 700ms`；`html[data-theme-transition] .route-vt-main { view-transition-name: none !important; }` 把主体并入 root 组；路由 9 预设 CSS 全部带 `html[data-route-vt][data-route-transition="<id>"]` 门控，`data-route-vt` 由 `startRouteVt` 设置并按 `seq` 只在最新一次 `finished` 清除；`::view-transition-old/new(root, main-content)` 默认动画统一 `animation: none`。色弱模式滤镜放 `app.html` 零尺寸内联 SVG（不能 `display:none`），与 React 同 id `better-admin-color-weak`。
- **多标签模型与 store**：`tabs-model.ts` 原样平移 React 现行 39 用例语义（`/` 固定、`MAX_OPEN_TABS=16` 软上限、关闭回退右侧第一个幸存者→左侧最后一项、`moveTabPath` 目标 0 被 clamp 到 1、`pruneTabPaths` 前缀带尾斜杠、`parseStoredTabs` 不恢复 `parentTitle` 且不补 `/` 由 store `ensureHomeTab` 补）；`tabs-store.svelte.ts` 以 `$state` 保存 `paths`/`meta`/`refreshSeq`，`sessionStorage` key `better-admin-tabs`，只持久化 `{paths, meta}`；`languageStore.setLanguage` 调 `clearTabsCache`（清 meta 保留 paths），`authStore.clearSession` 调 `resetTabs`；布局层常驻 `openPath`/`pruneTabs`/`syncMeta`（不放进可能被 `showTabs` 条件卸载的 TagsBar，避免隐藏期间不记录路由）；`syncMeta` 写全部菜单叶子实时标题，公告详情写 `title` 原文 + `parentTitle`，面包屑优先级为菜单链 → tabs meta（支持两级）→ 路由静态兜底。
- **TagsBar 与拖拽**：`tags-bar.svelte` 不引入 dnd-kit / svelte-dnd-action，标签排序用原生 HTML5 DnD（`draggable` + `dragstart/dragover/drop`，`dragMoved` 吞掉拖拽后的误点击）；右键菜单用单个受控 `DropdownMenu.Root` + 固定在鼠标坐标的 1px 透明 Trigger 实现任意位置锚定；关闭热区独立 `<button>` 避免嵌套按钮；`data-tab-active` 用于激活态自动 `scrollIntoView`；横向滚动监听 `scroll` + `ResizeObserver` 维护 chevron 可用态。
- **保活实例池（Svelte 5 `mount()`）**：`keepalive-pool.ts` 平移 `MAX_POOL_SIZE=10` 与 `registerDisplayed`/`commitNavigation`/`reconcileWithTabs` 语义（FIFO 淘汰 transient 再淘汰 permanent）；`keep-alive-outlet.svelte` 只渲染 `permanent && 有对应路由文件` 的条目，`keep-alive-pane.svelte` 用 `import.meta.glob('/src/routes/(app)/**/+page.svelte')` 解析静态路由组件并以 `mount(component, { target, context: createRouteContext(path) })` 挂载，隐藏只切父容器 `hidden` class；路由上下文用 Symbol key 注入 pathname（`getInstancePathname()` 供池内页面/权限 hook 读取）；动态段路由（`[param]`）与菜单 `keepAlive=false` 页面（含全部 admin 默认菜单，仅 Playground 与管理员手工开启的菜单为 true）照常渲染 children。已知差异：Svelte 实例隐藏时 `$effect` 与查询订阅仍运行（无 `<Activity>` 卸载 effects），依赖全局 `$app/state` `page` 的页面需经实例上下文或自身 pathname 守卫；刷新标签通过 `refreshSeq` 改变 `{#key}` 触发 `unmount` + 重新 `mount`，当前页且可 VT 时在 `startRouteVt` 内提交并 `await tick()` 重播动画。
- **路由过渡 `onNavigate` 顺序**：`navigation.from/to` 在回调内可用（此时全局 `page` 仍是旧值）；仅当 `!shallow && !willUnload`、from/to 均属 `/(app)` 路由、pathname 变化、偏好非 `none` 且 `canRouteVt()` 时启动；方向用 `findActivePath` 菜单深度（目标更浅 → `data-rt-direction="back"`），不看 `popstate` delta；回调内必须**先 `resolve()` 放行 SvelteKit** 再 `await navigation.complete`（否则与 `navigation.complete` 互等死锁），随后 `await tick()` 并重置 `.route-vt-main` 滚动容器 `scrollTop = 0`（SvelteKit 只恢复 window 滚动）；`startRouteVt` 的 `seq` 保证连续导航时旧 `finished` 不会误删新 VT 的 `data-route-vt`。`app.css` 复刻 9 预设 keyframes（420ms 基准 × `--rt-speed` 1.45 / 1 / 0.65）、reveal/cover/circle 裁剪、blur/zoom/rise/glide 分时 stagger、`cover` 后退反向与 reduced-motion 0.01ms + `animation: none !important`。
- **命令面板**：使用 vendor `Command.Dialog`（bits-ui 2.20.0）+ `shouldFilter={false}` 自过滤，避免 bits-ui 动态评分改变 React 基准的「拍平 + 子串包含」顺序；`command-model.ts` 复刻 React `collectMenuSections`（顶层分组、目录自身不成为可选项、叶子 searchText 含祖先链 + 顶层标题，仅 `filterHiddenMenus` 过滤隐藏菜单）并补充 `menu.i18nKey → 拼音全拼/首字母` 静态 keywords 表（祖先 keywords 向下继承，`matchesCommandQuery` 支持子串或 keywords 前缀）；主题组文案 `light/dark/system auto` 无空格拼接过滤；主题项图标包 `aria-hidden` 保证可访问名称精确为「深色」供冒烟 `getByRole('option', { name: '深色', exact: true })`；`Command.Dialog` 的 `title`/`description`/输入 `aria-label`/列表 `aria-label` 全部显式本地化（不保留默认英文）。
- **DataTable 列设置**：`column-setting.ts` 平移 Vue/Nuxt 纯函数（v2 `{hidden, order}` + v1 字符串数组兼容；`mergeColumnOrder` 固定列原位）；`data-table-view-options.svelte` 用 `defaultOrderIds` 挂载基线判断「全默认」，因此纯拖拽排序也能持久化（有意不复刻 React 因 `getAllLeafColumns()` 随 columnOrder 变化导致纯排序不落盘的 quirk）；表格至少保留 1 个可隐藏列可见；重置用 WAAPI FLIP（200ms ease-out，reduced-motion 跳过）；拖拽为原生 HTML5 DnD，行加 `role="listitem"` 满足 a11y；`data-table-toolbar.svelte` 增泛型 `table` / `columnSettingKey` props，10 个列表页传 `buildColumnSettingKey(authStore.user.id, routePath)`（无 userId 时仅会话内生效）；组织页因无工具栏放在详情卡操作区。
- **验证（2026-12-16）**：`apps/svelte` 七门禁全绿——lint 0 error、svelte-check 0 error 0 warning、check-locales 14 文件一致、check:api-types 无 diff、Vitest 18 文件 / 144 用例（新增 tabs-model 39、keepalive-pool 16、column-setting 9、design-theme 5）、build 通过、format:check 通过；23 个改动/新增 `.svelte` 文件 `svelte-autofixer` 全部 `issues: []`。

## 64. SvelteKit 3 浅路由 `goto(..., { shallow: true })` 不更新 `page.url`：用户可见地址在 `page.shallow.url`（Svelte 端，我的公告 / 人员通讯录，2026-12-16）

- **机制（读 `@sveltejs/kit@3.5.2` 源码取证）**：`goto(url, { shallow: true })` 走 `update_state`（`runtime/client/client.js`），只执行 `history.replaceState` 并 `update_page({ state, shallow: { params, route, url } })`；`page.url` 仍是上一次完整导航的地址。普通导航才 `update_page` 全量 `props.page`（`url: new URL(url)`、`shallow: null`）。
- **三个用途要分清**：
  1. 判断当前实际渲染路由（保活实例守卫 / 回写前校验）用 `page.url.pathname`（浅路由不改 pathname）；
  2. 读写含浅路由 query 的用户可见 URL 用 `page.shallow?.url ?? page.url`（首次进入非浅路由时 `page.shallow` 为 `null`，此时 `page.url` 自带完整查询串）；
  3. `page.shallow.url` 与 `page.url` 同为 `$state.raw`，派生读取即可响应变化，不需要轮询 `location.search`。
- **现象与修复**：我的公告与人员通讯录原先从 `appPage.url.searchParams` 读 `noticeId` / `deptId`，浅路由写入后 `page.url` 不变 → 读回的值始终是旧 URL（多为 `null`）→ 我的公告选中态永远回退 `notices[0]`、点击列表 / 上一条下一条无反应，通讯录点击组织节点后 URL query 反向被清 / 不生效。两处统一改为派生 `visibleUrl = $derived(appPage.shallow?.url ?? appPage.url)` 后读写 query；专项验证：我的公告点击第 2 条 / 下一条 / 上一条 / 关闭 / 重选第 4 条 / 深链整页加载均正确切换详情与 URL 且无 console 错误，通讯录点击组织节点写入 `deptId`、清除筛选移除 `deptId`。
- ⚠️ 同类浅路由 URL 同步后续一律以 `page.shallow?.url ?? page.url` 为读取口径，不要再直接读 `page.url.searchParams`。

## 65. Svelte Playground 接入 theme-switch-animation 0.8.0 的实现结论（2026-12-18）

- **适配入口与受控模式**：库 0.8.0 提供 `theme-switch-animation/svelte`（`createThemeAnimation` 返回 `use:` action、`trigger` 与 readable `status` store）。受控模式需传 `isDark` getter 与 `onChange` 回调：本端以 `designTheme.resolvedTheme === 'dark'` 作为 getter，`onChange` 调用既有 `applyThemeModeInstant` 同步写 DOM，保证 `waitForThemeSync` 立即满足；不引入第二套主题状态。
- **options 必须稳定引用并懒读**：库文档要求 options 对象引用稳定、字段可用 getter 现读；本端以工厂函数在组件 / hook 内创建一次 getter 对象，避免每帧重建选项导致 action 失效或读到旧参数。`trigger` 在 `onMount` 内注册，卡片与对齐触发点各自持有独立实例，但共享同一受控主题源。
- **View Transition 命名分组**：本端布局给 `main-content` 设 `data-vt-name`（区别于库 playground 的类名写法）；`app.css` 新增 `html[data-theme-demo-vt] [data-vt-name] { view-transition-name: none !important; }`，使主内容并入 `::view-transition-new(root)` 单组，避免蒙版揭示期间出现独立的旧 / 新主内容快照叠层；动画结束后由模块级计时器移除属性。
- **范围控制**：库 0.8.0 已支持 11 类 `reverse`（0.5–0.7 陆续补接，0.8.0 本身只新增 Svelte 适配）及 `cellSize` / `cellShape` 控件，但 React / Vue / Next / Nuxt 演示页的 `reverse` 控件仍只开放 0.4.0 的 CIRCLE / FAN / RIPPLE / CLOCK_SWEEP / CURTAIN 5 类且语言包无新 key；本端按同一 UI 口径只开放这 5 类 `reverse`，不新增语言包 key（2026-12-18 五端依赖统一升 0.8.0 后该口径保持一致）；`okr-tree` 是唯一保留的 Playground 不支持提示页。
- **验证（2026-12-18）**：`check` 0 error 0 warning、改动文件 ESLint、`format:check`、`check-locales`、`test` 23 文件 163 用例、`svelte-autofixer` `issues: []`、`build` 与 Playwright 冒烟（preview 4175，15 卡 / 主题切换 / `reverse` 控显 / `okr-tree` 提示 / 0 console error）通过。
## 66. 2026-12-19 审计修复的技术结论（2026-12-19）

- **DOMPurify 在 Node 下不是可调用 sanitizer**：`dompurify` 的默认导出是 `createDOMPurify(window)` 工厂；无 `window` 时提前返回、不挂 `.sanitize`，服务端直接 `DOMPurify.sanitize()` 会抛 `TypeError`。Next App Router 会对 `"use client"` 组件做服务端预渲染，所以「客户端跳转正常、直链/刷新 500」是典型现象。修法是渲染端 `typeof window === "undefined"` 返回空串，并用 `useState("") + useEffect` 的 hook 在客户端挂载后消毒；不要为 admin 页面引入 `isomorphic-dompurify`/jsdom（serverless 体积与冷启动代价高）。
- **Next proxy matcher 的目录排除是前缀陷阱**：`playground/` 这类未锚定目录排除会同时吞掉 `/playground/*` 页面路径，导致登录/菜单门卫静默绕过。静态资源排除必须按扩展名/精确文件名（`playground/(?:[^/]+/)*[^/]+\.(png|jpe?g|...)$`），并为页面路径补 matcher 测试。
- **公告部门范围的递归方向**：`notice_scopes` 存的是发布目标部门；「可见」应判断用户部门是否在目标部门的**子树**内。等价实现是反向展开用户部门的**祖先链（含自身）**再匹配 `target_id`，比「用户部门向下展开」少一次相关子查询，且方向正确；列表与 total 两段 SQL 必须同改。
- **Svelte KeepAlive 隐藏页不等于暂停**：`keep-alive-outlet` 只切 `hidden` class，`$effect` 里的 rAF/interval 仍运行；需用 `createDemoActive()`（`getClientRects().length` + `offsetParent` 判定）在 active 翻转时起停循环，并保留时间累积量以便恢复续播。菜单 loading/error 时不要把 outlet 放进 `{:else}` 分支，否则一次网络失败会销毁整个保活池。
- **换账号清理范围**：只删 `/auth/me` 与菜单 query 不够；标签栏（sessionStorage）和业务列表 query（`staleTime` 60s）会把上一账号的页面路径/标题/列表数据短暂展示给下一账号。登出统一 `queryClient.clear()` + `resetTabs()` + 用户级 store 重置，是跨端应一致的口径。

## 67. EdgeOne `edgeone.json` 支持响应头；SPA 缓存要按“HTML 默认不缓存 + 哈希资源 immutable”分层（2026-12-31）

- **配置能力**：EdgeOne Makers 官方 `edgeone.json` 文档明确支持 `headers`，且配置文件优先级高于控制台项目设置；此前“配置 schema 无 headers、只能控制台操作”的判断已过时。真源见 <https://pages.edgeone.ai/zh/document/edgeone-json>。
- **顺序口径**：沿用官方组合示例，把宽泛 `/*` 放在前面、具体资源目录放在后面；`/*` 下发安全头与 `Cache-Control: no-cache`，后续资源规则只覆盖 `Cache-Control`。线上验收仍需用 `curl -I` 确认平台实际合并结果，不能只凭 JSON 校验推断。
- **资源目录按构建器区分**：React / Vue 的 Vite 内容哈希文件在 `/assets/*`；SvelteKit 的内容哈希文件在 `/_app/immutable/*`。只有这两类目录设 `public, max-age=31536000, immutable`，未哈希 favicon、logo、字体与 Playground 图片保持 `no-cache`。
- **CSP 要匹配部署拓扑**：Next / Nuxt 同源调用 API，既有 CSP 的 `connect-src` 只有 `'self'` 与 Supabase；React / Vue / Svelte 浏览器直连 `https://api.better-admin.cc`，复制安全头时必须补该域，否则 Report-Only 会持续记录跨域连接违规。
- **通配符与 website 分层**：官方 `source` 规则中 `:param` 只匹配单级、`*` 匹配任意内容（`:splat` 引用），因此 `/_next/static/*` 覆盖多级 chunk；宽泛规则与具体目录规则若不写同一个 header key，并行匹配时互不覆盖（线上仍以 `curl -I` 实测为准）。website 是静态文档站：搜索为同源静态 JSON 索引、无浏览器端 Supabase 请求，CSP `connect-src` 收敛为 `'self'`；`/*` 不写 `Cache-Control`，让 HTML 保留 Makers 默认的 `max-age=0` 重验证，仅 `/_next/static/*` 设一年 immutable，避免把 SPA 的 `no-cache` 机械套到文档站所有静态资源上。
