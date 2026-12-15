import { test, expect } from "@playwright/test";

test("deleting the last snapshot returns keyboard focus to Close", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Snapshots" }).click();
  const dialog = page.getByRole("dialog");
  const name = dialog.getByRole("textbox");
  await name.fill("Version 1");
  await dialog.getByRole("button", { name: "Sauvegarder l'état courant" }).click();
  const remove = dialog.getByRole("button", { name: "Supprimer" });
  await remove.focus();
  page.once("dialog", (confirmation) => confirmation.accept());
  await page.keyboard.press("Enter");
  await expect(remove).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Fermer" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(name).toBeFocused();
});

test("snapshots trap keyboard focus and restore it on Escape and close", async ({ page }) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Snapshots" });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Fermer" });
  const save = dialog.getByRole("button", { name: "Sauvegarder l'état courant" });
  await expect(close).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(save).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await close.click();
  await expect(trigger).toBeFocused();
});

/**
 * E2E navigateur : couvre le click-through que les tests pipeline (Vitest) ne voient pas :
 * etat React -> buildConfig -> preview live -> download DOM. Complementaire de `src/e2e.test.ts`
 * (qui valide l'artefact ZIP), pas redondant.
 */
test.describe("Claude Config Studio", () => {
  test("genere en direct selon profondeur + secteurs et telecharge le ZIP", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Claude Config Studio" })).toBeVisible();

    // Preview par defaut (profondeur n0) : racine + docs, aucune couche de secteur.
    await expect(page.getByText(".claude/CLAUDE.md", { exact: true })).toBeVisible();
    await expect(page.getByText("INSTALL.md", { exact: true })).toBeVisible();

    // Aller a la section "Profils & structure" via le rail.
    await page
      .getByRole("navigation", { name: "Sections" })
      .getByText("Profils & structure")
      .click();

    // Profondeur 0+1 : la couche secteurs apparait (carte identifiee par son sous-titre unique).
    await page.getByRole("button", { name: /un dossier par secteur/ }).click();

    // Cocher deux secteurs sans collision de nom avec les profils (Web, Mobile ne sont pas des profils).
    await page.getByRole("button", { name: /^Web\b/ }).click();
    await page.getByRole("button", { name: /^Mobile\b/ }).click();

    // La preview reflete EN DIRECT les squelettes N1 (chemin complet React -> buildConfig -> preview).
    await expect(page.getByText("web/.claude/CLAUDE.md", { exact: true })).toBeVisible();
    await expect(page.getByText("mobile/.claude/CLAUDE.md", { exact: true })).toBeVisible();

    // Telechargement reel du ZIP (blob JSZip -> ancre DOM -> download).
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /Télécharger le \.zip/ }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/-claude-config\.zip$/);

    // Aucune erreur console / page sur tout le parcours.
    expect(errors, `erreurs console: ${errors.join(" | ")}`).toEqual([]);
  });
});
