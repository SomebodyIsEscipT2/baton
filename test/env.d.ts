declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import("../src/index");
  }
  interface Env {
    DB: D1Database;
    SECRET: string;
  }
}

declare module "*.sql?raw" {
  const sql: string;
  export default sql;
}

declare module "node:vm" {
  export function runInNewContext(code: string, context: Record<string, unknown>): unknown;
}
