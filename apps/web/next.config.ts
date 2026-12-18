import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  // El navegador siempre llama a /api/... en el mismo dominio del frontend y
  // Next.js reenvía la petición a la API. Así la cookie de sesión es "first-party"
  // y no hay problemas de CORS ni de cookies entre dominios en producción.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
