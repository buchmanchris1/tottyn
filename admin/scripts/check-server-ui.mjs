// Optional browser tools live outside the application dependency tree.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url);
const tools = process.env.BROWSER_TOOLS
  ? createRequire(resolve(process.env.BROWSER_TOOLS, "package.json"))
  : req;
const { build } = tools("esbuild");
const { chromium } = tools("playwright-core");
const { default: binary } = await import(
  pathToFileURL(tools.resolve("@sparticuz/chromium")).href
);
const css = await req("postcss")([req("@tailwindcss/postcss")()]).process(
  fs.readFileSync("src/app/globals.css", "utf8"),
  { from: "src/app/globals.css" },
);
const bundle = await build({
  stdin: {
    contents:
      'import {createRoot} from "react-dom/client";import Preview from "./src/components/includes/server-bmailer";import Tests from "./src/components/includes/developer/mail-infrastructure/server-tests";createRoot(document.querySelector("main")).render(location.hash?<Tests server={{name:"Sample",id:"demo",revision:1,origin:"https://example.invalid"}}/>:<Preview/>)',
    loader: "tsx",
    resolveDir: process.cwd(),
  },
  bundle: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  loader: { ".module.css": "local-css" },
  outfile: "out.js",
  write: false,
});
const browser = await chromium.launch({
  args: binary.args,
  executablePath: await binary.executablePath(),
});
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    p.setDefaultTimeout(15000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    let submitted = 0,
      mode = 0;
    await p.route("**/*", async (r) => {
      const u = new URL(r.request().url());
      if (u.origin !== "https://demo.invalid") return r.abort();
      if (u.pathname === "/")
        return r.fulfill({
          contentType: "text/html",
          body: '<main class="p-6"></main>',
        });
      if (u.pathname.endsWith("/tests")) {
        if (r.request().method() === "POST") {
          submitted++;
          return r.fulfill({ json: { providerId: "fixture" } });
        }
        return r.fulfill({
          json: {
            scopes: [
              {
                id: "fixture",
                name: "Demo",
                from: "sender@example.invalid",
                to: "receiver@example.invalid",
                fingerprint: "fixture",
              },
            ],
            history: submitted
              ? [
                  {
                    state: "delivered",
                    providerId: "fixture",
                    acceptedAt: "2026-12-01",
                    createdAt: "2026-12-01",
                    id: "attempt",
                    events: [],
                  },
                ]
              : [],
            blocked: null,
          },
        });
      }
      if (!u.pathname.endsWith("/bmailers/server")) return r.abort();
      if (!mode) {
        await new Promise((f) => setTimeout(f, 500));
        return r.fulfill({ status: 503 });
      }
      return r.fulfill({
        json: {
          quota: {
            serverCount: mode === 1 ? 0 : 1,
            available: mode === 1 ? 0 : 1,
            limit: mode === 1 ? 0 : 1000,
            used: mode === 1 ? 0 : 100,
            reserved: mode === 1 ? 0 : 10,
          },
          campaign: {
            phase: "paused",
            sent: 5,
            failed: 1,
            remaining: 4,
            needsReview: 1,
          },
        },
      });
    });
    async function mount(hash = "") {
      await p.goto("https://demo.invalid/" + hash);
      await p.evaluate(
        () => (window.process = { env: { NODE_ENV: "production" } }),
      );
      await p.addStyleTag({ content: css.css });
      for (const f of bundle.outputFiles)
        if (f.path.endsWith("css")) await p.addStyleTag({ content: f.text });
        else await p.addScriptTag({ content: f.text });
    }
    await mount();
    await p.getByRole("status", { name: "Loading Server BMailer" }).waitFor();
    await p.getByText("Server BMailer is unavailable").waitFor();
    mode = 1;
    await p.getByText("Retry").click();
    await p.getByText("Not configured").waitFor();
    mode = 2;
    await mount();
    await p.getByText("890 remaining").waitFor();
    await p.getByText("60%", { exact: true }).waitFor();
    assert.equal(await p.locator("button:disabled").count(), 2);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.goto("about:blank");
    await mount("#tests");
    await p.getByText("Test message", { exact: true }).click();
    await p.getByText("Ready for authorized test").waitFor();
    await p.getByRole("combobox").click();
    await p.getByRole("option").first().click();
    await p.getByText("Review test").click();
    assert.equal(submitted, 0);
    await p.getByText("Send test", { exact: true }).click();
    await p.getByText(/Delivered to destination/).waitFor();
    assert.equal(submitted, 1);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    await p.close();
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
