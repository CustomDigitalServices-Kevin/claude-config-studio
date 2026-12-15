import { test, expect } from "@playwright/test";
import { initialAnswers } from "../src/data/defaults";
import { encodeAnswers } from "../src/lib/permalink";
import { STORAGE_KEY } from "../src/lib/persist";

test("confirms a shared fragment opened in the current document", async ({ page }) => {
  const shared = await encodeAnswers({ ...initialAnswers(), projectName: "B" });
  await page.goto("/");
  const project = page.getByPlaceholder("mon-dossier");
  await project.fill("A");
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
    .toContain('"projectName":"A"');
  const choice = page.getByRole("dialog", { name: /Ouvrir cette config/ });
  await page.evaluate((payload) => {
    location.hash = "c=" + payload;
  }, shared);
  await expect(choice).toBeVisible();
  await choice.getByRole("button", { name: "Garder le brouillon" }).click();
  await expect(choice).toHaveCount(0);
  await expect(page).not.toHaveURL(/#c=/);
  await expect(project).toHaveValue("A");
  await page.goto(`/#c=${shared}`);
  await expect(choice).toBeVisible();
  await choice.getByRole("button", { name: "Ouvrir dans le Studio" }).click();
  await expect(choice).toHaveCount(0);
  await expect(project).toHaveValue("B");
});

test("reloading before autosave keeps the latest edit to an accepted link", async ({ page }) => {
  const shared = await encodeAnswers({ ...initialAnswers(), projectName: "partage-b" });
  await page.clock.install({ time: new Date("2026-01-01T10:00:00Z") });
  await page.goto("/");
  const project = page.getByPlaceholder("mon-dossier");
  await project.fill("brouillon-a");
  await page.clock.pauseAt(new Date("2026-01-01T10:01:00Z"));
  expect(await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY)).toContain(
    '"projectName":"brouillon-a"',
  );
  await page.goto(`/?open=shared#c=${shared}`);
  const choice = page.getByRole("dialog", { name: /Ouvrir cette config/ });
  await expect(choice).toBeVisible();
  await choice.getByRole("button", { name: "Ouvrir dans le Studio" }).click();
  await expect(choice).toHaveCount(0);
  await expect(project).toHaveValue("partage-b");
  await project.fill("edition-c");
  await expect(page).not.toHaveURL(/#c=/);
  await page.reload();
  await expect(project).toHaveValue("edition-c");
});

test("editing a copied or opened link clears the hash and preserves the original link", async ({
  page,
  context,
  browser,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const project = page.getByPlaceholder("mon-dossier");
  await project.fill("original");
  await page.getByRole("button", { name: "Copier le lien" }).click();
  await expect(page.getByRole("button", { name: "Lien copié" })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(page.url());
  await project.fill("edited");
  await expect(page).not.toHaveURL(/#c=/);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("ccs:answers:v1")))
    .toContain('"projectName":"edited"');
  await page.reload();
  await expect(project).toHaveValue("edited");

  const recipient = await browser.newPage();
  await recipient.goto(link);
  const received = recipient.getByPlaceholder("mon-dossier");
  await expect(received).toHaveValue("original");
  await expect(recipient).toHaveURL(link);
  await received.fill("another-edit");
  await expect(recipient).not.toHaveURL(/#c=/);
  await recipient.close();
});

/**
 * E2E navigateur : encode + decode du permalien dans un VRAI Chromium.
 * Regression pour le deadlock CompressionStream (write -> close -> read sequentiel
 * se bloque en Chromium par backpressure alors qu'il passe en environnement Node) :
 * les tests unitaires Vitest ne peuvent PAS attraper ce bug, seul un navigateur reel
 * exerce le vrai comportement des streams.
 */
test.describe("Permalien (navigateur reel)", () => {
  test("Copier le lien produit un hash #c= puis un rechargement restaure les reponses", async ({
    page,
    context,
    baseURL,
    browser,
  }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);

    await page.goto("/");

    // Personnaliser une reponse pour rendre la restauration observable.
    const projectField = page.getByPlaceholder("mon-dossier");
    await projectField.fill("permalink-e2e");

    // Encode (CompressionStream) : doit aboutir en moins de 10 s (le deadlock ne
    // produit AUCUNE erreur, juste une promesse gelee, d'ou le timeout explicite).
    await page.getByRole("button", { name: "Copier le lien" }).click();
    await expect(page.getByRole("button", { name: "Lien copié" })).toBeVisible({ timeout: 10000 });
    await expect(page).toHaveURL(/#c=.+/, { timeout: 10000 });

    const hash = new URL(page.url()).hash;
    expect(hash.startsWith("#c=")).toBe(true);

    await expect
      .poll(() => page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY))
      .toContain('"projectName":"permalink-e2e"');
    await page.reload();
    await expect(page.getByRole("button", { name: "Copier le lien" })).toBeEnabled();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(projectField).toHaveValue("permalink-e2e");

    // Decode the same link without access to the sender's draft.
    const fresh = await browser.newPage();
    const state = await fresh.context().storageState();
    expect(
      state.origins
        .flatMap((origin) => origin.localStorage)
        .some((entry) => entry.name === STORAGE_KEY),
    ).toBe(false);
    const freshErrors: string[] = [];
    fresh.on("console", (m) => {
      if (m.type() === "error") freshErrors.push(m.text());
    });
    fresh.on("pageerror", (e) => freshErrors.push(e.message));
    await fresh.goto(`${baseURL}/${hash}`);
    await expect(fresh.getByPlaceholder("mon-dossier")).toHaveValue("permalink-e2e", {
      timeout: 10000,
    });
    await fresh.close();

    expect(errors).toEqual([]);
    expect(freshErrors).toEqual([]);
  });
});
