/** @type {import('next').NextConfig} */
const nextConfig = {
  // 管理后台安全响应头：基础头直接生效，CSP 先 Report-Only（HeroUI / 主题内联脚本
  // 需要 'unsafe-inline'，避免首次上线就阻断页面）。
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      {
        key: "Content-Security-Policy-Report-Only",
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https:",
          "font-src 'self' data:",
          "connect-src 'self' https://*.supabase.co",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "object-src 'none'",
        ].join("; "),
      },
    ];

    return [{ source: "/(.*)", headers: securityHeaders }];
  },
  // 显式固定 Turbopack root 为本应用目录：仓库为「无 workspace 的多独立
  // 应用」结构（AGENTS §3），自动推断依赖 lockfile 查找，仓库根一旦出现
  // pnpm-lock.yaml（如误跑 pnpm install 的本地残留）就会误判，把模块解析
  // 与文件监视范围扩大到整个仓库。apps/next 内无越出本目录的文件引用。
  turbopack: {
    root: import.meta.dirname,
  },
  images: {
    remotePatterns: [new URL("https://cbqzqhiqjasshpmunpmo.supabase.co/**")],
    unoptimized: true, // 禁用 Vercel 图片优化
  },
};

export default nextConfig;
