import { expect, test, type Page } from '@playwright/test';

/**
 * 跨端 GUI 冒烟（A3 / 阶段三 M1-11）：登录页可达 → 快捷登录管理员 → 控制台侧边栏 →
 * 两个模块页（用户 / 角色）表格骨架 → 切深色 → 登出回登录页。
 *
 * 稳定性策略（计划 §4 A3「用例保持很小」「不达标就继续收敛」）：
 * - 只依赖各端共享的 i18n 文案与共享菜单种子（同一份数据库 seed）
 * - 文案用正则匹配（侧边栏 label 可能被 tooltip / 折叠态包裹，精确匹配易碎）
 * - 定位用角色 + 可访问名称，默认中文语言包，不新增 data-testid
 * - 不写死登录用户的显示名：快捷登录的 admin 池是「随机一人」，显示名以本次
 *   /auth/demo-login 的响应为准——同一套用例因此可以同时跑 CI 本地全栈与线上演示站
 * - 每一步都是硬断言，没有静默跳过的步骤
 * - 五端统一经 Ctrl+K 命令面板切换深色（Svelte 端 M3-4 补齐命令面板后不再走页头主题菜单）
 */

const SIGN_IN_HEADING = /欢迎回来/;
const DEMO_ADMIN_BUTTON = /管理员/;
const MENU_SYSTEM = /系统管理/;
const MENU_USERS = /用户管理/;
const MENU_ROLES = /角色管理/;
const USERS_PATH = '/settings/users';
const ROLES_PATH = '/settings/roles';
/** 命令面板里主题项的文案（layout.prefs.themeMode.dark） */
const THEME_DARK_OPTION = '深色';
const SIGN_OUT = /退出登录/;
const CONFIRM_SIGN_OUT = /确认退出/;

/** 登录页标题可见（含一次 reload 兜底：SPA 首屏加载抖动时重载再等） */
async function expectSignIn(page: Page): Promise<void> {
  const heading = page.getByRole('heading', { name: SIGN_IN_HEADING }).or(page.getByText('欢迎回来')).first();
  try {
    await expect(heading).toBeVisible({ timeout: 15_000 });
  } catch {
    await page.reload();
    await expect(heading).toBeVisible({ timeout: 20_000 });
  }
}

/**
 * 快捷登录管理员（演示模式 demo-login kind=admin），返回本次登录用户的显示名。
 * admin 池每次随机选一个用户，显示名不固定：这里截获 /auth/demo-login 的响应取值，
 * 各前端该请求的路径与响应结构相同（契约 LoginResponse）。
 */
async function demoLogin(page: Page): Promise<string> {
  await page.goto('/sign-in');
  await expectSignIn(page);

  const [login] = await Promise.all([
    page.waitForResponse(
      (res) => res.request().method() === 'POST' && res.url().includes('/auth/demo-login'),
      { timeout: 30_000 },
    ),
    page.getByRole('button', { name: DEMO_ADMIN_BUTTON }).first().click(),
  ]);
  const displayName: unknown = (await login.json())?.data?.user?.displayName;
  expect(displayName, 'demo-login 响应缺少 data.user.displayName').toEqual(expect.any(String));

  // 登录成功即离开登录页
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
  // 侧边栏来自共享 menus seed
  await expect(page.getByText(MENU_SYSTEM).first()).toBeVisible({ timeout: 20_000 });

  return displayName as string;
}

async function openMenu(page: Page, label: RegExp, path: string): Promise<void> {
  await page.getByText(label).first().click();
  // 只断言路径本身（忽略 query 与尾斜杠），用谓词比较、不拼接正则
  await expect(page).toHaveURL((url) => url.pathname.replace(/\/+$/, '') === path, { timeout: 20_000 });
  // 表格骨架：HeroUI（React / Next 经 react-aria）渲染 role=grid，
  // Vue / Nuxt 的 UTable 渲染原生 table——两者都接受
  const grid = page.getByRole('grid').or(page.getByRole('table')).first();
  await expect(grid).toBeVisible({ timeout: 20_000 });
}

/**
 * 切到深色：五端统一走命令面板（Ctrl+K，主题项 role=option）。
 * 选中后面板菜单自行关闭，并经主题 store 写入 <html> 的 dark 类（异步，用轮询等待）。
 */
async function switchToDark(page: Page): Promise<void> {
  await page.keyboard.press('Control+k');
  // 面板内容是懒加载的（线上首次打开要取 chunk），给足等待
  await page.getByRole('option', { name: THEME_DARK_OPTION, exact: true }).click({ timeout: 15_000 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')), { timeout: 10_000 })
    .toBe(true);
}

test('冒烟：登录 → 首屏 → 模块页 → 切深色 → 登出', async ({ page }) => {
  // 1) 未登录访问受保护路由 → 登录页（路由守卫）
  await page.goto('/');
  await expectSignIn(page);

  // 2) 快捷登录管理员
  const displayName = await demoLogin(page);

  // 3) 侧边栏核心菜单：先展开「系统管理」父级（子项未展开时不渲染）
  await page.getByText(MENU_SYSTEM).first().click();
  await expect(page.getByText(MENU_USERS).first()).toBeVisible({ timeout: 20_000 });

  // 4) 模块页一：用户管理
  await openMenu(page, MENU_USERS, USERS_PATH);

  // 5) 模块页二：角色管理
  await openMenu(page, MENU_ROLES, ROLES_PATH);

  // 6) 主题切换：命令面板 → 深色
  await switchToDark(page);

  // 7) 登出：用户下拉（触发器文案含显示名与邮箱）→ 退出登录 → 二次确认 → 回登录页
  await page.getByRole('button', { name: displayName }).first().click({ timeout: 20_000 });
  const signOutItem = page.getByRole('menuitem', { name: SIGN_OUT }).or(page.getByText(SIGN_OUT)).first();
  await signOutItem.click({ timeout: 20_000 });
  await page.getByRole('button', { name: CONFIRM_SIGN_OUT }).click({ timeout: 20_000 });
  await expectSignIn(page);
});

/**
 * 公告页「直开」回归（2026-12-19 P0）：
 * Next 公告三页曾在 SSR 阶段因 DOMPurify 崩溃返回 500，而客户端跳转正常；
 * 原冒烟只覆盖客户端跳转，漏掉了这一类。这里用完整 navigation（page.goto）
 * 覆盖硬导航 / 刷新，并直接断言响应码与错误页标记。
 */
test('公告页直开：/org/notices 与 /my-notices 硬导航不返回 500', async ({ page }) => {
  const displayName = await demoLogin(page);
  expect(displayName).toEqual(expect.any(String));

  const notices = await page.goto('/org/notices');

  if (notices) expect(notices.status()).toBe(200);
  await expect(page.getByRole('grid').or(page.getByRole('table')).first()).toBeVisible({ timeout: 20_000 });
  expect(await page.content()).not.toContain('__next_error__');

  const mine = await page.goto('/my-notices');

  if (mine) expect(mine.status()).toBe(200);
  await expect(page).toHaveURL(/\/my-notices$/, { timeout: 20_000 });
  expect(await page.content()).not.toContain('__next_error__');
});
