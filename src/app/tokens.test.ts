import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const block = (selector: string) =>
  Object.fromEntries(
    [...css.slice(css.indexOf(`${selector} {`)).split("}")[0].matchAll(/--([\w-]+): (#\w{6})/g)].map((m) => [m[1], m[2]]),
  );
const light = block(":root");
const themes = { light, dark: { ...light, ...block(".dark") } };

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test.each(Object.entries(themes))("%s theme meets WCAG AA", (_, t) => {
  for (const [text, on] of [
    ["ink", "paper"], ["ink", "wash"], ["quiet", "paper"], ["action", "paper"], ["action", "wash"],
    ["on-action", "action"], ["chalk", "board"], ["chalk-quiet", "board"], ["thought", "board"], ["paper", "ink"],
    ["ink", "page"], ["quiet", "page"], ["on-thought", "thought"],
  ])
    expect(contrast(t[text], t[on]), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t.line, t.paper), "line on paper").toBeGreaterThanOrEqual(3);
});

test("no screen uses a type size or colour outside the scale", () => {
  const files = ["src/app", "src/components"].flatMap((dir) =>
    readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => `${dir}/${f}`),
  );
  expect(files.length).toBeGreaterThan(5);
  for (const file of files)
    expect(readFileSync(file, "utf8").match(/\b(text|bg|border)-\[[^\]]+\]|shadow-|bg-gradient/g), file).toBeNull();
});
