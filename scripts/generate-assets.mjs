/**
 * Renders brand assets (Open Graph images, PNG icons) with headless Chromium.
 * Requires Playwright with Chromium available: `node scripts/generate-assets.mjs`
 * Outputs are committed, so this only needs to run when the brand changes.
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = path.resolve(import.meta.dirname, "..");
const fontDir = path.join(ROOT, "node_modules/@fontsource-variable/rubik/files");
const font = (f) => `data:font/woff2;base64,${readFileSync(path.join(fontDir, f)).toString("base64")}`;

const css = `
@font-face{font-family:Rubik;src:url(${font("rubik-hebrew-wght-normal.woff2")}) format("woff2");font-weight:300 900;unicode-range:U+0590-05FF,U+200C-2010,U+20AA,U+25CC,U+FB1D-FB4F}
@font-face{font-family:Rubik;src:url(${font("rubik-latin-wght-normal.woff2")}) format("woff2");font-weight:300 900}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;font-family:Rubik;background:#0b0e14;color:#f2f5ec;overflow:hidden;position:relative}
.glow{position:absolute;inset:-200px -100px auto;height:600px;background:radial-gradient(600px 300px at 50% 40%,rgba(200,255,46,.18),transparent 70%)}
.wrap{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px}
.mark{display:flex;align-items:flex-start;font-weight:900;font-size:190px;line-height:.9;letter-spacing:-4px;direction:rtl}
.ball{width:.36em;height:.36em;border-radius:50%;background:#c8ff2e;box-shadow:0 0 50px #c8ff2e;margin-inline-start:.2em;margin-top:.02em;position:relative}
.ball:before{content:"";position:absolute;top:28%;left:118%;height:.07em;width:.14em;border-radius:9px;background:rgba(200,255,46,.6)}
.ball:after{content:"";position:absolute;top:60%;left:114%;height:.05em;width:.09em;border-radius:9px;background:rgba(200,255,46,.35)}
.tag{font-size:52px;font-weight:600;color:#a3acbd;direction:rtl}
.tag b{color:#f2f5ec}
.bar{position:relative;width:760px;height:70px;direction:ltr}
.track{position:absolute;top:34px;left:0;right:0;height:14px;border-radius:7px;background:#1b2230;overflow:hidden;display:flex}
.z{height:100%}
.ans{position:absolute;left:378px;top:24px;width:4px;height:34px;border-radius:2px;background:#f2f5ec}
.you{position:absolute;top:30px;width:22px;height:22px;border-radius:50%;border:4px solid #0b0e14}
.lbl{position:absolute;top:58px;font-size:22px;color:#6f7a8e;transform:translateX(-50%)}
.pill{display:inline-block;background:#c8ff2e;color:#0b0e14;border-radius:999px;padding:10px 28px;font-size:34px;font-weight:800;direction:rtl}
.score{font-size:120px;font-weight:900;letter-spacing:-2px}
.emoji{font-size:64px;letter-spacing:12px}
`;

const bar = (pos, color) => `
<div class="bar">
  <div class="track">
    <div class="z" style="width:21%;background:rgba(255,84,112,.25)"></div>
    <div class="z" style="width:15%;background:rgba(255,181,71,.45)"></div>
    <div class="z" style="width:12%;background:rgba(76,201,240,.5)"></div>
    <div class="z" style="width:4%;background:#c8ff2e"></div>
    <div class="z" style="width:12%;background:rgba(76,201,240,.5)"></div>
    <div class="z" style="width:15%;background:rgba(255,181,71,.45)"></div>
    <div class="z" style="width:21%;background:rgba(255,84,112,.25)"></div>
  </div>
  <div class="ans"></div>
  <div class="you" style="left:${pos}px;background:${color}"></div>
  <span class="lbl" style="left:160px">÷10</span><span class="lbl" style="left:270px">÷2</span>
  <span class="lbl" style="left:490px">×2</span><span class="lbl" style="left:600px">×10</span>
</div>`;

const mark = `<div class="mark"><span>זרוקל</span><span class="ball"></span></div>`;

const pages = {
  "src/app/opengraph-image.png": `${mark}<div class="tag">אין לך מושג? <b>זרוק מספר.</b></div>${bar(452, "#4cc9f0")}`,
  "src/app/daily/opengraph-image.png": `<div class="pill">הזריקה היומית</div>${mark}<div class="tag">5 שאלות. אותן שאלות לכולם. <b>עד 500 נקודות.</b></div>`,
  "src/app/friend/opengraph-image.png": `<div class="pill">זרוק על חבר 🥊</div>${mark}<div class="tag">אותן 5 שאלות. <b>מי מתקרב יותר?</b></div>`,
  "src/app/c/[set]/opengraph-image.png": `<div class="pill">קיבלת אתגר 🥊</div>${mark}<div class="tag">מישהו זרק מספרים. <b>תעקוף אותו?</b></div>`,
  "src/app/q/[id]/opengraph-image.png": `${mark}<div class="tag">יש לך מושג? <b>זרוק מספר ותראה כמה רחוק היית.</b></div>${bar(330, "#ffb547")}`,
};

const icon = readFileSync(path.join(ROOT, "src/app/icon.svg"), "utf8");

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const [out, body] of Object.entries(pages)) {
  await page.setContent(`<!doctype html><html lang="he"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="glow"></div><div class="wrap">${body}</div></body></html>`);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(path.join(ROOT, out), await page.screenshot({ type: "png" }));
  console.log("wrote", out);
}
for (const [out, size] of [["src/app/apple-icon.png", 180], ["public/icon-192.png", 192], ["public/icon-512.png", 512]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#0b0e14">${icon.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  writeFileSync(path.join(ROOT, out), await page.screenshot({ type: "png", omitBackground: false }));
  console.log("wrote", out);
}
await browser.close();
