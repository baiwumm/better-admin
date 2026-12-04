import { createMDX } from 'fumadocs-mdx/next';

/**
 * 静态导出：文档站以腾讯云 EdgeOne Makers 静态导出部署（同 react-okr-tree 站模式），
 * 没有服务端运行时。代价与替代方案：
 * - fumadocs 原生 /api/search 服务端搜索不可用 → route 改 `staticGET` + `force-static`，
 *   构建期把索引固化为 out/api/search 静态文件，前端 RootProvider 用 staticClient 拉取；
 * - OG 图改为 `public/og-image.png` 静态文件，避免静态托管把无扩展名产物识别成 octet-stream；
 * - 图片优化没有服务端 → unoptimized。
 */
/** @type {import('next').NextConfig} */
const config = {
  // 显式固定 Turbopack root 为本应用目录：仓库为「无 workspace 的多独立
  // 应用」结构（AGENTS §3），自动推断依赖 lockfile 查找，仓库根一旦出现
  // pnpm-lock.yaml（如误跑 pnpm install 的本地残留）就会误判，把模块解析
  // 与文件监视范围扩大到整个仓库。apps/website 内无越出本目录的文件引用。
  turbopack: {
    root: import.meta.dirname,
  },
  output: 'export',
  trailingSlash: true,
  reactStrictMode: true,
  images: { unoptimized: true },
};

export default createMDX()(config);
