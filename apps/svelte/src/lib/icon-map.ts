import ArrowUp10 from '@lucide/svelte/icons/arrow-up-1-0';
import Atom from '@lucide/svelte/icons/atom';
import BellRing from '@lucide/svelte/icons/bell-ring';
import BookText from '@lucide/svelte/icons/book-text';
import BookUser from '@lucide/svelte/icons/book-user';
import Briefcase from '@lucide/svelte/icons/briefcase';
import Building2 from '@lucide/svelte/icons/building-2';
import CalendarDays from '@lucide/svelte/icons/calendar-days';
import Circle from '@lucide/svelte/icons/circle';
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import Download from '@lucide/svelte/icons/download';
import FlaskConical from '@lucide/svelte/icons/flask-conical';
import GitBranchPlus from '@lucide/svelte/icons/git-branch-plus';
import GitFork from '@lucide/svelte/icons/git-fork';
import Grid2x2 from '@lucide/svelte/icons/grid-2x2';
import Hash from '@lucide/svelte/icons/hash';
import IdCard from '@lucide/svelte/icons/id-card';
import KeyRound from '@lucide/svelte/icons/key-round';
import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
import ListX from '@lucide/svelte/icons/list-x';
import LoaderCircle from '@lucide/svelte/icons/loader-circle';
import Megaphone from '@lucide/svelte/icons/megaphone';
import Menu from '@lucide/svelte/icons/menu';
import Network from '@lucide/svelte/icons/network';
import Orbit from '@lucide/svelte/icons/orbit';
import PencilLine from '@lucide/svelte/icons/pencil-line';
import Plus from '@lucide/svelte/icons/plus';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import ScrollText from '@lucide/svelte/icons/scroll-text';
import Search from '@lucide/svelte/icons/search';
import Settings2 from '@lucide/svelte/icons/settings-2';
import Shield from '@lucide/svelte/icons/shield';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import Sparkles from '@lucide/svelte/icons/sparkles';
import SquareCode from '@lucide/svelte/icons/square-code';
import SunMoon from '@lucide/svelte/icons/sun-moon';
import Tally5 from '@lucide/svelte/icons/tally-5';
import Trash2 from '@lucide/svelte/icons/trash-2';
import Users from '@lucide/svelte/icons/users';
import Workflow from '@lucide/svelte/icons/workflow';
import type { Component } from 'svelte';

type IconComponent = Component<{ class?: string }>;

/**
 * 菜单图标名（lucide kebab-case）→ 组件映射。
 * 只登记种子菜单与菜单管理图标选择器用到的图标，避免整包引入 lucide。
 */
export const MENU_ICON_MAP: Record<string, IconComponent> = {
	'arrow-up-1-0': ArrowUp10,
	atom: Atom,
	'bell-ring': BellRing,
	'book-text': BookText,
	'book-user': BookUser,
	briefcase: Briefcase,
	'building-2': Building2,
	'calendar-days': CalendarDays,
	circle: Circle,
	download: Download,
	'flask-conical': FlaskConical,
	'git-branch-plus': GitBranchPlus,
	'git-fork': GitFork,
	'grid-2x2': Grid2x2,
	hash: Hash,
	'id-card': IdCard,
	'key-round': KeyRound,
	'layout-dashboard': LayoutDashboard,
	'list-x': ListX,
	'loader-circle': LoaderCircle,
	megaphone: Megaphone,
	menu: Menu,
	network: Network,
	orbit: Orbit,
	'pencil-line': PencilLine,
	plus: Plus,
	'rotate-ccw': RotateCcw,
	'scroll-text': ScrollText,
	search: Search,
	'settings-2': Settings2,
	shield: Shield,
	'shield-check': ShieldCheck,
	sparkles: Sparkles,
	'square-code': SquareCode,
	'sun-moon': SunMoon,
	'tally-5': Tally5,
	'trash-2': Trash2,
	users: Users,
	workflow: Workflow
};

/**
 * 菜单图标选择器可选图标清单（按字母序，供菜单管理表单使用）。
 */
export const MENU_ICON_OPTIONS = Object.keys(MENU_ICON_MAP).sort();

/** 未知图标名称的回退图标。 */
export const FALLBACK_MENU_ICON: IconComponent = CircleAlert;

/** 按名称取静态清单内的图标组件；未知名称回退 CircleAlert（同步路径）。 */
export function getMenuIcon(name: string | null | undefined): IconComponent {
	return (name && MENU_ICON_MAP[name]) || FALLBACK_MENU_ICON;
}

/**
 * 全量 lucide 图标按需加载表（对齐 React 端 DynamicIcon 的任意图标名能力）：
 * 仅按名称动态 import 命中的图标 chunk，常用/种子图标仍走上面的静态映射。
 */
const lucideIconModules = import.meta.glob<{ default: IconComponent }>(
	'/node_modules/@lucide/svelte/dist/icons/*.svelte'
);
const dynamicIconCache = new Map<string, IconComponent | null>();

/** 按名称加载任意 lucide 图标（kebab-case）；查无此图标返回 null。 */
export async function loadMenuIcon(name: string | null | undefined): Promise<IconComponent | null> {
	if (!name) return null;

	const known = MENU_ICON_MAP[name];

	if (known) return known;

	if (dynamicIconCache.has(name)) return dynamicIconCache.get(name) ?? null;

	const loader = lucideIconModules[`/node_modules/@lucide/svelte/dist/icons/${name}.svelte`];

	if (!loader) {
		dynamicIconCache.set(name, null);

		return null;
	}

	try {
		const module = await loader();
		const component = module.default ?? null;

		dynamicIconCache.set(name, component);

		return component;
	} catch {
		dynamicIconCache.set(name, null);

		return null;
	}
}
