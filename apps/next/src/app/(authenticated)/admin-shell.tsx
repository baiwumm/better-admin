"use client";

import type { AuthUser, MenuNode } from "@/lib/api-types";

import { ViewTransition, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { cn } from "@heroui/react";

import { AppHeader } from "@/layouts/components/app-header";
import { AppSidebar } from "@/layouts/components/app-sidebar";
import { TagsBar } from "@/layouts/components/tags-bar";
import { usePageTitle } from "@/lib/use-page-title";
import {
  LOGIN_REQUIRED_PATHS,
  LOGIN_REQUIRED_PREFIXES,
} from "@/lib/route-access";
import { collectMenuPaths } from "@/lib/menu-utils";
import { useAuthStore } from "@/stores/auth-store";
import { useDesignThemeStore } from "@/stores/design-theme-store";
import { useMenuStore } from "@/stores/menu-store";
import { useTabsStore } from "@/stores/tabs-store";

/** 全宽页面白名单（无 main 内边距）：这些页面需要占满主体区域 */
const FULL_WIDTH_ROUTES = [
  "/org/chart",
  "/my-notices",
  "/exception/403",
  "/exception/404",
  "/exception/500",
];

type AdminShellProps = {
  /** 服务端注入的可见菜单树（权限过滤后，含固定控制台节点） */
  menuTree: MenuNode[];
  /** 服务端注入的当前用户 */
  user: AuthUser;
  children: React.ReactNode;
};

/**
 * Admin 双栏布局壳（客户端组件；数据由 authenticated layout RSC 注入）：
 * - 桌面（md+）：左侧 256px 侧边栏（可折叠为图标栏），右侧顶部 64px + 主体内容
 * - 移动端（<md）：不显示侧边栏，点击顶栏按钮用 Drawer 弹出侧边栏
 *   （Drawer 与其触发按钮同在 AppHeader 内，满足 HeroUI Trigger anatomy）
 *
 * 与 React 版 AdminLayout 的差异：
 * - 菜单/用户数据来自 RSC 注入（服务端已按权限过滤），无 useMenus/加载
 *   覆盖层（RSC 阻塞渲染即 loading，失败走 error boundary）；
 * - 布局级 403 门卫上移到 proxy（服务端统一执行，见 proxy.ts）；
 * - KeepAlive 放弃（已知差异）：主体区直接渲染 children，无实例池。
 */
export function AdminShell({ menuTree, user, children }: AdminShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const showTabs = useDesignThemeStore((s) => s.showTabs);
  const routeTransition = useDesignThemeStore((s) => s.routeTransition);

  /**
   * 路由过渡只属于「导航」这一次提交，不属于页内异步更新。
   *
   * 本边界跨导航持久存在，React 会把 <main> 子树的**每一次** DOM 提交都归给它
   * 并触发 update 动画——于是概览页「骨架 → 数据 → 内容」的异步揭示、以及
   * (authenticated)/layout.tsx 作为 async RSC 每次导航重新下发 user / menuTree
   * （对象身份必新）触发 setUser / setMenus 二次渲染，都会再播一遍整页动画，
   * 用户表现为「进页面动画播两遍」「异常页标签间偶发重播」。React 端无此现象，
   * 因为它只在导航期手动 startViewTransition，页内更新不走过渡。
   *
   * 这里把 update 收窄为「pathname 刚变化的那一次提交」：导航照常播动画，
   * 揭示 / 二次渲染不再播。animatedPath 在导航提交后的 effect 里追平，
   * 因此后续任何非导航提交拿到的都是 "none"。
   */
  const [animatedPath, setAnimatedPath] = useState(pathname);
  const isFreshNavigation = animatedPath !== pathname;

  useEffect(() => {
    if (isFreshNavigation) setAnimatedPath(pathname);
  }, [isFreshNavigation, pathname]);

  // 当前用户快照同步：把 RSC 注入的服务端权威 user 覆盖进客户端 store，
  // 使管理员修改角色授权后「刷新页面生效」（等价 React 版 useAuthSync）。
  useEffect(() => {
    useAuthStore.getState().setUser(user);
  }, [user]);

  // 菜单同步：把 RSC 注入的 menuTree 同步进客户端 store，
  // 供 useCurrentMenuPermissions 等 hook 读取当前菜单权限。
  useEffect(() => {
    useMenuStore.getState().setMenus(menuTree);
  }, [menuTree]);

  // 全宽页面判定
  const isFullWidthPage = FULL_WIDTH_ROUTES.includes(pathname);

  // 多标签页：挂载恢复 sessionStorage 快照（SSR 安全，见 tabs-store）；
  // 路由变化登记标签；菜单就绪后按可达路径治理残留标签。
  const openPath = useTabsStore((s) => s.openPath);
  const pruneTabs = useTabsStore((s) => s.pruneTabs);
  const restoreTabs = useTabsStore((s) => s.restoreTabs);

  useEffect(() => {
    restoreTabs();
  }, [restoreTabs]);

  useEffect(() => {
    openPath(pathname, pathname);
  }, [pathname, openPath]);

  // 主体区滚动回顶：滚动由 <main> 承担（内部滚动容器，Next 默认的
  // window 级滚动恢复对它无效），页面切换后显式复位到顶部（对齐
  // React 版 KeepAliveOutlet 的 resetMainScroll 语义）。
  useEffect(() => {
    const main = document.querySelector<HTMLElement>("main");

    if (main) main.scrollTop = 0;
  }, [pathname]);

  useEffect(() => {
    // 标签权限治理统一由布局壳执行，TagsBar 不再重复维护一份 effect。
    // 登录可达路径（精确白名单 + 通知消费前缀，见 route-access.ts）不参与
    // 菜单权限体系，用户显式打开的标签不应被菜单加载后的治理误删。
    pruneTabs(
      new Set([...collectMenuPaths(menuTree), ...LOGIN_REQUIRED_PATHS]),
      LOGIN_REQUIRED_PREFIXES,
    );
  }, [menuTree, pruneTabs]);

  // 页面标题（document.title）：菜单名称 → 静态映射 → 应用名
  usePageTitle(menuTree, pathname);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      {/* 桌面侧边栏壳：
          - width 过渡承担折叠动画（布局属性无法避免 reflow，故由内层配合）；
          - overflow-hidden 裁剪内容瞬切的溢出（内容宽度在 AppSidebar 内瞬切，
            避免中间态逐帧文字折行/截断的重排抖动）；
          - contain:layout/paint/style 把侧边栏内部的样式/布局/绘制变化圈在
            自身子树内，不波及右侧布局树；
          - transform-gpu 提升为独立合成层，重绘范围进一步隔离。 */}
      <aside
        className={`hidden shrink-0 transform-gpu flex-col overflow-hidden border-r border-separator transition-[width] duration-200 ease-out contain-[layout_paint_style] md:flex ${collapsed ? "w-16" : "w-64"}`}
      >
        <AppSidebar collapsed={collapsed} menuTree={menuTree} user={user} />
      </aside>

      {/* 右侧区域：顶部 64px + 主体 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          collapsed={collapsed}
          menuTree={menuTree}
          user={user}
          onToggle={() => setCollapsed((v) => !v)}
        />
        {/* 多标签页栏（偏好设置可关；仅隐藏 UI，标签数据照常维护） */}
        {showTabs && <TagsBar menuTree={menuTree} />}
        {/* 主体内容：滚动统一由本容器承担（滚动条贴合主体区边缘）。
            路由过渡动画由 React <ViewTransition> 承担，机制与 React 版
            （手动 startViewTransition + displayedPath 双缓冲）不同：Next 路由
            导航本身是 React Transition，本 layout 级 VT 边界跨导航持久存在，
            导航时内部 children 被替换即触发 update；React 仅在自己发起的 VT
            期间临时给 <main> 挂 view-transition-class（偏好预设 → rt-<id>），
            动画 CSS 见 styles/route-transitions.css；default="none" 关闭
            enter / exit / share 等其余触发器。第三方 VT（HeroUI toast、主题
            切换）期间 <main> 没有独立快照组，天然不会误播页面切换动画。
            KeepAlive 实例池仍为已知差异（App Router 无等价机制），children
            为普通提交渲染。 */}
        <ViewTransition
          default="none"
          update={
            !isFreshNavigation || routeTransition === "none"
              ? "none"
              : `rt rt-${routeTransition}`
          }
        >
          <main
            className={cn(
              "min-h-0 flex-1 overflow-y-auto",
              isFullWidthPage ? "" : "p-4 md:p-6",
            )}
          >
            {children}
          </main>
        </ViewTransition>
      </div>
    </div>
  );
}
