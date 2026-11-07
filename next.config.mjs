/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['pdf-parse', 'mammoth', 'katex'],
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