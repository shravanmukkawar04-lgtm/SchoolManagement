import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', 'bcryptjs', '@electric-sql/pglite'],
};

export default nextConfig;
