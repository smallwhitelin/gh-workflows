// 浏览器烟雾测试：打开页面，收集报错 / 失败请求 / 页面状态
// 由 .github/workflows/smoke.yml 调用，全部参数走环境变量

import { chromium } from "playwright";

const PORT = process.env.PORT || "8080";
const PATH = process.env.PAGE_PATH || "/";
const WAIT = Number(process.env.WAIT_MS || 12000);
const EXPECT = (process.env.EXPECT || "").trim();
const FAIL_CONSOLE = String(process.env.FAIL_CONSOLE || "true").toLowerCase() === "true";
const IGNORE = (process.env.IGNORE_CONSOLE || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const URL = `http://127.0.0.1:${PORT}${PATH}`;
const errors = [];
const failed = [];

const isIgnored = (text) => IGNORE.some((k) => text.includes(k));

const browser = await chromium.launch({
  args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--no-sandbox"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

page.on("pageerror", (e) => errors.push("PAGEERROR: " + e.message));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const t = m.text();
  if (!isIgnored(t)) errors.push("CONSOLE: " + t.slice(0, 300));
});
page.on("requestfailed", (r) => {
  failed.push(r.url() + " :: " + ((r.failure() || {}).errorText || "unknown"));
});
page.on("response", (r) => {
  if (r.status() >= 400) failed.push("HTTP" + r.status() + " " + r.url());
});

let gotoError = null;
try {
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 45000 });
} catch (e) {
  gotoError = e.message;
}

if (!gotoError) await page.waitForTimeout(WAIT);

const state = gotoError
  ? { opened: false }
  : await page.evaluate((expect) => ({
      opened: true,
      title: document.title,
      bodyText: (document.body && document.body.innerText || "").slice(0, 400),
      hasExpect: expect ? !!document.querySelector(expect) : true,
      canvas: (() => {
        const c = document.querySelector("canvas");
        return c ? c.width + "x" + c.height : null;
      })(),
    }), EXPECT);

console.log("=== 页面 ===");
console.log(URL);
console.log(JSON.stringify(state, null, 1));

const hard = [];
if (gotoError) hard.push("打不开页面: " + gotoError);
if (state.opened && EXPECT && !state.hasExpect) hard.push(`找不到元素 ${EXPECT}`);
if (failed.length) hard.push(`有 ${failed.length} 个请求失败`);

console.log("=== 报错 ===");
console.log(errors.length ? errors.join("\n") : "(无)");
console.log("=== 失败请求 ===");
console.log(failed.length ? failed.join("\n") : "(无)");

// 纯报错是否致命，由 input 决定
if (FAIL_CONSOLE && errors.length) hard.push(`有 ${errors.length} 条控制台报错`);

if (hard.length) {
  try {
    await page.screenshot({ path: "/tmp/smoke-fail.png", timeout: 60000 });
  } catch {}
  console.log("\n=== 失败原因 ===");
  console.log(hard.join("\n"));
  await browser.close();
  process.exit(1);
}

console.log("\n全部通过");
await browser.close();
