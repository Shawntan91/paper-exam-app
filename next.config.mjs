/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse', 'mammoth', 'katex', 'better-sqlite3'],
  },
  async redirects() {
    return [
      {
        source: '/weekly',
        destination: '/report',
        permanent: true,
      },
      {
        source: '/wrong',
        destination: '/mistakes',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
