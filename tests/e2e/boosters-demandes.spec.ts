import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { connexion, instantaneRaretes, isolerBoosters, restaurerRaretes, sql } from "./outils";

// Phase B-3 : demandes publiques, validation (codes, recette BPB), refus, annulation, réserve.

const TYPE = "e2e-b3-type";
const RARETE = "e2e-b3-rarete";
const CLIENT = { prenom: "Ada", nom: "Boosterienne" };
const CARTES = ["Faucon pèlerin", "Loup des neiges"];

let stocks: { nom: string; stock: number }[] = [];
let raretes: Awaited<ReturnType<typeof instantaneRaretes>> = [];
let compteurBpb: number | null = null;
let compteursSemaines: { id: string; compteurOperations: number }[] = [];

// Seules les données du test sont retirées : les demandes saisies à la main restent.
const DU_TEST = `SELECT id FROM "DemandeBooster" WHERE "typeBoosterId" = '${TYPE}'`;

async function nettoyer() {
  await sql(`DELETE FROM "Mouvement" WHERE "demandeBoosterId" IN (${DU_TEST})
    AND "annuleMouvementId" IS NOT NULL`);
  await sql(`DELETE FROM "Mouvement" WHERE "demandeBoosterId" IN (${DU_TEST})`);
  await sql(`DELETE FROM "CodeBooster" WHERE "demandeId" IN (${DU_TEST})`);
  await sql(`DELETE FROM "DemandeBooster" WHERE "typeBoosterId" = '${TYPE}'`);
  await sql(`DELETE FROM "TypeBooster" WHERE id = '${TYPE}'`);
  await sql(`UPDATE "Carte" SET "rareteId" = NULL WHERE "rareteId" = '${RARETE}'`);
  await sql(`DELETE FROM "Rarete" WHERE id = '${RARETE}'`);
  await sql(`DELETE FROM "JournalAudit" WHERE action LIKE 'booster.%' OR action LIKE 'cards.%'`);
}

async function demander(page: Page, quantite: number) {
  await page.goto("/cards/boosters");
  await page.getByRole("button", { name: /^E2E Éclat,/ }).click();
  await page.getByRole("button", { name: "Acheter E2E Éclat" }).click();
  const form = page.getByRole("form", { name: "Demande de booster E2E Éclat" });
  await form.getByLabel("Prénom").fill(CLIENT.prenom);
  await form.getByLabel("Nom", { exact: true }).fill(CLIENT.nom);
  await form.getByLabel("Téléphone en jeu").fill("5550142");
  await form.getByLabel("Nombre de boosters").selectOption(String(quantite));
  await form.getByRole("button", { name: "Envoyer ma demande" }).click();
  await expect(page.getByRole("status")).toContainText("Demande transmise");
}

const disponibles = async () => {
  const [{ n }] = await sql<{ n: number }>(
    `SELECT (SELECT COALESCE(SUM(stock), 0) FROM "Carte" WHERE "rareteId" = '${RARETE}')
      - (SELECT count(*) FROM "CodeBooster" WHERE statut = 'A_OUVRIR' AND mode = 'NORMAL'
         AND "demandeId" IN (${DU_TEST})) AS n`,
  );
  return Number(n);
};

test.describe("demandes de boosters", () => {
  // Adresse fictive par test : le quota de 5 demandes par adresse ne bloque pas les relances.
  test.beforeEach(async ({ page }) => {
    await page.setExtraHTTPHeaders({
      "x-forwarded-for": `2001:db8::${randomBytes(2).toString("hex")}:${randomBytes(2).toString("hex")}`,
    });
  });

  test.beforeAll(async () => {
    await nettoyer();
    raretes = await instantaneRaretes();
    await isolerBoosters();
    stocks = await sql(`SELECT nom, stock FROM "Carte" WHERE nom = ANY($1)`, [CARTES]);
    compteurBpb =
      (await sql<{ valeur: number }>(`SELECT valeur FROM "Compteur" WHERE cle = 'BPB-2026'`))[0]
        ?.valeur ?? null;
    compteursSemaines = await sql(`SELECT id, "compteurOperations" FROM "Semaine"`);
    await sql(
      `INSERT INTO "Rarete" (id, nom, couleur, intensite, ordre)
       VALUES ('${RARETE}', 'E2E Rare', 'bleu', 'BRILLANT', 99)`,
    );
    await sql(`UPDATE "Carte" SET "rareteId" = '${RARETE}', stock = 2 WHERE nom = ANY($1)`, [
      CARTES,
    ]);
    await sql(
      `INSERT INTO "TypeBooster" (id, nom, description, prix, mode, couleur, "quantiteMaxParDemande", ordre)
       VALUES ('${TYPE}', 'E2E Éclat', 'Une carte en stock.', 500, 'NORMAL', 'violet', 5, 99)`,
    );
    await sql(`INSERT INTO "ChanceBooster" VALUES ('${TYPE}', '${RARETE}', 10000)`);
  });
  test.afterAll(async () => {
    await restaurerRaretes(raretes);
    await nettoyer();
    for (const c of stocks)
      await sql(`UPDATE "Carte" SET stock = $2 WHERE nom = $1`, [c.nom, c.stock]);
    if (compteurBpb === null) await sql(`DELETE FROM "Compteur" WHERE cle = 'BPB-2026'`);
    else await sql(`UPDATE "Compteur" SET valeur = $1 WHERE cle = 'BPB-2026'`, [compteurBpb]);
    for (const s of compteursSemaines)
      await sql(`UPDATE "Semaine" SET "compteurOperations" = $2 WHERE id = $1`, [
        s.id,
        s.compteurOperations,
      ]);
  });

  test("demande publique → validation : codes, recette BPB, réserve de stock", async ({ page }) => {
    await demander(page, 3);
    const [d] = await sql<{ id: string; statut: string; montant: number; telephone: string }>(
      `SELECT id, statut, montant, telephone FROM "DemandeBooster" WHERE nom = $1`,
      [CLIENT.nom],
    );
    expect(d).toMatchObject({ statut: "NOUVELLE", montant: 1500, telephone: "555-0142" });
    // Ni nom ni téléphone dans le journal public.
    const [journal] = await sql<{ details: Record<string, unknown> }>(
      `SELECT details FROM "JournalAudit" WHERE action = 'booster.demande'`,
    );
    expect(JSON.stringify(journal.details)).not.toContain(CLIENT.nom);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([]);

    await connexion(page, "Lena Castillo");
    await page.goto("/admin/cards/boosters");
    const fiche = page.getByRole("article", { name: `Demande de ${CLIENT.prenom} ${CLIENT.nom}` });
    await expect(fiche).toContainText("3 × E2E Éclat");
    await expect(fiche).toContainText("$1 500");
    const axePanel = await new AxeBuilder({ page }).analyze();
    expect(axePanel.violations.map((v) => `${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
    // Mobile : aucun débordement horizontal des écrans boosters du panel.
    await page.setViewportSize({ width: 375, height: 812 });
    for (const url of ["/admin/cards/boosters", "/admin/cards/boosters/ouvertures"]) {
      await page.goto(url);
      const deborde = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(deborde, url).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/admin/cards/boosters");
    await fiche.getByRole("button", { name: "Valider le paiement" }).click();
    await page.getByRole("button", { name: "Valider et générer les codes" }).click();
    await expect(fiche).toHaveCount(0);

    const codes = await sql<{ code: string; statut: string }>(
      `SELECT code, statut FROM "CodeBooster" WHERE "demandeId" = $1`,
      [d.id],
    );
    expect(codes).toHaveLength(3);
    expect(codes.every((c) => /^[A-HJ-NP-Z2-9]{12}$/.test(c.code))).toBe(true);
    const mouvements = await sql<{ categorie: string; montant: number; filiale: string }>(
      `SELECT categorie, montant, filiale FROM "Mouvement" WHERE "demandeBoosterId" = $1`,
      [d.id],
    );
    expect(mouvements).toEqual([{ categorie: "VENTE_BOOSTERS", montant: 1500, filiale: "BPC" }]);
    expect(await disponibles()).toBe(1);

    await page.goto("/admin/cards/boosters?statut=validee");
    const validee = page.getByRole("article", {
      name: `Demande de ${CLIENT.prenom} ${CLIENT.nom}`,
    });
    await expect(validee).toContainText(/BPB-2026-\d{4}/);
    await expect(validee.getByRole("button", { name: /^Copier le code / })).toHaveCount(3);
    // Un gestionnaire n'annule pas de code.
    await expect(validee.getByRole("button", { name: /^Annuler le code/ })).toHaveCount(0);
    const [numero] = await sql<{ numero: string }>(
      `SELECT numero FROM "DemandeBooster" WHERE id = $1`,
      [d.id],
    );
    await page.goto("/admin/comptabilite");
    await expect(page.getByRole("link", { name: numero.numero })).toBeVisible();

    // Réserve : les 3 exemplaires réservés ne se vendent pas (4 en stock, 3 réservés).
    await page.goto("/admin/cards");
    await page.getByLabel("Rechercher dans tout le catalogue").fill("Faucon");
    await page.getByRole("button", { name: "Retirer un exemplaire de Faucon pèlerin" }).click();
    await expect(page.getByText(/réservés par/)).toHaveCount(0);
    await page.getByRole("button", { name: "Retirer un exemplaire de Faucon pèlerin" }).click();
    await expect(page.getByText(/réservés par 3 boosters non ouverts/)).toBeVisible();
    const [faucon] = await sql<{ stock: number }>(
      `SELECT stock FROM "Carte" WHERE nom = 'Faucon pèlerin'`,
    );
    expect(faucon.stock).toBe(1);
    expect(await disponibles()).toBe(0);

    // Plus rien de disponible : le booster s'affiche épuisé.
    await page.goto("/cards/boosters");
    await page.getByRole("button", { name: /^E2E Éclat,.*épuisé$/ }).click();
    await expect(page.getByRole("button", { name: "E2E Éclat : épuisé" })).toBeDisabled();
  });

  test("annulation d'un code (administrateur) : contre-passation et nouvelle recette", async ({
    page,
  }) => {
    const [d] = await sql<{ id: string }>(
      `SELECT id FROM "DemandeBooster" WHERE nom = $1 AND statut = 'VALIDEE'`,
      [CLIENT.nom],
    );
    await connexion(page, "Vincent Moretti");
    await page.goto("/admin/cards/boosters?statut=validee");
    const fiche = page.getByRole("article", { name: `Demande de ${CLIENT.prenom} ${CLIENT.nom}` });
    // Le code ne chevauche ni ses boutons (Copier, Annuler) ni le bord, à toute largeur.
    const chevauchements = () =>
      fiche.locator("li").evaluateAll(
        (lignes) =>
          lignes.filter((li) => {
            const texte = document.createRange();
            texte.selectNodeContents(li.querySelector(".chiffres")!);
            const code = texte.getBoundingClientRect();
            const surBouton = [...li.querySelectorAll("button")].some((b) => {
              const r = b.getBoundingClientRect();
              return (
                code.right > r.left &&
                code.left < r.right &&
                code.bottom > r.top &&
                code.top < r.bottom
              );
            });
            return code.right > li.getBoundingClientRect().right + 0.5 || surBouton;
          }).length,
      );
    await expect(fiche.locator("li")).toHaveCount(3);
    for (const largeur of [1280, 1000, 768, 375]) {
      await page.setViewportSize({ width: largeur, height: 800 });
      expect(await chevauchements(), `largeur ${largeur}`).toBe(0);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await fiche
      .getByRole("button", { name: /^Annuler le code/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Annuler et rembourser" }).click();
    await expect(fiche.getByRole("button", { name: /^Copier le code / })).toHaveCount(2);
    const mouvements = await sql<{ sens: string; montant: number; contre: boolean }>(
      `SELECT sens, montant, "annuleMouvementId" IS NOT NULL AS contre FROM "Mouvement"
       WHERE "demandeBoosterId" = $1 ORDER BY numero`,
      [d.id],
    );
    expect(mouvements).toEqual([
      { sens: "ENTREE", montant: 1500, contre: false },
      { sens: "SORTIE", montant: 1500, contre: true },
      { sens: "ENTREE", montant: 1000, contre: false },
    ]);
    expect(await disponibles()).toBe(1);
  });

  test("refus avec motif ; quantité au-delà du disponible refusée", async ({ page }) => {
    await demander(page, 1);
    await connexion(page, "Lena Castillo");
    await page.goto("/admin/cards/boosters");
    const fiche = page.getByRole("article", { name: `Demande de ${CLIENT.prenom} ${CLIENT.nom}` });
    await fiche.getByRole("button", { name: "Refuser" }).click();
    await page.getByLabel("Motif (facultatif, interne)").fill("Client injoignable");
    await page.getByRole("button", { name: "Refuser la demande" }).click();
    await expect(fiche).toHaveCount(0);
    await page.goto("/admin/cards/boosters?statut=refusee");
    await expect(
      page.getByRole("article", { name: `Demande de ${CLIENT.prenom} ${CLIENT.nom}` }),
    ).toContainText("motif : Client injoignable");

    // Formulaire forcé au-delà de la disponibilité : le serveur refuse.
    await page.goto("/cards/boosters");
    await page.getByRole("button", { name: /^E2E Éclat,/ }).click();
    await page.getByRole("button", { name: "Acheter E2E Éclat" }).click();
    const form = page.getByRole("form", { name: "Demande de booster E2E Éclat" });
    await form.getByLabel("Prénom").fill(CLIENT.prenom);
    await form.getByLabel("Nom", { exact: true }).fill(CLIENT.nom);
    await form.getByLabel("Téléphone en jeu").fill("5550142");
    await form.getByLabel("Nombre de boosters").evaluate((s: HTMLSelectElement) => {
      s.add(new Option("4", "4"));
      s.value = "4";
    });
    await form.getByRole("button", { name: "Envoyer ma demande" }).click();
    await expect(form.getByRole("alert")).toContainText("1 booster au maximum");
  });
});
