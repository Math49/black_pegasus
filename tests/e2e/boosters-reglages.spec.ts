import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { connexion, instantaneRaretes, restaurerRaretes, sql } from "./outils";

// Phase B-2 : réglages des boosters (raretés, attribution, types et chances).

const PREFIXE = "E2E B2";

async function nettoyer() {
  await sql(`UPDATE "Carte" SET "rareteId" = NULL WHERE "rareteId" IN
    (SELECT id FROM "Rarete" WHERE nom LIKE '${PREFIXE}%')`);
  await sql(`DELETE FROM "TypeBooster" WHERE nom LIKE '${PREFIXE}%'`);
  await sql(`DELETE FROM "Rarete" WHERE nom LIKE '${PREFIXE}%'`);
  await sql(`DELETE FROM "JournalAudit" WHERE action LIKE 'booster.%'`);
}

test.describe("réglages des boosters", () => {
  let raretes: Awaited<ReturnType<typeof instantaneRaretes>> = [];
  test.beforeAll(async () => {
    await nettoyer();
    raretes = await instantaneRaretes();
  });
  test.afterAll(async () => {
    await restaurerRaretes(raretes);
    await nettoyer();
  });

  test("raretés, attribution groupée, type et chances", async ({ page }) => {
    await connexion(page, "Vincent Moretti");
    await page.goto("/admin/cards/boosters/reglages");
    const raretes = page.getByRole("region", { name: "Raretés" });

    for (const [nom, intensite] of [
      [`${PREFIXE} Commune`, "Sobre"],
      [`${PREFIXE} Mythique`, "Spectaculaire"],
    ]) {
      const nouvelle = raretes.getByRole("form", { name: "Nouvelle rareté" });
      await nouvelle.getByLabel("Nouvelle rareté", { exact: true }).fill(nom);
      await nouvelle
        .getByLabel("Intensité de la nouvelle rareté")
        .selectOption({ label: intensite });
      await nouvelle.getByRole("button", { name: "Ajouter la rareté" }).click();
      await expect(raretes.getByRole("form", { name: `Rareté ${nom}` })).toBeVisible();
    }

    // Attribution groupée : deux cartes passent en « Mythique ».
    await raretes
      .getByRole("form", { name: `Rareté ${PREFIXE} Mythique` })
      .locator("..")
      .getByRole("button", { name: "Attribuer des cartes" })
      .click();
    const modale = page.getByRole("dialog", { name: `Attribuer « ${PREFIXE} Mythique »` });
    await modale.getByLabel("Rechercher une carte").fill("pégase");
    await modale.getByRole("checkbox", { name: /Pégase d’ébène/ }).check();
    await modale.getByLabel("Rechercher une carte").fill("phénix");
    await modale.getByRole("checkbox", { name: /Phénix solaire/ }).check();
    await modale.getByRole("button", { name: `Attribuer « ${PREFIXE} Mythique » (2)` }).click();
    await expect(modale.getByRole("status")).toContainText("attribuée à 2 carte(s)");
    const mythiques = await sql<{ nom: string }>(
      `SELECT c.nom FROM "Carte" c JOIN "Rarete" r ON r.id = c."rareteId"
       WHERE r.nom = $1 ORDER BY c.nom`,
      [`${PREFIXE} Mythique`],
    );
    expect(mythiques.map((c) => c.nom)).toEqual(["Pégase d’ébène", "Phénix solaire"]);
    await modale.getByRole("button", { name: "Terminer" }).click();

    // Une rareté utilisée par des cartes ne se supprime pas.
    await expect(
      page.getByRole("button", { name: `Supprimer la rareté ${PREFIXE} Mythique` }),
    ).toBeDisabled();

    // Type de booster : le total doit faire 100 %.
    await page.getByRole("button", { name: "Ajouter un type" }).click();
    const type = page.getByRole("dialog", { name: "Ajouter un type de booster" });
    await type.getByLabel("Nom du booster").fill(`${PREFIXE} Éclat`);
    await type.getByLabel("Prix ($)").fill("750");
    await type.getByLabel(`Chance de ${PREFIXE} Commune (%)`).fill("90");
    await type.getByLabel(`Chance de ${PREFIXE} Mythique (%)`).fill("9,5");
    await expect(type.getByRole("status")).toContainText("99,5 % · doit faire 100 %");
    await expect(type.getByRole("button", { name: "Enregistrer le booster" })).toBeDisabled();
    // Commune n'a aucune carte : la rareté sera ignorée au tirage.
    await expect(type).toContainText("Aucune carte éligible");
    await type.getByLabel(`Chance de ${PREFIXE} Mythique (%)`).fill("10");
    await expect(type.getByRole("status")).toContainText("100 %");
    await expect(type).toContainText(`${PREFIXE} Éclat`);
    // Le visuel est obligatoire à la création ; l'aperçu l'affiche aussitôt.
    await expect(type.getByLabel("Visuel du booster")).toHaveAttribute("required", "");
    await type.getByLabel("Visuel du booster").setInputFiles("public/images/logos/bp-cards.webp");
    await expect(type.locator(".bp-sachet--image img")).toBeVisible();
    await expect(type.getByLabel("Couleur du sachet")).toHaveCount(0);
    const { violations } = await new AxeBuilder({ page }).include("dialog").analyze();
    expect(violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
    await type.getByRole("button", { name: "Enregistrer le booster" }).click();
    await expect(type).toBeHidden();

    const [enregistre] = await sql<{
      prix: number;
      mode: string;
      quantite: number;
      couleur: string;
      visuel: boolean;
    }>(
      `SELECT prix, mode, "quantiteMaxParDemande" AS quantite, couleur,
       illustration IS NOT NULL AS visuel FROM "TypeBooster" WHERE nom = $1`,
      [`${PREFIXE} Éclat`],
    );
    expect(enregistre).toEqual({
      prix: 750,
      mode: "NORMAL",
      quantite: 5,
      couleur: "violet",
      visuel: true,
    });
    const chances = await sql<{ nom: string; poids: number }>(
      `SELECT r.nom, c.poids FROM "ChanceBooster" c JOIN "Rarete" r ON r.id = c."rareteId"
       JOIN "TypeBooster" t ON t.id = c."typeBoosterId" WHERE t.nom = $1 ORDER BY c.poids`,
      [`${PREFIXE} Éclat`],
    );
    expect(chances).toEqual([
      { nom: `${PREFIXE} Mythique`, poids: 1000 },
      { nom: `${PREFIXE} Commune`, poids: 9000 },
    ]);
    // Une seule carte mythique en stock (Pégase d'ébène, 1 exemplaire) : 1 disponible.
    const fiche = page.getByRole("listitem", { name: `${PREFIXE} Éclat` });
    await expect(fiche).toContainText("1 disponible");
    await expect(fiche).toContainText("10 %");

    await page.waitForLoadState("networkidle");
    const page2 = await new AxeBuilder({ page }).analyze();
    expect(page2.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([]);

    // Mobile : pas de débordement horizontal.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    const deborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(deborde).toBeLessThanOrEqual(0);
  });

  test("rareté d'une carte depuis l'écran Cartes, filtre par rareté", async ({ page }) => {
    await sql(
      `INSERT INTO "Rarete" (id, nom, couleur, ordre) VALUES ('e2e-b2-rare', $1, 'bleu', 99)
      ON CONFLICT (id) DO NOTHING`,
      [`${PREFIXE} Rare`],
    );
    await connexion(page, "Lena Castillo");
    await page.goto("/admin/cards");
    await page.getByLabel("Rechercher dans tout le catalogue").fill("Mouette");
    await page.getByRole("button", { name: "Modifier Mouette du port" }).click();
    const formulaire = page.getByRole("form", { name: "Modifier Mouette du port" });
    await formulaire.getByLabel("Rareté (boosters)").selectOption({ label: `${PREFIXE} Rare` });
    await formulaire.getByRole("button", { name: "Enregistrer la carte" }).click();
    await expect(formulaire).toBeHidden();
    const [c] = await sql<{ rareteId: string }>(
      `SELECT "rareteId" FROM "Carte" WHERE nom = 'Mouette du port'`,
    );
    expect(c.rareteId).toBe("e2e-b2-rare");
    await page.getByLabel("Rechercher dans tout le catalogue").fill("");
    await page.getByRole("button", { name: /Vue d’ensemble/ }).click();
    await page
      .getByRole("combobox", { name: /^Rareté/ })
      .selectOption({ label: `${PREFIXE} Rare` });
    await expect(page.getByRole("listitem", { name: "Mouette du port" })).toContainText(
      `${PREFIXE} Rare`,
    );
    await expect(page.getByRole("listitem", { name: "Docker de Los Santos" })).toHaveCount(0);
  });

  test("droits : réglages réservés aux administrateurs, FISC sans boosters", async ({ page }) => {
    await connexion(page, "Lena Castillo");
    await page.goto("/admin/cards/boosters/reglages");
    await expect(page).toHaveURL(/acces-refuse\?raison=role/);
    await page.goto("/admin/cards/boosters");
    await expect(page.getByRole("navigation", { name: "Sections des boosters" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Réglages" })).toHaveCount(0);

    await page.context().clearCookies();
    await page.goto("/admin/connexion");
    await page.getByRole("button", { name: /^Inspecteur Daniel Hart/ }).click();
    await expect(page).toHaveURL(/\/admin\/comptabilite$/);
    await expect(page.getByRole("link", { name: /^Boosters/ })).toHaveCount(0);
    await page.goto("/admin/cards/boosters");
    await expect(page).toHaveURL(/acces-refuse\?raison=role/);
  });
});
