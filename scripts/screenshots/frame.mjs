/**
 * Turns plain app screenshots into store images: each one inside a drawn phone
 * or tablet, under a headline, at the exact size the store asks for.
 *
 *   node scripts/screenshots/frame.mjs <preset> <screenshots dir> <output dir>
 *   node scripts/screenshots/frame.mjs feature-graphic <screenshots dir> <output dir>
 *
 * The screenshots are the ones tour.yaml takes. Headlines, and the order the
 * images go in, are in captions.json. Chrome draws the pages, so it has to be
 * installed; set CHROME_PATH if it isn't in the usual place.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * `canvas` is the finished image. `screen` is how wide the app's screen is
 * drawn on it, and `top` where the device starts. The rest is the device: its
 * bezel and corner as a share of the screen's width, and its front camera.
 */
const PRESETS = {
  "iphone-6.9": { canvas: [1320, 2868], screen: 950, top: 610, bezel: 0.026, corner: 0.14, camera: "island" },
  "iphone-6.3": { canvas: [1206, 2622], screen: 868, top: 558, bezel: 0.026, corner: 0.14, camera: "island" },
  "ipad-13": { canvas: [2064, 2752], screen: 1440, top: 590, bezel: 0.032, corner: 0.022, camera: null },
  "play-phone": { canvas: [1080, 1920], screen: 800, top: 440, bezel: 0.024, corner: 0.085, camera: "hole" },
  "play-tablet": { canvas: [1440, 2560], screen: 1130, top: 520, bezel: 0.034, corner: 0.03, camera: null },
};

const [preset, input, output] = process.argv.slice(2);
if (!output || (preset !== "feature-graphic" && !PRESETS[preset])) {
  console.error(
    `Usage: frame.mjs <${[...Object.keys(PRESETS), "feature-graphic"].join("|")}> <screenshots dir> <output dir>`
  );
  process.exit(1);
}

const findChrome = () => {
  const found = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ].find((candidate) => candidate && fs.existsSync(candidate));
  if (!found) {
    console.error("Chrome was not found. Install it, or set CHROME_PATH.");
    process.exit(1);
  }
  return found;
};

const url = (file) => pathToFileURL(path.resolve(file)).href;
const escapeHtml = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const page = (width, height, css, body) => `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Inter; font-weight: 100 900; src: url("${url(path.join(here, "font/inter.woff2"))}"); }
  * { box-sizing: border-box; margin: 0; }
  html, body { width: ${width}px; height: ${height}px; overflow: hidden; }
  body {
    position: relative; font-family: Inter, sans-serif; color: #fff;
    /* The app icon's own colours, darkened so white text reads on them. */
    background:
      radial-gradient(120% 60% at 85% 0%, #12a87a 0%, transparent 65%),
      linear-gradient(200deg, #0c8a74 0%, #0b6377 55%, #0c3f63 100%);
  }
  .device { position: absolute; background: #0b0f17; }
  .device::before { content: ""; position: absolute; inset: 0; border-radius: inherit; border: var(--edge) solid #3b4454; }
  .screen { position: absolute; overflow: hidden; background: #fff; }
  .screen img { display: block; width: 100%; }
  .camera { position: absolute; left: 50%; transform: translateX(-50%); background: #000; border-radius: 999px; }
  ${css}
</style>${body}`;

/** A drawn device around one screenshot, `width` being that of its screen. */
const device = (image, { width, bezel, corner, camera }, style) => {
  const rim = Math.round(width * bezel);
  const radius = Math.round(width * corner);
  // Measured on the devices themselves, as a share of the screen's width.
  const cameras = {
    island: { width: 0.284, height: 0.084, top: 0.032 },
    hole: { width: 0.036, height: 0.036, top: 0.012 },
  };
  const spot = cameras[camera];
  const cameraHtml = spot
    ? `<div class="camera" style="width:${width * spot.width}px;height:${width * spot.height}px;top:${width * spot.top}px"></div>`
    : "";
  return `<div class="device" style="--edge:${Math.max(2, Math.round(width * 0.004))}px;width:${width + rim * 2}px;padding:${rim}px;border-radius:${radius + rim}px;box-shadow:0 ${width * 0.04}px ${width * 0.1}px rgba(3,20,34,.5);${style}">
    <div class="screen" style="position:relative;border-radius:${radius}px"><img src="${url(image)}">${cameraHtml}</div>
  </div>`;
};

const work = fs.mkdtempSync(path.join(os.tmpdir(), "store-images-"));
const chrome = findChrome();

/** PNG header: width, height and colour type (2 is RGB, 6 has transparency). */
const inspect = (file) => {
  const header = fs.readFileSync(file).subarray(0, 26);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20), colour: header[25] };
};

const draw = (name, width, height, html) => {
  const source = path.join(work, `${name}.html`);
  const target = path.resolve(output, `${name}.png`);
  fs.writeFileSync(source, html);
  fs.rmSync(target, { force: true });
  spawnSync(
    chrome,
    [
      "--headless=new",
      `--user-data-dir=${path.join(work, "profile")}`,
      "--no-first-run",
      "--hide-scrollbars",
      "--allow-file-access-from-files",
      "--force-device-scale-factor=1",
      `--window-size=${width},${height}`,
      `--screenshot=${target}`,
      url(source),
    ],
    { stdio: "ignore", timeout: 60000 }
  );
  if (!fs.existsSync(target)) {
    throw new Error(`Chrome did not draw ${name}.png`);
  }
  // The stores refuse an image that is a pixel off, or has transparency.
  const made = inspect(target);
  if (made.width !== width || made.height !== height || made.colour !== 2) {
    throw new Error(`${name}.png came out wrong: ${JSON.stringify(made)}, wanted ${width}x${height} RGB`);
  }
  console.log(`${target} ${width}x${height}`);
};

const screenshot = (name) => {
  const file = path.join(input, `${name}.png`);
  if (!fs.existsSync(file)) {
    throw new Error(`Missing screenshot ${file}`);
  }
  return file;
};

const { images, feature } = JSON.parse(fs.readFileSync(path.join(here, "captions.json"), "utf8"));
fs.mkdirSync(output, { recursive: true });

try {
  if (preset === "feature-graphic") {
    // Google Play's banner. Its edges can be cropped, so nothing sits on them.
    const [width, height] = [1024, 500];
    const look = { ...PRESETS["play-phone"], width: 250 };
    draw(
      preset,
      width,
      height,
      page(
        width,
        height,
        `.text { position: absolute; left: 64px; top: 0; bottom: 0; width: 500px; display: flex; flex-direction: column; justify-content: center; }
         .text img { width: 92px; border-radius: 22px; margin-bottom: 24px; box-shadow: 0 10px 24px rgba(3,20,34,.35); }
         h1 { font-size: 50px; line-height: 1.08; font-weight: 800; letter-spacing: -.025em; }
         p { margin-top: 16px; font-size: 23px; line-height: 1.35; font-weight: 500; color: #d5f5ea; }`,
        `<div class="text"><img src="${url(path.join(here, "../../assets/icon.png"))}"><h1>${escapeHtml(feature.title)}</h1><p>${escapeHtml(feature.text)}</p></div>` +
          device(screenshot(feature.screenshots[1]), look, "right:42px;top:118px;transform:rotate(7deg)") +
          device(screenshot(feature.screenshots[0]), look, "right:236px;top:58px;transform:rotate(-5deg)")
      )
    );
  } else {
    const look = PRESETS[preset];
    const [width, height] = look.canvas;
    const rim = Math.round(look.screen * look.bezel);
    images.forEach(({ screenshot: name, title, text }, index) => {
      draw(
        `${String(index + 1).padStart(2, "0")}-${name.replace(/^\d+-/, "")}`,
        width,
        height,
        page(
          width,
          height,
          `.text { position: absolute; left: 6%; right: 6%; top: 0; height: ${look.top}px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
           h1 { font-size: ${look.top * 0.17}px; line-height: 1.1; font-weight: 800; letter-spacing: -.03em; text-wrap: balance; }
           p { margin-top: ${look.top * 0.045}px; font-size: ${look.top * 0.077}px; line-height: 1.35; font-weight: 500; color: #d5f5ea; text-wrap: balance; }`,
          `<div class="text"><h1>${escapeHtml(title)}</h1><p>${escapeHtml(text)}</p></div>` +
            device(
              screenshot(name),
              { ...look, width: look.screen },
              `top:${look.top}px;left:${(width - look.screen) / 2 - rim}px`
            )
        )
      );
    });
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
