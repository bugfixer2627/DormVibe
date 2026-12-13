import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => ({
  base: mode === "demo" ? "./" : "/",
  build: { outDir: mode === "demo" ? "dist-demo" : "dist" },
  plugins: [react()],
  resolve: {
    alias: [
      ...(mode === "demo" ? [
        { find: /^@\/App$/, replacement: path.resolve(__dirname, "src/app/DemoApp.tsx") },
        { find: /^@\/shared\/workspaceDefault$/, replacement: path.resolve(__dirname, "src/features/demo/workspaceDemoDefault.ts") },
      ] : []),
      { find: "@", replacement: path.resolve(__dirname, "src") },
      { find: "lucide-react", replacement: path.resolve(__dirname, "src/vendor/lucide-react") },
    ],
  },
  server: { port: 5173 },
  test: {
    environment: "node",
    globals: false,
    // Playwright e2e specs live under e2e/ and need a real browser runner.
    exclude: [...configDefaults.exclude, "dist/**", "e2e/**"],
  },
}));
