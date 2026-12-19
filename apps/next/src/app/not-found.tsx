import { NotFoundErrorPage } from "@/components/common/error-pages/not-found-error";
import { generateRouteMetadata } from "@/lib/server/route-metadata";

/** 未匹配路由标题（key 与 React 端 staticData / 404 路由同源）。 */
export const generateMetadata = () =>
  generateRouteMetadata("errors.notFound.title");

/** 未匹配路由的 404 兜底（等价 React 版根路由 notFoundComponent）。 */
export default function NotFound() {
  return <NotFoundErrorPage />;
}
