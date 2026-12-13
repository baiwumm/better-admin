import { expect, test, type Page } from '@playwright/test';

/**
 * 四端 GUI 冒烟（A3）：登录页可达 → 快捷登录管理员 → 控制台关键区域 →
 * 侧边栏核心菜单 → 模块页表格骨架 → 切换深色 → 登出回登录页。
 *
 * 定位一律用可访问名称（中文语言包）；四端 UI 对齐口径（AGENTS §21 末条 / §22）
 * 保证同一组文案跨端成立。用例间不共享状态（每用例独立登录）。
 */

const DEMO_ADMIN_BUTTON = '管理员';
const DEMO_ADMIN_DISPLAY_NAME = '契约演示管理员';
const SIGN_IN_HEADING = '用户登录';
const MENU_USERS = '用户管理';
const MENU_ROLES = '角色管理';
const COMMAND_TRIGGER = '搜索菜单';
const THEME_DARK = '深色';
const SIGN_OUT = '退出登录';
const CONFIRM_SIGN_OUT = '确认退出';

async function demoLogin(page: Page): Promise<void> {
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: SIGN_IN_HEADING })).toBeVisible();
  await page.getByRole('button', { name: DEMO_ADMIN_BUTTON }).click();
  // 登录成功后进入控制台：侧边栏（navigation）出现即视为主干就绪
  await expect(page.getByRole('navigation').first()).toBeVisible({ timeout: 20_000 });
}

async function openModule(page: Page, menuName: string): Promise<void> {
  // 侧边栏菜单来自 menus 表 seed；父级目录（系统管理）可能收起，先点开再点子项
  const item = page.getByText(menuName, { exact: true }).first();
  await item.click();
  await expect(page.getByRole('table').first()).toBeVisible({ timeout: 20_000 });
}

test('冒烟：登录 → 首屏 → 模块页 → 深色切换 → 登出', async ({ page }) => {
  // 1) 未登录访问受保护路由 → 登录页可达（路由守卫）
  await page.goto('/');
  await expect(page.getByRole('heading', { name: SIGN_IN_HEADING })).toBeVisible({ timeout: 20_000 });

  // 2) 快捷登录管理员（演示模式 demo-login kind=admin）
  await demoLogin(page);

  // 3) 侧边栏核心菜单可见（menus seed 的目录节点）
  await expect(page.getByText('系统管理', { exact: true }).first()).toBeVisible();

  // 4) 模块页一：用户管理表格骨架
  await openModule(page, MENU_USERS);

  // 5) 模块页二：角色管理表格骨架
  await openModule(page, MENU_ROLES);

  // 6) 切换深色：命令面板选「深色」（主题设置抽屉的画桶按钮无可访问名，
  //    命令面板入口 aria-label「搜索菜单」跨端一致）
  await page.getByRole('button', { name: COMMAND_TRIGGER }).click();
  await page.getByText(THEME_DARK, { exact: true }).first().click();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.className + ' ' + document.documentElement.dataset.theme ?? ''))
    .toContain('dark');

  // 7) 登出：用户下拉（触发器含演示管理员姓名）→ 退出登录 → 二次确认 → 回登录页
  await page.getByText(DEMO_ADMIN_DISPLAY_NAME).first().click();
  await page.getByText(SIGN_OUT, { exact: true }).first().click();
  await page.getByRole('button', { name: CONFIRM_SIGN_OUT }).click();
  await expect(page.getByRole('heading', { name: SIGN_IN_HEADING })).toBeVisible({ timeout: 20_000 });
});
