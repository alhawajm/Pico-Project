/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@wathiqa/i18n", "@wathiqa/shared-types", "@wathiqa/ui-tokens"],
  async rewrites() {
    return process.env.API_BASE_URL
      ? [{ source: "/v1/:path*", destination: `${process.env.API_BASE_URL.replace(/\/$/, "")}/v1/:path*` }]
      : [];
  },
  async headers() {
    return process.env.SHOWCASE_ENABLED === "1"
      ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] }]
      : [];
  }
};

export default nextConfig;
