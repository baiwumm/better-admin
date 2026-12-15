import { redirect } from '@sveltejs/kit';

/** 未匹配路由（catch-all）→ 跳转独立全屏 /404 页（与 React NotFoundRedirect 一致） */
export function load() {
	throw redirect(307, '/404');
}
