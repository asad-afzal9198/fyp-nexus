// Next.js settings. turbopack.root keeps the dev server in this folder, even if another package-lock.json exists higher up.

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;