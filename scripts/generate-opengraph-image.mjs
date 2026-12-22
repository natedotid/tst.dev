// Renders public/opengraph-image.png (1200×630): the static OG/Twitter card
// image. Referenced via openGraph.images in app/layout.tsx (kept in public/
// rather than app/ so Next's opengraph-image file convention doesn't take
// over the emitted meta tags). A static image file is used instead of an
// opengraph-image.tsx route because the CloudFront viewer-request function
// rewrites extensionless URLs to /index.html, which would 404 the generated
// route.
// Re-run after changing the design: node scripts/generate-opengraph-image.mjs
import { readFile, writeFile } from "fs/promises";
import { createElement } from "react";
// Node ESM needs the explicit extension; Next-compiled files use "next/og".
import { ImageResponse } from "next/og.js";
import { logoSvg } from "./brand-mark.mjs";

const root = new URL("..", import.meta.url);
const [mono400, mono600] = await Promise.all(
  [400, 600].map((weight) =>
    readFile(new URL(`node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${weight}-normal.woff`, root)),
  ),
);

const image = createElement(
  "div",
  {
    style: {
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      alignItems: "flex-start",
      background: "#1a1b1c",
      padding: "0 90px",
      fontFamily: "JetBrains Mono",
    },
  },
  createElement(
    "div",
    {
      style: {
        display: "flex",
        alignItems: "flex-start",
        gap: 34,
      },
    },
    // The icon-only mark (no tile) sits directly on the dark background,
    // sized slightly larger than the wordmark. The row is flex-start and
    // the marginTop centers the mark on the wordmark's glyph box (tuned by
    // pixel measurement to within 2px): the text's line box leaves
    // descender space below the baseline, so a plain alignItems center
    // would top-align the mark with the text.
    createElement(
      "div",
      { style: { display: "flex", marginTop: 20 } },
      logoSvg({ width: 175 }),
    ),
    createElement(
      "div",
      {
        style: {
          display: "flex",
          alignItems: "baseline",
          fontWeight: 600,
          fontSize: 140,
          letterSpacing: "-0.04em",
        },
      },
      createElement("span", { style: { color: "#f1f2f2" } }, "tst"),
      createElement("span", { style: { color: "#fbc523" } }, ".dev"),
    ),
  ),
  createElement(
    "div",
    {
      style: {
        marginTop: 46,
        fontSize: 38,
        color: "#bfc2c4",
        lineHeight: 1.4,
      },
    },
    "Developer tools that run in your browser",
  ),
);

const res = await new ImageResponse(image, {
  width: 1200,
  height: 630,
  fonts: [
    { name: "JetBrains Mono", data: mono400, weight: 400, style: "normal" },
    { name: "JetBrains Mono", data: mono600, weight: 600, style: "normal" },
  ],
});

const out = new URL("../public/opengraph-image.png", import.meta.url);
await writeFile(out, Buffer.from(await res.arrayBuffer()));
console.log(`wrote ${out.pathname} (1200×630)`);
