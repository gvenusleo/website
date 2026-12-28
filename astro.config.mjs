import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://liuyu.xin",
  output: "static",
  build: {
    format: "directory",
  },
});
