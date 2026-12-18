import { type AuthUser, type DemoLoginKind, type LoginResponse } from '#lib/api-types.js';
import { ApiClientError, bindAuthSnapshot, fetchApi } from '#lib/api-client.js';
import { fetchMenus, MENUS_QUERY_KEY } from '#lib/menu-fetch.js';
import { queryClient } from '#lib/query-client.js';
import { tabsStore } from '#lib/stores/tabs-store.svelte.js';
import { usersListStore } from '#lib/features/users/users-list-store.svelte.js';
import { rolesListStore } from '#lib/features/roles/roles-list-store.svelte.js';
import { logsListStore } from '#lib/features/logs/logs-list-store.svelte.js';
import { postsListStore } from '#lib/features/org/posts-list-store.svelte.js';
import { directoryListStore } from '#lib/features/org/directory-list-store.svelte.js';
import { noticesListStore } from '#lib/features/notice/notices-list-store.svelte.js';
import { myNoticesListStore } from '#lib/features/notice/my-notices-list-store.svelte.js';

/**
 * 当前用户快照（/auth/me）查询 key。
 */
export const AUTH_ME_QUERY_KEY = ['auth', 'me'] as const;

const AUTH_STORAGE_KEY = 'auth-storage';

interface PersistedAuthState {
	user: AuthUser | null;
	accessToken: string | null;
	isAuthenticated: boolean;
	rememberMe?: boolean;
	refreshToken?: string | null;
}

function readPersistedAuth(): PersistedAuthState | null {
	if (typeof window === 'undefined') return null;

	try {
		const raw = localStorage.getItem(AUTH_STORAGE_KEY);

		if (!raw) return null;

		const parsed = JSON.parse(raw) as { state?: PersistedAuthState };

		return parsed.state ?? null;
	} catch {
		return null;
	}
}

/**
 * 认证状态（Svelte 5 runes，语义对齐 React 端 auth-store）：
 * - accessToken / user / isAuthenticated 持久化到 localStorage（key: auth-storage）；
 * - refreshToken 默认仅存内存（安全默认：关浏览器即失效），勾选「记住我」时随
 *   rememberMe 一并持久化，支持跨浏览器会话静默续期；
 * - 演示快捷登录固定短会话（rememberMe=false，refreshToken 仅内存）。
 */
class AuthStore {
	user = $state<AuthUser | null>(null);
	accessToken = $state<string | null>(null);
	refreshToken = $state<string | null>(null);
	rememberMe = $state(false);
	isAuthenticated = $state(false);
	isLoading = $state(false);

	constructor() {
		this.restore();
	}

	private restore() {
		const persisted = readPersistedAuth();

		if (!persisted) return;

		this.user = persisted.user ?? null;
		this.accessToken = persisted.accessToken ?? null;
		this.isAuthenticated = Boolean(persisted.isAuthenticated && persisted.accessToken);
		this.rememberMe = Boolean(persisted.rememberMe);
		this.refreshToken = persisted.rememberMe ? (persisted.refreshToken ?? null) : null;
	}

	private persist() {
		if (typeof window === 'undefined') return;

		const state: PersistedAuthState = {
			user: this.user,
			accessToken: this.accessToken,
			isAuthenticated: this.isAuthenticated,
			...(this.rememberMe ? { rememberMe: true, refreshToken: this.refreshToken } : {})
		};

		localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify({ state, version: 0 }));
	}

	/** 真实登录：POST /api/auth/login（rememberMe 对应契约 v1.2 的长短会话分档） */
	login = async (username: string, password: string, rememberMe = false): Promise<void> => {
		this.isLoading = true;

		try {
			const res = await fetchApi<LoginResponse>('/auth/login', {
				method: 'POST',
				auth: false,
				body: { username: username.trim(), password, rememberMe }
			});

			this.user = res.user;
			this.accessToken = res.accessToken;
			this.refreshToken = res.refreshToken;
			this.rememberMe = rememberMe;
			this.isAuthenticated = true;
			this.isLoading = false;
			this.persist();

			// 登录成功后立即预取菜单缓存：路由守卫可同步判定权限
			void queryClient.prefetchQuery({
				queryKey: MENUS_QUERY_KEY,
				queryFn: fetchMenus,
				staleTime: 60_000
			});
		} catch (error) {
			this.isLoading = false;
			throw error;
		}
	};

	/** 演示快捷登录：POST /api/auth/demo-login（契约 v1.10.0） */
	demoLogin = async (kind: DemoLoginKind): Promise<AuthUser> => {
		this.isLoading = true;

		try {
			const res = await fetchApi<LoginResponse>('/auth/demo-login', {
				method: 'POST',
				auth: false,
				body: { kind }
			});

			this.user = res.user;
			this.accessToken = res.accessToken;
			this.refreshToken = res.refreshToken;
			this.rememberMe = false;
			this.isAuthenticated = true;
			this.isLoading = false;
			this.persist();

			void queryClient.prefetchQuery({
				queryKey: MENUS_QUERY_KEY,
				queryFn: fetchMenus,
				staleTime: 60_000
			});

			return res.user;
		} catch (error) {
			this.isLoading = false;
			throw error;
		}
	};

	/**
	 * 主动退出（与 React / Vue 端同构语义）：
	 * - 本地 clearSession 同步、立即执行，不被服务端撤销阻塞；
	 * - 撤销请求用已捕获的 token 尽力而为（5s 超时），失败只记日志不抛出；
	 * - allowRetry:false —— 退出是主动行为，禁止触发 401 自动刷新与整页跳登录。
	 */
	logout = async (): Promise<void> => {
		const { accessToken, refreshToken } = this;

		this.clearSession();

		if (accessToken) {
			try {
				await fetchApi('/auth/logout', {
					method: 'POST',
					allowRetry: false,
					signal: AbortSignal.timeout(5_000),
					headers: { Authorization: `Bearer ${accessToken}` },
					body: refreshToken ? { refreshToken } : {}
				});
			} catch (error) {
				if (error instanceof ApiClientError) {
					console.debug('[auth] logout 服务端响应错误（含 500），按本地退出处理', error);
				} else if (
					error instanceof TypeError ||
					(error instanceof DOMException &&
						(error.name === 'AbortError' || error.name === 'TimeoutError'))
				) {
					console.warn('[auth] logout 服务端撤销网络失败（不影响本地退出）', error);
				} else {
					console.error('[auth] logout 撤销流程意外异常（不影响本地退出）', error);
				}
			}
		}
	};

	setTokens = (tokens: { accessToken: string; refreshToken?: string | null }) => {
		this.accessToken = tokens.accessToken;

		if (tokens.refreshToken !== undefined) {
			this.refreshToken = tokens.refreshToken;
		}

		this.persist();
	};

	setUser = (user: AuthUser) => {
		this.user = user;
		this.persist();
	};

	/** 会话结束 / 切换账号时清空所有用户级缓存与列表单例，避免跨账号串数据 */
	clearUserScopedState = () => {
		queryClient.clear();
		tabsStore.resetTabs();
		usersListStore.reset();
		rolesListStore.reset();
		logsListStore.reset();
		postsListStore.reset();
		directoryListStore.reset();
		noticesListStore.reset();
		myNoticesListStore.reset();
	};

	clearSession = () => {
		this.user = null;
		this.accessToken = null;
		this.refreshToken = null;
		this.rememberMe = false;
		this.isAuthenticated = false;
		this.persist();
		this.clearUserScopedState();
	};

	resetAuth = () => {
		this.user = null;
		this.accessToken = null;
		this.refreshToken = null;
		this.rememberMe = false;
		this.isAuthenticated = false;
		this.persist();
		this.clearUserScopedState();
	};
}

export const authStore = new AuthStore();
/**
 * 绑定 auth-store 快照给 api-client（解耦：api-client 不直接依赖 store 单例实现）。
 */
export function bindAuthToApiClient() {
	bindAuthSnapshot({
		get accessToken() {
			return authStore.accessToken;
		},
		get refreshToken() {
			return authStore.refreshToken;
		},
		setTokens: (tokens) => authStore.setTokens(tokens),
		clearSession: () => authStore.clearSession()
	});
}

/** 会话是否有效：accessToken 存在即视为已登录（JWT 过期由 api-client 401 刷新兜底）。 */
export function isAuthenticated(): boolean {
	return Boolean(authStore.accessToken);
}
