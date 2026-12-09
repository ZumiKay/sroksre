/** @type {import('next').NextConfig} */
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const nextConfig = {
  outputFileTracingRoot: __dirname,
  // Enable browser source maps in production builds (replaces webpack devtool config)
  productionBrowserSourceMaps: false,
  // Turbopack is the default bundler in Next.js 16; no extra config needed
  turbopack: {},
  allowedDevOrigins: ["82cc-116-212-131-218.ngrok-free.app"],
  // Security headers for every response. No Content-Security-Policy yet: it
  // needs testing with PayPal, Turnstile and the image hosts before it's added.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Don't let other sites put this site in a frame (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          // Browsers must use the declared content type.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Send only the origin to other sites, never full URLs with query strings.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Features this site never uses.
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
          // HTTPS only for two years (ignored on plain-http localhost).
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000",
          },
        ],
      },
    ];
  },
  compiler: {
    // Production builds: strip console.log/info/warn/debug so internal data
    // never shows in the browser console or server logs. console.error stays
    // so real failures are still logged on the server.
    removeConsole:
      process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },

  images: {
    qualities: [50, 75, 80, 85, 90, 100],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "jrkeurxhiddg4zho.public.blob.vercel-storage.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "3000",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "8000",
        pathname: "/**",
      },
    ],
  },
  // webpack config is only used when running `next dev --webpack` or `next build --webpack`
  // Turbopack is now the default bundler in Next.js 16
  webpack: (config, options) => {
    if (options.dev) {
      // Avoid flaky filesystem cache writes in development (ENOENT on pack rename).
      config.cache = {
        type: "memory",
      };
    }

    // Handle node: protocol imports (fixes UnhandledSchemeError for node:crypto)
    config.resolve = config.resolve || {};
    config.resolve.fallback = config.resolve.fallback || {};

    if (!options.isServer) {
      // For client-side bundles, provide fallbacks for Node.js built-ins
      config.resolve.fallback = {
        ...config.resolve.fallback,
        crypto: false,
        stream: false,
        buffer: false,
        util: false,
        fs: false,
        path: false,
        os: false,
      };
    }

    return config;
  },
};

export default nextConfig;
