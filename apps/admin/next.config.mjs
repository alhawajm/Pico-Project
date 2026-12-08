/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@wathiqa/i18n", "@wathiqa/shared-types"],
  async rewrites() {
    return process.env.API_BASE_URL
      ? [{ source: "/v1/:path*", destination: `${process.env.API_BASE_URL.replace(/\/$/, "")}/v1/:path*` }]
      : [];
  }
};

export default nextConfig;
