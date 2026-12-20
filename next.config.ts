import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";
const config: NextConfig = {
  webpack(config, { isServer, webpack }) {
    if (isServer) {
      // Limit the WHATWG URL adapter to the pinned library's redirect builders.
      // All other imports keep the native Node URL module.
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(
        /^url$/,
        (resource: { contextInfo: { issuer?: string }; request: string }) => {
          const issuer = resource.contextInfo.issuer?.replaceAll("\\", "/");
          if (issuer?.endsWith("/@node-oauth/oauth2-server/lib/handlers/authorize-handler.js") ||
              issuer?.endsWith("/@node-oauth/oauth2-server/lib/response-types/code-response-type.js")) {
            resource.request = join(process.cwd(), "lib/auth/oauth-redirect.ts");
          }
        },
      ));
      // Embed the pinned classic script in the runner bundle. Serverless
      // deployments need no node_modules filesystem access at request time.
      config.plugins.push(new webpack.DefinePlugin({
        __ARAB_THREE_R128_BASE64__: JSON.stringify(
          readFileSync(join(process.cwd(), "node_modules/three/build/three.min.js"), "base64"),
        ),
      }));
    }
    return config;
  },
  devIndicators: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        // The isolated shell sends its own, stricter headers and allows one parent.
        source: "/:path((?!(?:preview-runner|project-thumbnail)$).*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Content-Security-Policy",
            value:
              "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
          },
        ],
      },
    ];
  },
};
export default config;
