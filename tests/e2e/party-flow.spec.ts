import { expect, test } from "@playwright/test";

test("create-room -> guest join -> add song -> vote -> vote-to-skip", async ({ page, context }) => {
  // 1. Host creates a room from /party
  await page.goto("/party");
  await page.getByRole("button", { name: /Start a Room & Generate Queue/i }).click();
  await page.waitForURL(/\/party\/[A-Z0-9]{6}/, { timeout: 20_000 });

  const roomUrl = page.url();
  const code = roomUrl.split("/party/")[1].split(/[?#]/)[0];
  expect(code).toMatch(/^[A-Z0-9]{6}$/);

  const initialTitle = await page.locator("h2.text-xl.font-black").first().innerText();

  // 2. Guest opens /r/[code] in a fresh browser page (no signup)
  const guestPage = await context.newPage();
  await guestPage.goto(`/r/${code}`);

  const nicknameInput = guestPage.getByPlaceholder(/Your nickname \(e\.g\./i);
  await nicknameInput.fill("Diya");
  await guestPage.getByRole("button", { name: /Join Queue Now/i }).click();
  await expect(guestPage.getByText(/2 in room/i)).toBeVisible({ timeout: 10_000 });

  // 3. Guest searches and queues a song with a dedication
  await guestPage.getByPlaceholder(/Dedication note/i).fill("Happy Birthday Host!");
  await guestPage.getByPlaceholder(/Search Hindi, Punjabi, Marathi/i).fill("Kabira");
  await guestPage.getByRole("button", { name: /^Find$/i }).click();

  const queueBtn = guestPage.getByRole("button", { name: /^Queue$/i }).first();
  await expect(queueBtn).toBeVisible({ timeout: 15_000 });
  await queueBtn.click();

  // Verify dedication appears in the live queue
  await expect(guestPage.getByText(/Happy Birthday Host!/i)).toBeVisible({ timeout: 10_000 });

  // 4. Guest upvotes a queued track
  const firstUpvoteBtn = guestPage.locator('button[aria-label^="Upvote "]').first();
  const beforeVotes = parseInt((await firstUpvoteBtn.innerText()).trim(), 10);
  await firstUpvoteBtn.click();
  await expect(firstUpvoteBtn).toContainText(String(beforeVotes + 1), { timeout: 10_000 });

  // 5. Both Host and Guest vote to skip (2 active guests * 40% -> threshold 2)
  await guestPage.getByRole("button", { name: /Vote Skip/i }).click();
  await expect(guestPage.getByRole("button", { name: /Vote Skip \(1\/2\)/i })).toBeVisible({
    timeout: 10_000,
  });

  await page.reload();
  await page.getByRole("button", { name: /Vote Skip/i }).click();

  // Verify the playing track advanced after skip passed
  await expect(page.locator("h2.text-xl.font-black").first()).not.toHaveText(initialTitle, {
    timeout: 15_000,
  });

  // 6. Verify Host TV Mode (/host/[code]), 9:16 OG recap endpoint, and /discover render cleanly
  const tvPage = await context.newPage();
  await tvPage.goto(`/host/${code}`);
  await expect(tvPage.getByText(/NOW PLAYING/i)).toBeVisible({ timeout: 10_000 });
  await expect(tvPage.getByText(/Start your own room with VibeFlow/i)).toBeVisible({
    timeout: 10_000,
  });

  const recapRes = await page.request.get(`/api/party/${code}/recap-og`);
  expect(recapRes.status()).toBe(200);
  expect(recapRes.headers()["content-type"]).toContain("image/png");

  await page.goto("/discover?language=marathi");
  await expect(page.getByText(/Discover by Era, Language & Genre/i).first()).toBeVisible({
    timeout: 10_000,
  });
  await expect(page.getByText(/Gulabi Sadi|Zingaat/i).first()).toBeVisible({
    timeout: 10_000,
  });

  // Verify 360px mobile viewport homepage layout & <= 6 sections
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Your room\. Everyone's beat/i })).toBeVisible({
    timeout: 10_000,
  });
  const sectionCount = await page.locator("main section").count();
  expect(sectionCount).toBeLessThanOrEqual(6);
});
