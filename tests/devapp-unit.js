// ScoreAtlasDev next to the App Store app (2026-12-17): Run builds (Debug) are ScoreAtlasDev, Archive builds (Release)
// stay exactly the App Store app. Checks the files in the repository; the two Debug-only settings the owner sets in
// Xcode (app ID .dev, icon AppIconDev) live only in their Mac's copy of the project file (see native/README.md).
//   node tests/devapp-unit.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const IOS = path.join(ROOT, "native/ios");
const read = (p) => fs.readFileSync(path.join(IOS, p), "utf8");
const results = [];
const check = (name, ok, extra = "") => results.push(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !extra ? "" : `  (${extra})`}`);

// the project file's build configurations
const pbx = read("App/App.xcodeproj/project.pbxproj");
const configs = [...pbx.matchAll(/\/\* (Debug|Release) \*\/ = \{\s*isa = XCBuildConfiguration;([\s\S]*?)name = (Debug|Release);/g)]
  .map((m) => ({ name: m[3], body: m[2] }));
const rel = configs.filter((c) => c.name === "Release"), dbg = configs.filter((c) => c.name === "Debug");
check("the project has Debug and Release settings (project and app)", rel.length === 2 && dbg.length === 2, `${dbg.length}/${rel.length}`);
check("Release builds don't read debug.xcconfig", rel.every((c) => !/baseConfigurationReference/.test(c.body)));
check("Debug builds (Run) read debug.xcconfig", dbg.every((c) => /debug\.xcconfig/.test(c.body)));
const setting = (c, k) => { const m = c.body.match(new RegExp(`\\b${k} = "?([^";]*)"?;`)); return m ? m[1] : undefined; };
const relApp = rel.find((c) => setting(c, "PRODUCT_BUNDLE_IDENTIFIER"));
check("Release keeps the App Store app ID (no .dev)", relApp && !/\.dev$/.test(setting(relApp, "PRODUCT_BUNDLE_IDENTIFIER")), relApp && setting(relApp, "PRODUCT_BUNDLE_IDENTIFIER"));
check("Release keeps the App Store icon", relApp && setting(relApp, "ASSETCATALOG_COMPILER_APPICON_NAME") === "AppIcon");
check("Release builds don't turn on DEBUG", rel.every((c) => !/SWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG/.test(c.body)));

// the name on the Home Screen: Info.plist's $(…) filled in from each configuration's settings
const xc = Object.fromEntries(read("debug.xcconfig").split("\n").map((l) => l.replace(/\/\/.*/, "").trim()).filter((l) => l.includes("="))
  .map((l) => l.split("=").map((s) => s.trim())));
const plist = read("App/App/Info.plist");
const keyOf = (k) => { const m = plist.match(new RegExp(`<key>${k}</key>\\s*<string>([^<]*)</string>`)); return m ? m[1] : undefined; };
const expand = (v, vars) => v.replace(/\$\((\w+)\)/g, (_, k) => vars[k] ?? ""); // Xcode fills in a setting no configuration sets as nothing
check("an Archive build is named ScoreAtlas", expand(keyOf("CFBundleDisplayName"), {}) === "ScoreAtlas", expand(keyOf("CFBundleDisplayName"), {}));
check("a Run build is named ScoreAtlasDev", expand(keyOf("CFBundleDisplayName"), xc) === "ScoreAtlasDev", expand(keyOf("CFBundleDisplayName"), xc));
check("the app ID comes from the build setting", keyOf("CFBundleIdentifier") === "$(PRODUCT_BUNDLE_IDENTIFIER)");

// the icons
const set = (n) => JSON.parse(fs.readFileSync(path.join(IOS, `App/App/Assets.xcassets/${n}.appiconset/Contents.json`), "utf8"));
const png = (n, f) => { const b = fs.readFileSync(path.join(IOS, `App/App/Assets.xcassets/${n}.appiconset/${f}`)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), clear: b[25] > 3 }; };
const store = set("AppIcon"), dev = set("AppIconDev");
check("the App Store icon set holds only its own pictures: by day, dark, tinted", store.images.map((i) => i.filename).join() === "AppIcon-1024.png,AppIcon-dark-1024.png,AppIcon-tinted-1024.png");
check("...1024 pixels each, nothing see-through (the App Store refuses it)", store.images.every((i) => { const p = png("AppIcon", i.filename); return p.w === 1024 && p.h === 1024 && !p.clear; }));
check("the Dev icon set holds a 1024-pixel picture", dev.images.length === 1 && (({ w, h }) => w === 1024 && h === 1024)(png("AppIconDev", dev.images[0].filename)));

// Testing: only in a Run build whose app ID ends in .dev
const swift = read("App/App/SceneDelegate.swift");
const call = swift.indexOf("scoreAtlasTester(true)");
const before = swift.slice(0, call);
check("Testing is turned on only inside #if DEBUG", call > 0 && before.lastIndexOf("#if DEBUG") > before.lastIndexOf("#endif"));
check("…and only when the app ID ends in .dev", /bundleIdentifier\?\.hasSuffix\("\.dev"\) == true \{\s*$/.test(before.slice(before.lastIndexOf("#if DEBUG")).split("\n").slice(-2).join("\n")) || /hasSuffix\("\.dev"\)[^\n]*\{\s*\n\s*bridge\?\.webView\?\.evaluateJavaScript\("window\.scoreAtlasTester/.test(swift));
// its own updates: every use of DevUpdate is in Run builds with an app ID ending in .dev
const release = swift.replace(/#if DEBUG[\s\S]*?#endif/g, "");
check("updates by itself only in Run builds", /final class DevUpdate/.test(swift) && !/DevUpdate|dev\?|scoreAtlasDev|instanceDescriptor|CryptoKit/.test(release));
check("…and only when the app ID ends in .dev", /hasSuffix\("\.dev"\) == true \? DevUpdate\(\) : nil/.test(swift) && (swift.match(/DevUpdate\(/g) || []).length === 1);
check("the app knows which web app Xcode built in", JSON.parse(read("App/App/public/build.json")).cache === +fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").match(/page-turner-v(\d+)/)[1]);
const code = fs.readFileSync(path.join(ROOT, "app.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
check("the website never turns Testing on", !/scoreAtlasTester\(\s*(true)?\s*\)/.test(code));

console.log(results.join("\n"));
process.exit(results.some((r) => r.startsWith("FAIL")) ? 1 : 0);
