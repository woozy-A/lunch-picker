import { cp, mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { defineConfig, transformWithEsbuild } from "vite";
import react from "@vitejs/plugin-react";

function copyRuntimeImages() {
  return {
    name: "copy-runtime-images",
    async writeBundle() {
      const menus = JSON.parse(await readFile(resolve("src/data/menus.json"), "utf8"));
      await cp(resolve("node_modules/@fontsource/noto-serif-kr/LICENSE"), resolve("dist/assets/noto-serif-kr-LICENSE.txt"));
      const imagePaths = new Set(["assets/lunch-spread.png"]);

      menus.forEach((menu) => {
        const entries = [...(Array.isArray(menu.imageUrls) ? menu.imageUrls : []), menu.imageUrl];
        entries.forEach((entry) => {
          const url = typeof entry === "string" ? entry : entry?.url || entry?.imageUrl || entry?.localUrl;
          const normalizedPath = url?.replace(/^\.\//, "");
          if (
            normalizedPath?.startsWith("assets/menu/")
            || normalizedPath?.startsWith("assets/menu-cache/")
            || normalizedPath?.startsWith("assets/menu-reviewed/")
          ) {
            imagePaths.add(normalizedPath);
          }
        });
      });

      await Promise.all(
        [...imagePaths].map(async (imagePath) => {
          const target = resolve("dist", imagePath);
          await mkdir(dirname(target), { recursive: true });
          await cp(resolve(imagePath), target, { force: true });
        }),
      );
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [
    {
      name: "google-site-verification",
      apply: "build",
      transformIndexHtml() {
        const token = process.env.GOOGLE_SITE_VERIFICATION?.trim();
        if (!token) return;
        if (!/^[\w-]+$/.test(token)) throw new Error("Use only the Google verification tag's content value.");
        return [{ tag: "meta", attrs: { name: "google-site-verification", content: token }, injectTo: "head" }];
      },
    },
    {
      name: "legacy-jsx-loader",
      enforce: "pre",
      async transform(code, id) {
        if (!id.includes("/src/") || !id.endsWith(".js")) return null;

        return transformWithEsbuild(code, id, {
          loader: "jsx",
          jsx: "automatic",
        });
      },
    },
    react({
      include: /\.[jt]sx?$/,
    }),
    copyRuntimeImages(),
  ],
  optimizeDeps: {
    esbuildOptions: {
      loader: {
        ".js": "jsx",
      },
    },
  },
  build: {
    outDir: "dist",
  },
});
