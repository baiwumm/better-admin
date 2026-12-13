import { expect, test, type Page } from '@playwright/test';

/**
 * 四端 GUI 冒烟（A3）：登录页可达 → 快捷登录管理员 → 控制台侧边栏 →
 * 两个模块页（用户 / 角色）表格骨架 → 登出回登录页。
 *
 * 稳定性策略（计划 §4 A3「用例保持很小」「不达标就继续收敛」）：
 * - 只依赖四端共享的 i18n 文案与共享菜单种子（同一数据库 seed）
 * - 文案用正则匹配（侧边栏 label 可能被 tooltip / 折叠态包裹，精确匹配易碎）
 * - 主题切换为「尽力而为」步骤：四端主题控件位置与形态不同，找不到统一入口时
 *   记 annotation 而不判失败（已知限制，见 tests/e2e/README.md）
 * - 定位用角色 + 可访问名称，默认中文语言包，不新增 data-testid
 */

const SIGN_IN_HEADING = /欢迎回来/;
const DEMO_ADMIN_BUTTON = /管理员/;
const DEMO_ADMIN_DISPLAY_NAME = /契约演示管理员/;
const MENU_SYSTEM = /系统管理/;
const MENU_USERS = /用户管理/;
const MENU_ROLES = /角色管理/;
const USERS_PATH = '/settings/users';
const ROLES_PATH = '/settings/roles';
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

async function demoLogin(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await expectSignIn(page);
  await page.getByRole('button', { name: DEMO_ADMIN_BUTTON }).first().click();
  // 登录成功即离开登录页
  await expect(page).not.toHaveURL(/sign-in/, { timeout: 30_000 });
  // 侧边栏来自共享 menus seed
  await expect(page.getByText(MENU_SYSTEM).first()).toBeVisible({ timeout: 20_000 });
}

async function openMenu(page: Page, label: RegExp, pathPart: string): Promise<void> {
  await page.getByText(label).first().click();
  await expect(page).toHaveURL(new RegExp(pathPart.replace(/\//g, '\\/')), { timeout: 20_000 });
  // 表格骨架：HeroUI（React / Next 经 react-aria）渲染 role=grid，
  // Vue / Nuxt 的 UTable 渲染原生 table——两者都接受
  const grid = page.getByRole('grid').or(page.getByRole('table')).first();
  await expect(grid).toBeVisible({ timeout: 20_000 });
}

test('冒烟：登录 → 首屏 → 模块页 → 主题（尽力而为）→ 登出', async ({ page }) => {
  // 1) 未登录访问受保护路由 → 登录页（路由守卫）
  await page.goto('/');
  await expectSignIn(page);

  // 2) 快捷登录管理员（演示模式 demo-login kind=admin）
  await demoLogin(page);

  // 3) 侧边栏核心菜单：先展开「系统管理」父级（子项未展开时不渲染）
  await page.getByText(MENU_SYSTEM).first().click();
  await expect(page.getByText(MENU_USERS).first()).toBeVisible({ timeout: 20_000 });

  // 4) 模块页一：用户管理
  await openMenu(page, MENU_USERS, USERS_PATH);

  // 5) 模块页二：角色管理
  await openMenu(page, MENU_ROLES, ROLES_PATH);

  // 6) 主题切换（尽力而为）：命令面板入口 → 深色
  try {
    const paletteTrigger = page.getByRole('button', { name: /搜索菜单|命令/ }).first();
    await paletteTrigger.click({ timeout: 5_000 });
    const darkItem = page.getByRole('menuitem', { name: /深色/ }).or(page.getByText(/^深色$/, { exact: true })).first();
    await darkItem.click({ timeout: 5_000 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.className), { timeout: 5_000 })
      .toContain('dark');
  } catch {
    test.info().annotations.push({
      type: 'theme-toggle',
      description: '未找到跨端一致的主题切换入口，已跳过（四端控件位置不同，登记为已知限制）',
    });
  } finally {
    // 主题步骤可能留下命令面板 / 下拉浮层：ESC 兜底关闭，避免遮罩挡住后续点击
    await page.keyboard.press('Escape').catch(() => {});
    await page.keyboard.press('Escape').catch(() => {});
  }

  // 7) 登出：用户下拉（触发器含演示管理员姓名）→ 退出登录 → 二次确认 → 回登录页
  const userTrigger = page
    .getByRole('button', { name: DEMO_ADMIN_DISPLAY_NAME })
    .or(page.getByText(DEMO_ADMIN_DISPLAY_NAME))
    .first();
  await userTrigger.click({ timeout: 20_000 });
  const signOutItem = page.getByRole('menuitem', { name: SIGN_OUT }).or(page.getByText(SIGN_OUT)).first();
  await signOutItem.click({ timeout: 20_000 });
  await page.getByRole('button', { name: CONFIRM_SIGN_OUT }).click({ timeout: 20_000 });
  await expectSignIn(page);
});
