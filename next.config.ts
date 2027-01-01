import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": ["./docs/referans/sigorta-excel-sablonu.xlsx", "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans*.ttf"],
    "/api/pdf-worker": ["./node_modules/pdfjs-dist/build/pdf.worker.min.mjs"],
  },
  serverExternalPackages: ["@prisma/client", "exceljs", "pdf-lib", "nodemailer", "pngjs"],
  experimental: {
    serverActions: { bodySizeLimit: "65mb" },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
