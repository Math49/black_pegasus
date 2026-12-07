import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { connexion, instantaneRaretes, isolerBoosters, restaurerRaretes, sql } from "./outils";

// Phase B-4 : ouverture des boosters (tirage, stock, unicité) et remise des cartes.

const RARETE = "e2e-b4-rarete";
const NORMAL = "e2e-b4-normal";
const LEGENDAIRE = "e2e-b4-legendaire";
const CODES = {
  normal1: "EEEEEEEEEEE2",
  normal2: "EEEEEEEEEEE3",
  legendaire: "EEEEEEEEEEE4",
  annule: "EEEEEEEEEEE5",
};
const formate = (c: string) => c.match(/.{4}/g)!.join("-");

let stocks: { nom: string; stock: number }[] = [];
let raretes: Awaited<ReturnType<typeof instantaneRaretes>> = [];

async function nettoyer() {
  await sql(`DELETE FROM "CodeBooster" WHERE code LIKE 'EEEEEEEEEEE%'`);
  await sql(`DELETE FROM "DemandeBooster" WHERE id LIKE 'e2e-b4-%'`);
  await sql(`DELETE FROM "TypeBooster" WHERE id IN ('${NORMAL}', '${LEGENDAIRE}')`);
  await sql(`UPDATE "Carte" SET "rareteId" = NULL WHERE "rareteId" = '${RARETE}'`);
  await sql(`DELETE FROM "Rarete" WHERE id = '${RARETE}'`);
  await sql(`DELETE FROM "JournalAudit" WHERE action LIKE 'booster.%'`);
}

const stockDe = async (nom: string) =>
  (await sql<{ stock: number }>(`SELECT stock FROM "Carte" WHERE nom = $1`, [nom]))[0].stock;

test.describe("ouverture des boosters", () => {
  test.beforeEach(async ({ page }) => {
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `2001:db8::${randomBytes(2).toString("hex")}:${randomBytes(2).toString("hex")}`,
    });
  });
  test.beforeAll(async () => {
    await nettoyer();
    raretes = await instantaneRaretes();
    await isolerBoosters();
    stocks = await sql(
      `SELECT nom, stock FROM "Carte" WHERE nom IN ('Faucon pèlerin', 'Phénix solaire')`,
    );
    await sql(`INSERT INTO "Rarete" (id, nom, couleur, intensite, ordre)
      VALUES ('${RARETE}', 'E2E Mythique', 'or', 'SPECTACULAIRE', 99)`);
    // Une carte en stock (2 exemplaires) et une épuisée portent la rareté.
    await sql(
      `UPDATE "Carte" SET "rareteId" = '${RARETE}', stock = 2 WHERE nom = 'Faucon pèlerin'`,
    );
    await sql(
      `UPDATE "Carte" SET "rareteId" = '${RARETE}', stock = 0 WHERE nom = 'Phénix solaire'`,
    );
    for (const [id, mode] of [
      [NORMAL, "NORMAL"],
      [LEGENDAIRE, "LEGENDAIRE"],
    ]) {
      await sql(
        `INSERT INTO "TypeBooster" (id, nom, prix, mode, couleur, ordre)
        VALUES ($1, $2, 500, $3, 'violet', 99)`,
        [id, `E2E ${mode}`, mode],
      );
      await sql(`INSERT INTO "ChanceBooster" VALUES ($1, '${RARETE}', 10000)`, [id]);
      await sql(
        `INSERT INTO "DemandeBooster" (id, numero, "typeBoosterId", "typeNom", mode,
        "prixUnitaire", quantite, montant, prenom, nom, telephone, statut, "creeLe", "traiteeLe")
        VALUES ($1, $2, $3, $4, $5, 500, 2, 1000, 'Ada', 'Ouvreuse', '555-0177', 'VALIDEE', now(), now())`,
        [`e2e-b4-${mode}`, `BPB-E2E-${mode}`, id, `E2E ${mode}`, mode],
      );
    }
    await sql(`INSERT INTO "CodeBooster" (id, code, "demandeId", mode, statut) VALUES
      ('e2e-c1', '${CODES.normal1}', 'e2e-b4-NORMAL', 'NORMAL', 'A_OUVRIR'),
      ('e2e-c2', '${CODES.normal2}', 'e2e-b4-NORMAL', 'NORMAL', 'A_OUVRIR'),
      ('e2e-c3', '${CODES.legendaire}', 'e2e-b4-LEGENDAIRE', 'LEGENDAIRE', 'A_OUVRIR'),
      ('e2e-c4', '${CODES.annule}', 'e2e-b4-LEGENDAIRE', 'LEGENDAIRE', 'ANNULE')`);
  });
  test.afterAll(async () => {
    await restaurerRaretes(raretes);
    await nettoyer();
    for (const c of stocks)
      await sql(`UPDATE "Carte" SET stock = $2 WHERE nom = $1`, [c.nom, c.stock]);
  });

  test("code saisi → page d'ouverture (sans ouvrir) → déchirer → carte, stock baissé", async ({
    page,
  }) => {
    await page.goto("/cards/boosters");
    const code = page.getByRole("search", { name: "J’ai un code" });
    await code.getByLabel("J’ai un code").fill("ABCD-EFGH-JKMN");
    await code.getByRole("button", { name: "Ouvrir mon booster" }).click();
    await expect(code.getByRole("alert")).toContainText("Code inconnu");
    await code.getByLabel("J’ai un code").fill(formate(CODES.normal1).toLowerCase());
    await code.getByRole("button", { name: "Ouvrir mon booster" }).click();
    await expect(page).toHaveURL(new RegExp(`/cards/boosters/ouvrir/${CODES.normal1}$`));
    await expect(page.getByRole("heading", { level: 1, name: "E2E NORMAL" })).toBeVisible();
    expect(await page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");
    // Afficher la page n'ouvre pas le booster.
    const [avant] = await sql<{ statut: string }>(
      `SELECT statut FROM "CodeBooster" WHERE code = $1`,
      [CODES.normal1],
    );
    expect(avant.statut).toBe("A_OUVRIR");
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([]);

    await page.getByRole("button", { name: "Déchirer le booster" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Faucon pèlerin" })).toBeVisible();
    expect(await stockDe("Faucon pèlerin")).toBe(1);
    const [apres] = await sql<{ statut: string; carteNom: string; rareteNom: string }>(
      `SELECT statut, "carteNom", "rareteNom" FROM "CodeBooster" WHERE code = $1`,
      [CODES.normal1],
    );
    expect(apres).toEqual({
      statut: "OUVERT",
      carteNom: "Faucon pèlerin",
      rareteNom: "E2E Mythique",
    });
    // La rareté n'est jamais affichée au public.
    await expect(page.getByText("E2E Mythique")).toHaveCount(0);

    // Revenir sur le code : la carte gagnée, sans nouvelle ouverture.
    await page.reload();
    await expect(page.getByRole("heading", { level: 2, name: "Faucon pèlerin" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Déchirer le booster" })).toHaveCount(0);
    expect(await stockDe("Faucon pèlerin")).toBe(1);
  });

  test("deux ouvertures simultanées du même code : un seul tirage", async ({ browser }) => {
    const pages = await Promise.all(
      [0, 1].map(async () => {
        const p = await (await browser.newContext()).newPage();
        await p.goto(`/cards/boosters/ouvrir/${CODES.normal2}`);
        await expect(p.getByRole("button", { name: "Déchirer le booster" })).toBeVisible();
        return p;
      }),
    );
    await Promise.all(
      pages.map((p) => p.getByRole("button", { name: "Déchirer le booster" }).click()),
    );
    for (const p of pages)
      await expect(p.getByRole("heading", { level: 2, name: "Faucon pèlerin" })).toBeVisible();
    // Dernier exemplaire en stock : tiré une seule fois.
    expect(await stockDe("Faucon pèlerin")).toBe(0);
    const ouvertures = await sql(
      `SELECT id FROM "JournalAudit" WHERE action = 'booster.ouvrir' AND cible = $1`,
      [`CodeBooster:${formate(CODES.normal2)}`],
    );
    expect(ouvertures).toHaveLength(1);
  });

  test("légendaire : carte épuisée, stock inchangé ; code annulé refusé", async ({ page }) => {
    // Faucon pèlerin vient d'être épuisé par les boosters normaux : il deviendrait éligible.
    await sql(`UPDATE "Carte" SET "rareteId" = NULL WHERE nom = 'Faucon pèlerin'`);
    await page.goto(`/cards/boosters/ouvrir/${CODES.legendaire}`);
    await page.getByRole("button", { name: "Déchirer le booster" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Phénix solaire" })).toBeVisible();
    expect(await stockDe("Phénix solaire")).toBe(0);

    await page.goto(`/cards/boosters/ouvrir/${CODES.annule}`);
    await expect(page.getByRole("heading", { level: 1, name: "Code invalide" })).toBeVisible();
    await page.goto(`/cards/boosters/ouvrir/pas-un-code`);
    await expect(page.getByRole("heading", { level: 1, name: "Code invalide" })).toBeVisible();
  });

  test("panel : carte gagnée et rareté, remise journalisée", async ({ page }) => {
    await connexion(page, "Lena Castillo");
    await page.goto("/admin/cards/boosters/ouvertures");
    const tableau = page.getByRole("table", { name: "Boosters ouverts" });
    await expect(tableau).toContainText("Faucon pèlerin");
    await expect(tableau).toContainText("Phénix solaire");
    await expect(tableau).toContainText("E2E Mythique");
    await page
      .getByRole("button", { name: `Carte remise pour le code ${formate(CODES.legendaire)}` })
      .click();
    await expect(tableau).not.toContainText("Phénix solaire");
    await page.getByRole("link", { name: /^Remises/ }).click();
    await expect(page.getByRole("table", { name: "Boosters ouverts" })).toContainText(
      "Phénix solaire",
    );
    const [c] = await sql<{ remise: boolean }>(
      `SELECT "remiseLe" IS NOT NULL AS remise FROM "CodeBooster" WHERE code = $1`,
      [CODES.legendaire],
    );
    expect(c.remise).toBe(true);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
  });
});
