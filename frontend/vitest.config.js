import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    environmentOptions: {
      jsdom: {
        url: "http://localhost/",
      },
    },
    include: ["tests/**/*.test.js"],
    setupFiles: ["./tests/setup.js"],
    clearMocks: true,
    restoreMocks: true,
  },
});
