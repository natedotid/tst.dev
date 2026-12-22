// Opens the built site (out/) in real browsers and goes through the main
// tools: the parts unit tests can't reach, such as Web Crypto in the browser,
// saved input, the regex worker, and the security policy.
//
//   npm run build && npm run check:browser
//   node scripts/check-browser.mjs chromium     one browser only
//
// First run: npx playwright install chromium webkit
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import * as playwright from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "out");
if (!existsSync(join(out, "index.html"))) {
  console.error("out/ is missing. Run npm run build first.");
  process.exit(1);
}

// The policy documented in the README is the one tested.
const policy = /^Content-Security-Policy: (.+)$/m.exec(readFileSync(join(root, "README.md"), "utf8"))?.[1];
if (!policy) throw new Error("no Content-Security-Policy line in README.md");

const TYPES = {
  ".css": "text/css",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml",
};

// Same URL rules as cloudfront/viewer-request.js.
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  let file = join(out, extname(path) ? path : join(path, "index.html"));
  const found = existsSync(file) && statSync(file).isFile();
  if (!found) file = join(out, "404.html");
  res.writeHead(found ? 200 : 404, {
    "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    "content-security-policy": policy,
  });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://localhost:${server.address().port}`;

let failures = 0;
function check(name, ok, detail = "") {
  if (!ok) failures++;
  console.log(`  ${ok ? "ok  " : "FAIL"} ${name}${ok || detail === "" ? "" : `\n         got: ${detail}`}`);
}

const json = (route, body) =>
  route.fulfill({
    contentType: "application/json",
    headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify(body),
  });

const TOOL_PATHS = [
  "jwt", "json", "diff", "regex", "hash", "epoch", "cron", "url", "csv", "dns",
  "email/headers", "email/dkim", "generate/uuid", "generate/password", "reference/status",
];

/** Runs in the page: text with less than the 4.5:1 contrast that WCAG AA asks for. */
function lowContrast() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  // Painting the colors in order also handles transparency and color-mix().
  const paint = (colors) => {
    for (const color of colors) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
    }
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
  };
  const luminance = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const found = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const text = walker.currentNode.textContent.trim();
    const el = walker.currentNode.parentElement;
    if (!text || el.closest("script, style, option, :disabled") || !el.checkVisibility()) continue;
    const behind = [];
    for (let up = el; up; up = up.parentElement) behind.unshift(getComputedStyle(up).backgroundColor);
    const color = getComputedStyle(el).color;
    const [low, high] = [luminance(paint(["#fff", ...behind])), luminance(paint(["#fff", ...behind, color]))].sort((a, b) => a - b);
    const ratio = (high + 0.05) / (low + 0.05);
    if (ratio < 4.5) found.add(`"${text.slice(0, 24)}" ${ratio.toFixed(1)}`);
  }
  return [...found];
}

async function run(engine) {
  console.log(`\n${engine}`);
  const browser = await playwright[engine].launch();

  /** Run `body` in a clean profile, and fail on any page error or policy violation. */
  async function scenario(name, body, options = {}) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      // A failed request is part of some scenarios; everything else isn't.
      if (m.type() === "error" && !/Failed to load resource|access control|CORS/i.test(m.text())) errors.push(m.text());
    });
    // Nothing leaves the machine. Scenarios add their own replies on top.
    await page.route((url) => url.origin !== base, (route) => route.abort());
    try {
      await body(page, context);
    } catch (e) {
      check(name, false, e.message.split("\n")[0]);
    }
    check(`${name}: no errors in the console`, errors.length === 0, errors.join(" | ").slice(0, 300));
    await context.close();
  }

  const editor = (page, label) => page.getByRole("textbox", { name: label, exact: true });
  async function typeInto(page, label, text) {
    await editor(page, label).click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
  }

  await scenario("pages", async (page) => {
    const elsewhere = new Set();
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && !r.url().startsWith(base)) elsewhere.add(new URL(r.url()).host);
    });
    for (const path of ["", ...TOOL_PATHS.map((p) => `${p}/`), "email/", "generate/", "reference/"]) {
      const res = await page.goto(`${base}/${path}`);
      const headings = await page.locator("h1").count();
      check(`/${path} loads`, res.status() === 200 && headings === 1, `${res.status()}, ${headings} h1`);
    }
    check("no page asks another site for anything", elsewhere.size === 0, [...elsewhere].join(", "));
    await page.goto(base);
    const links = await page.locator("main a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    const missing = TOOL_PATHS.filter((p) => !links.includes(`/${p}/`));
    check("the home page links every tool", missing.length === 0, missing.join(", "));
  });

  await scenario(
    "phone width",
    async (page) => {
      const wide = [];
      for (const path of ["", ...TOOL_PATHS.map((p) => `${p}/`)]) {
        await page.goto(`${base}/${path}`);
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (over > 0) wide.push(`/${path} by ${over}px`);
      }
      check("no page scrolls sideways", wide.length === 0, wide.join(", "));
    },
    { viewport: { width: 375, height: 740 } },
  );

  for (const colorScheme of ["dark", "light"]) {
    await scenario(
      `${colorScheme} theme`,
      async (page) => {
        const pale = new Set();
        const measure = async (where) => {
          for (const found of await page.evaluate(lowContrast)) pale.add(`${where} ${found}`);
        };
        await page.goto(base);
        const { background, logo } = await page.evaluate(() => ({
          background: getComputedStyle(document.body).backgroundColor,
          logo: document.querySelector("header img").currentSrc,
        }));
        check(
          `the ${colorScheme} theme follows the device`,
          background === (colorScheme === "light" ? "rgb(244, 245, 245)" : "rgb(26, 27, 28)") &&
            logo.includes("on-light") === (colorScheme === "light"),
          `${background}, ${logo}`,
        );
        await measure("/");
        for (const text of ["eyJhbGciOiJub25lIn0.eyJleHAiOjE3MDAwMDAwMDB9.", '{"a":[1,true,"x"]}', "1700000000", "example.com", "Tr0ub4dor&3xyz"]) {
          await page.getByLabel("Text to identify").fill(text);
          await measure("/ (pasted)");
        }
        for (const path of TOOL_PATHS) {
          await page.goto(`${base}/${path}/`);
          await page.waitForTimeout(200);
          await measure(`/${path}/`);
        }
        await page.goto(`${base}/json/`);
        await typeInto(page, "JSON input", '{"text":"x","number":1,"yes":true,"none":null,"k":1,"k":2}');
        await page.getByText("Repeated keys").waitFor();
        await measure("/json/");
        await typeInto(page, "JSON input", '{"text":');
        await page.waitForTimeout(200);
        await measure("/json/ (error)");
        await page.goto(`${base}/diff/`);
        await typeInto(page, "Original text", "same\nport: 8080");
        await typeInto(page, "Modified text", "same\nport: 9090\nnew");
        await page.waitForTimeout(400);
        await measure("/diff/");
        await page.getByRole("button", { name: "All tools" }).click();
        await measure("the tools menu");
        check(`all text can be read in the ${colorScheme} theme`, pale.size === 0, [...pale].slice(0, 12).join("; "));
      },
      { colorScheme },
    );
  }

  await scenario("home", async (page) => {
    await page.goto(base);
    await page.getByLabel("Text to identify").fill("1700000000");
    await page.getByRole("link", { name: "Open the Epoch Converter" }).click();
    await page.waitForURL("**/epoch/");
    check("a pasted timestamp links to its tool", true);
    await page.getByRole("button", { name: "All tools" }).click();
    const focused = await page.evaluate(() => document.activeElement?.textContent);
    check("the tools menu takes focus", focused === "JWT Inspector", focused);
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByPlaceholder("Search tools").waitFor();
    await page.keyboard.type("dkim key");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/email/dkim/");
    check("search opens a tool", true);
  });

  await scenario("text from the home page", async (page) => {
    const jwt = "eyJhbGciOiJub25lIn0.eyJzdWIiOiIxMjM0NTY3ODkwIn0.";
    const input = page.getByLabel("Text to identify");
    const open = async (text) => {
      await page.goto(base);
      await input.fill(text);
      await page.locator("main").getByRole("link", { name: /^Open the / }).click();
    };
    for (const [text, path, label] of [
      [jwt, "jwt", "JWT input"],
      ['{"a":1}', "json", "JSON input"],
      ["Received: from a.example by b.example; Mon, 1 Jan 2024 00:00:00 +0000\nFrom: a@a.example\nTo: b@b.example\nSubject: hello", "email/headers", "Email headers"],
      ["1700000000", "epoch", "Timestamp input"],
      ["0 9 * * MON", "cron", "Cron expression"],
      ["https://example.com/?a=1", "url", "URL input"],
      ["aGVsbG8gZnJvbSBob21l", "hash", "Codec input"],
      ["example.com", "dns", "Domain to look up"],
      ["Tr0ub4dor&3xyz", "generate/password", "Password to check"],
    ]) {
      await open(text);
      await page.waitForURL(new RegExp(`/${path}/`));
      const field = editor(page, label);
      await field.waitFor();
      await page.waitForTimeout(150);
      const got = await field.evaluate((el) => el.value ?? [...el.querySelectorAll(".cm-line")].map((l) => l.textContent).join("\n"));
      check(`/${path}/ opens with the text`, got === text, got);
      if (path === "hash") {
        check("encoded text is decoded", (await page.locator("main").innerText()).includes("hello from home"));
      }
      if (path === "hash" || path === "generate/password") {
        const box = await field.boundingBox();
        check(`/${path}/ opens at the text`, box.y > 56 && box.y < page.viewportSize().height - 40, `y ${box.y}`);
      }
      if (path === "dns") {
        const text = await page.locator("main").innerText();
        check("nothing is looked up before the click", !text.includes("from Cloudflare") && !text.includes("Looking up"));
      }
      check(`/${path}/ keeps the text out of the address`, !decodeURIComponent(page.url()).includes(text.slice(0, 8)), page.url());
    }
    await open('{"used":"once"}');
    await page.waitForURL("**/json/");
    await editor(page, "JSON input").getByText("used").waitFor();
    await page.reload();
    await page.waitForTimeout(300);
    check("the text is gone after a reload", !(await page.locator("main").innerText()).includes("used"));
    check("nothing was saved", (await page.evaluate(() => localStorage.length + sessionStorage.length)) === 0);

    // With Remember on, the text is shown but doesn't replace the saved input.
    await page.getByRole("button", { name: "Remember input" }).click();
    await typeInto(page, "JSON input", '{"saved":1}');
    await page.waitForTimeout(500);
    await open('{"from":"home"}');
    await editor(page, "JSON input").getByText("from").waitFor();
    await page.waitForTimeout(500);
    await page.reload();
    await editor(page, "JSON input").getByText("saved").waitFor();
    check("saved input isn't replaced until it's edited", true);
  });

  await scenario("saved input", async (page) => {
    for (const [path, label] of [
      ["hash", "Hash input"],
      ["regex", "Test string"],
      ["json", "JSON input"],
    ]) {
      await page.goto(`${base}/${path}/`);
      await page.getByRole("button", { name: "Remember input" }).click();
      await typeInto(page, label, "[42]");
      await page.waitForTimeout(500); // saving is debounced
      await page.reload();
      await page.getByRole("button", { name: "Remembering" }).waitFor();
      await page.waitForTimeout(500);
      const text = await editor(page, label).innerText();
      check(`${path} keeps its input after a reload`, text.trim() === "[42]", text);
      await page.getByRole("button", { name: "Remembering" }).click();
      const left = await page.evaluate(() => localStorage.length);
      check(`${path} deletes it when turned off`, left === 0, `${left} entries`);
    }
  });

  await scenario("pages without Remember", async (page) => {
    await page.goto(`${base}/reference/status/`);
    await page.evaluate(() => {
      for (const tool of ["scratchpad", "jwt", "cron"]) localStorage.setItem(`tst.dev/remember/${tool}`, "1");
      localStorage.setItem("tst.dev/input/scratchpad:input", "old");
      localStorage.setItem("tst.dev/input/jwt:token", "old");
    });
    await page.reload();
    await page.waitForFunction(() => localStorage.length === 1);
    const left = await page.evaluate(() => localStorage.key(0));
    check("old saved text is deleted from any page", left === "tst.dev/remember/cron", left);
    for (const path of ["", "jwt/", "generate/password/"]) {
      await page.goto(`${base}/${path}`);
      const buttons = await page.getByRole("button", { name: /^Remember/ }).count();
      check(`/${path} doesn't offer to save`, buttons === 0, `${buttons} buttons`);
    }
  });

  await scenario("DKIM key", async (page) => {
    await page.goto(`${base}/email/dkim/`);
    await page.getByPlaceholder("example.com").fill("example.com");
    await page.getByRole("button", { name: "Generate key" }).click();
    await page.getByRole("heading", { name: "Private key" }).waitFor({ timeout: 20_000 });
    const [plain, quoted, pem] = await page.locator("pre").allInnerTexts();
    check("the record is complete", plain.startsWith("v=DKIM1; k=rsa; p=MII"), plain.slice(0, 40));
    check("the quoted form is the same record", quoted.replace(/" "|"/g, "") === plain, quoted.slice(0, 40));
    check("there is a private key", pem.startsWith("-----BEGIN PRIVATE KEY-----"), pem.slice(0, 40));
    const target = await page.locator("main").getByRole("link", { name: "Domain Inspector" }).getAttribute("target");
    check("the lookup link leaves this page open", target === "_blank", target);
  });

  await scenario("domain lookups", async (page) => {
    await page.route("https://cloudflare-dns.com/**", (route) => {
      const query = new URL(route.request().url()).searchParams;
      const name = query.get("name");
      const txt = query.get("type") === "16";
      if (name === "broken.example" && txt) return json(route, { Status: 2 });
      if (name === "_dmarc.broken.example") return route.abort();
      if (name === "fine.example" && txt) {
        return json(route, {
          Status: 0,
          Answer: [{ name, type: 16, TTL: 60, data: '"v=spf1 redirect=_spf.example.com"' }],
        });
      }
      return json(route, { Status: 0, Answer: [] });
    });
    await page.route("https://crt.sh/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      await json(route, [{ common_name: "old.fine.example", name_value: "old.fine.example", not_after: "2030-01-01T00:00:00" }]).catch(() => {});
    });
    const look = async (domain) => {
      await page.getByLabel("Domain to look up").fill(domain);
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: `${domain}, from Cloudflare` }).waitFor();
    };
    const main = () => page.locator("main").innerText();
    await page.goto(`${base}/dns/`);
    await look("fine.example");
    check("a redirect-only SPF record isn't called open", (await main()).includes("which decides the result"));
    await page.getByRole("button", { name: "Check certificates" }).click();
    await look("broken.example");
    const text = await main();
    check("a failed TXT lookup isn't a missing SPF record", text.includes("there may still be an SPF record"));
    check("a failed DMARC lookup isn't a missing record", /DMARC lookup failed/.test(text));
    await page.waitForTimeout(1500);
    check("a late reply for another domain is dropped", !(await main()).includes("old.fine.example"));
  });

  await scenario("regex", async (page) => {
    // The worker script arrives later than the 500 ms matching limit.
    let delayed = 0;
    await page.route("**/_next/static/**/*.js", async (route) => {
      if (route.request().resourceType() !== "script" || route.request().url().includes("worker")) {
        delayed++;
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
      await route.continue().catch(() => {});
    });
    await page.goto(`${base}/regex/`);
    await page.getByRole("heading", { name: /^Matches \([1-9]/ }).waitFor({ timeout: 10_000 });
    check(`a slow download isn't a slow pattern${delayed ? "" : " (download not slowed in this browser)"}`, true);
    // Not the textbook (a+)+$: Safari's engine gives up on that one by itself,
    // on a fast machine before the limit is reached.
    await typeInto(page, "Test string", "a".repeat(1000));
    await page.getByLabel("Regex pattern").fill("a*a*a*a*b");
    await page.getByText("Matching took longer").waitFor({ timeout: 10_000 });
    check("a runaway pattern is stopped", true);
    await page.getByLabel("Regex pattern").fill("a");
    await page.getByRole("heading", { name: "Matches (1000)" }).waitFor({ timeout: 10_000 });
    check("the next pattern works", true);
  });

  await scenario("JSON and diff", async (page) => {
    await page.goto(`${base}/json/`);
    await typeInto(page, "JSON input", '{"id":1234567890123456789,"k":1,"k":2}');
    await page.getByText("Repeated keys").waitFor();
    const output = await editor(page, "Formatted output").innerText();
    check("large numbers stay as written", output.includes("1234567890123456789"), output);

    await typeInto(page, "JSON input", '{"a":1,\n"b":}');
    await page.getByText("Invalid JSON at line 2").waitFor();
    await page.locator(".tst-error-line").first().waitFor({ timeout: 5000 }).catch(() => {});
    const marked = await page.locator(".tst-error-line").allInnerTexts();
    check("the line with the error is marked", marked.join() === '"b":}', marked.join());

    await page.goto(`${base}/diff/`);
    await typeInto(page, "Original text", `first\n${"long line ".repeat(40)}\nsame`);
    await typeInto(page, "Modified text", "first\nsame");
    const tops = await page
      .locator("span.whitespace-pre-wrap", { hasText: /^same$/ })
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    check("both sides stay level after a wrapped line", tops.length === 2 && tops[0] === tops[1], tops.join(", "));
    const records = (step) => JSON.stringify(Array.from({ length: 2500 }, (_, i) => ({ id: i * step, name: `n${i * step}` })));
    const start = Date.now();
    await typeInto(page, "Original text", records(1));
    await typeInto(page, "Modified text", records(3));
    await page.getByText("too long or too different").waitFor({ timeout: 20_000 });
    const seconds = (Date.now() - start) / 1000;
    check("two long one-line files don't lock the page", seconds < 15, `${seconds} s`);
  });

  await browser.close();
}

const engines = process.argv.length > 2 ? process.argv.slice(2) : ["chromium", "webkit"];
for (const engine of engines) await run(engine);
server.close();
console.log(failures === 0 ? "\nAll browser checks passed." : `\n${failures} browser check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
