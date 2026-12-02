import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Los archivos del paciente (radiografías, escáneres) pueden pesar hasta 15 MB; por defecto una Server Action admite solo 1 MB.
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
};

export default nextConfig;
