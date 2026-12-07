import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { instantaneRaretes, restaurerRaretes, sql } from "./outils";

// Phase B-5 : vitrine des boosters et scène WebGL d'ouverture, animations actives.

test.use({ contextOptions: { reducedMotion: "no-preference" } });

const RARETE = "e2e-b5-rarete";
const TYPES = ["e2e-b5-or", "e2e-b5-violet"];
const CODE = "FFFFFFFFFFF2";
let stockInitial = 0;
let raretes: Awaited<ReturnType<typeof instantaneRaretes>> = [];

async function nettoyer() {
  await sql(`DELETE FROM "CodeBooster" WHERE code = '${CODE}'`);
  await sql(`DELETE FROM "DemandeBooster" WHERE id = 'e2e-b5-demande'`);
  await sql(`DELETE FROM "TypeBooster" WHERE id = ANY($1)`, [TYPES]);
  await sql(`UPDATE "Carte" SET "rareteId" = NULL WHERE "rareteId" = '${RARETE}'`);
  await sql(`DELETE FROM "Rarete" WHERE id = '${RARETE}'`);
  await sql(`DELETE FROM "JournalAudit" WHERE action LIKE 'booster.%'`);
}

test.describe("boosters en 3D", () => {
  test.beforeEach(async ({ page }) => {
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `2001:db8::${randomBytes(2).toString("hex")}:${randomBytes(2).toString("hex")}`,
    });
  });
  test.beforeAll(async () => {
    await nettoyer();
    raretes = await instantaneRaretes();
    [{ stock: stockInitial }] = await sql<{ stock: number }>(
      `SELECT stock FROM "Carte" WHERE nom = 'Mouette du port'`,
    );
    await sql(`INSERT INTO "Rarete" (id, nom, couleur, intensite, ordre)
      VALUES ('${RARETE}', 'E2E Brillante', 'violet', 'BRILLANT', 99)`);
    await sql(
      `UPDATE "Carte" SET "rareteId" = '${RARETE}', stock = 5 WHERE nom = 'Mouette du port'`,
    );
    for (const [i, id] of TYPES.entries()) {
      await sql(
        `INSERT INTO "TypeBooster" (id, nom, description, prix, mode, couleur, ordre)
         VALUES ($1, $2, $3, 300, 'NORMAL', $4, $5)`,
        [id, `E2E Sachet ${i + 1}`, `Description ${i + 1}`, i ? "violet" : "or", 90 + i],
      );
      await sql(`INSERT INTO "ChanceBooster" VALUES ($1, '${RARETE}', 10000)`, [id]);
    }
    await sql(`INSERT INTO "DemandeBooster" (id, numero, "typeBoosterId", "typeNom", mode,
      "prixUnitaire", quantite, montant, prenom, nom, telephone, statut, "creeLe")
      VALUES ('e2e-b5-demande', 'BPB-E2E-B5', '${TYPES[0]}', 'E2E Sachet 1', 'NORMAL', 300, 1, 300,
      'Ada', 'Trois', '555-0188', 'VALIDEE', now())`);
    await sql(`INSERT INTO "CodeBooster" (id, code, "demandeId", mode)
      VALUES ('e2e-b5-code', '${CODE}', 'e2e-b5-demande', 'NORMAL')`);
  });
  test.afterAll(async () => {
    await restaurerRaretes(raretes);
    await nettoyer();
    await sql(`UPDATE "Carte" SET stock = $1 WHERE nom = 'Mouette du port'`, [stockInitial]);
  });

  test("vitrine : choisir un sachet le présente, « Acheter » ouvre la demande", async ({
    page,
  }) => {
    await page.goto("/cards/boosters");
    await page.getByRole("button", { name: /^E2E Sachet 2,/ }).click();
    await expect(page.getByRole("button", { name: /^E2E Sachet 2,/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const presentation = page.getByRole("region", { name: "Présentation de E2E Sachet 2" });
    await expect(presentation).toContainText("Description 2");
    await presentation.getByRole("button", { name: "Acheter E2E Sachet 2" }).click();
    await expect(page.getByRole("form", { name: "Demande de booster E2E Sachet 2" })).toBeVisible();
  });

  test("ouverture en WebGL : le sachet se déchire, la carte est révélée", async ({ page }) => {
    const erreurs: string[] = [];
    page.on("pageerror", (e) => erreurs.push(e.message));
    await page.goto(`/cards/boosters/ouvrir/${CODE}`);
    await expect(page.locator(".bp-scene-ouverture canvas")).toBeVisible();
    await page.getByRole("button", { name: "Déchirer le booster" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Mouette du port" })).toBeVisible({
      timeout: 10_000,
    });
    const [code] = await sql<{ statut: string }>(
      `SELECT statut FROM "CodeBooster" WHERE code = '${CODE}'`,
    );
    expect(code.statut).toBe("OUVERT");
    expect(erreurs).toEqual([]);
  });
});
