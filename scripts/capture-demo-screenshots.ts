import { chromium, type Page } from "playwright";

const BASE_URL = process.env.DEMO_URL ?? "http://localhost:3000";
const OUT_DIR = "demo-screenshots";

const examples = [
  {
    question: "For TIG welding, where should I connect the torch and ground clamp?",
    file: `${OUT_DIR}/demo-tig-wiring.png`
  },
  {
    question: "What is the duty cycle for MIG at 200A on 240V?",
    file: `${OUT_DIR}/demo-duty-cycle.png`
  },
  {
    question: "My wire is feeding but I am not getting an arc. What should I check?",
    file: `${OUT_DIR}/demo-troubleshooting.png`
  }
];

async function waitForAnswer(page: Page, expectedCount: number) {
  await page.waitForFunction(
    (count) => document.querySelectorAll(".assistant-card:not(.loading)").length >= count,
    expectedCount,
    { timeout: 90000 }
  );
  await page.waitForTimeout(1000);
}

async function ask(page: Page, question: string) {
  await page.locator("textarea").fill(question);
  await page.getByRole("button", { name: "Ask" }).click();
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1200 }, deviceScaleFactor: 1 });
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await page.screenshot({ path: `${OUT_DIR}/demo-home.png`, fullPage: true });

  let answerCount = 0;
  for (const example of examples) {
    await ask(page, example.question);
    answerCount += 1;
    await waitForAnswer(page, answerCount);
    const latestAnswer = page.locator(".assistant-card:not(.loading)").last();
    await latestAnswer.scrollIntoViewIfNeeded();
    await latestAnswer.screenshot({ path: example.file });
  }

  await browser.close();
  console.log(
    ["demo-screenshots/demo-home.png", ...examples.map((example) => example.file)].join("\n")
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
