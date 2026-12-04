import { type MenuNode } from "@/lib/api-types";

/**
 * 固定「控制台」菜单节点：写死、不受后端菜单接口控制、登录即可访问。
 * 始终位于菜单树最前（见布局层合并逻辑），to 指向首页 "/"。
 */
export const CONSOLE_MENU_NODE: MenuNode = {
  id: "console",
  label: "控制台",
  // 渲染层优先按 i18nKey 取词（menu.pageTitle.*），label 仅作无翻译时的回退
  i18nKey: "menu.pageTitle.console",
  icon: "layout-dashboard",
  to: "/",
  sort: 0,
  keepAlive: false,
  hideInMenu: false,
  enabled: true,
  defaultOpen: false,
  // 全 1 掩码：任何登录用户都可见（前端兜底，不依赖后端下发）
  permissions: "9223372036854775807",
  userPermissions: "9223372036854775807",
};
