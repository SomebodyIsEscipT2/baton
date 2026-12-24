import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        // The real Worker, in workerd, against a throwaway local D1 database.
        plugins: [
          cloudflareTest({
            wrangler: { configPath: "./wrangler.toml" },
            miniflare: { bindings: { SECRET: "test-only-secret-0123456789" } },
          }),
        ],
        test: { name: "worker", include: ["test/*.test.ts"], exclude: ["test/page-script.test.ts"], setupFiles: ["./test/setup.ts"] },
      },
      {
        // The page's own script, in Node with a small stand-in for the browser.
        test: { name: "page", include: ["test/page-script.test.ts"], environment: "node" },
      },
    ],
  },
});
