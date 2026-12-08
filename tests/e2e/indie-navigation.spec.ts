import { expect, test } from "@playwright/test";

test.describe("Indie Drop navigation", () => {
  test("desktop Indie Drop navigation opens and stays on /indie", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Indie Drop" }).first().click();
    await expect(page).toHaveURL(/\/indie$/);
    await expect(page.getByRole("heading", { name: /Indie Drop\./ })).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/\/indie$/);
    await expect(page.getByRole("heading", { name: /Indie Drop\./ })).toBeVisible();
  });

  test("Indie hero CTA scrolls to tracks without navigating to Discover", async ({ page }) => {
    await page.goto("/indie");
    await page.getByRole("link", { name: /Explore indie tracks/i }).click();
    await expect(page).toHaveURL(/\/indie#indie-tracks$/);
    await expect(page.getByRole("heading", { name: "Your next favorite" })).toBeInViewport();
  });

  test("mobile Indie Drop navigation opens /indie", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Toggle menu" }).click();
    await page.getByRole("banner").getByRole("link", { name: "Indie Drop" }).click();
    await expect(page).toHaveURL(/\/indie$/);
    await expect(page.getByRole("heading", { name: /Indie Drop\./ })).toBeVisible();
  });

  test("browser back and forward preserve the Indie route", async ({ page }) => {
    await page.goto("/");
    await page.goto("/indie");
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/indie$/);
    await expect(page.getByRole("heading", { name: /Indie Drop\./ })).toBeVisible();
  });
});
