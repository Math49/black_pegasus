import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { connexionAuto, sql } from "./outils";

// Phase D-4 : annonces Discord, serveurs, bouton « S'abonner ».

const GUILDE = "900000000000000077";
const SALON = "900000000000000076";
const NOM = "E2E D4 Serveur";
const CARTE = "Pégase d’ébène";

let etatInitial: { actif: boolean; annonceeLe: Date | null }[] = [];

async function nettoyer() {
  await sql(
    `DELETE FROM "EvenementDiscord" WHERE "annonceId" IN
    (SELECT id FROM "Annonce" WHERE "carteIds"::text LIKE
      '%' || (SELECT id FROM "Carte" WHERE nom = $1) || '%')`,
    [CARTE],
  );
  await sql(
    `DELETE FROM "Annonce" WHERE "carteIds"::text LIKE
    '%' || (SELECT id FROM "Carte" WHERE nom = $1) || '%'`,
    [CARTE],
  );
  await sql(`DELETE FROM "ServeurDiscord" WHERE "guildId" = $1`, [GUILDE]);
  await sql(`DELETE FROM "JournalAudit" WHERE action LIKE 'discord.annonce%'
    OR action LIKE 'discord.serveur%'`);
}

async function botActif(actif: boolean) {
  await sql(`UPDATE "ParametresDiscord" SET actif = $1 WHERE id = 1`, [actif]);
}

test.describe("Discord", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    etatInitial = await sql(
      `SELECT p.actif, c."annonceeLe" FROM "ParametresDiscord" p, "Carte" c
       WHERE p.id = 1 AND c.nom = $1`,
      [CARTE],
    );
    await nettoyer();
  });
  test.afterAll(async () => {
    await nettoyer();
    const [e] = etatInitial;
    if (e) {
      await botActif(e.actif);
      await sql(`UPDATE "Carte" SET "annonceeLe" = $2 WHERE nom = $1`, [CARTE, e.annonceeLe]);
    }
  });

  test("bouton « S'abonner » masqué si le bot est désactivé", async ({ page }) => {
    await botActif(false);
    await page.goto("/cards/boosters");
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByRole("link", { name: /S’abonner sur Discord/ })).toHaveCount(0);

    test.skip(!process.env.AUTH_DISCORD_ID, "AUTH_DISCORD_ID absent : pas de lien d'invitation");
    await botActif(true);
    await page.reload();
    const liens = page.getByRole("link", { name: /S’abonner sur Discord/ });
    await expect(liens).toHaveCount(2); // encart de la page + pied de page
    await expect(liens.first()).toHaveAttribute(
      "href",
      /^https:\/\/discord\.com\/oauth2\/authorize\?client_id=\d+&permissions=52224&scope=bot\+applications\.commands$/,
    );
  });

  test("annonce de cartes : brouillon, envoi, événement", async ({ page }) => {
    await botActif(true);
    await sql(`UPDATE "Carte" SET "annonceeLe" = NULL WHERE nom = $1`, [CARTE]);
    await sql(
      `INSERT INTO "ServeurDiscord" ("guildId", nom, membres, "ajouteLe") VALUES ($1, $2, 12, now())`,
      [GUILDE, NOM],
    );
    await sql(
      `INSERT INTO "AbonnementServeur" ("guildId", type, "salonId", actif, "modifieLe")
       VALUES ($1, 'NOUVELLES_CARTES', $2, true, now())`,
      [GUILDE, SALON],
    );

    await connexionAuto(page, "Vincent Moretti");
    await page.goto("/admin/discord");
    await page.getByRole("button", { name: "Nouvelle annonce" }).click();
    await page.getByRole("checkbox", { name: new RegExp(CARTE) }).check();
    await expect(page.getByLabel("Aperçu du message Discord")).toContainText(
      `Nouvelle carte : ${CARTE}`,
    );
    await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await expect(page.getByText("Brouillon enregistré.")).toBeVisible();

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    await page.getByRole("button", { name: /^Envoyer à \d+ serveurs?$/ }).click();
    const modale = page.getByRole("dialog", { name: "Envoyer l’annonce ?" });
    await modale.getByRole("button", { name: "Envoyer", exact: true }).click();
    await expect(page.getByRole("region", { name: "Annonces envoyées" })).toContainText(
      "Nouvelles cartes · 1 carte",
    );

    const evenements = await sql<{ type: string }>(
      `SELECT e.type FROM "EvenementDiscord" e JOIN "Annonce" a ON a.id = e."annonceId"
       WHERE a.statut = 'ENVOYEE' AND a."carteIds"::text LIKE
         '%' || (SELECT id FROM "Carte" WHERE nom = $1) || '%'`,
      [CARTE],
    );
    expect(evenements).toEqual([{ type: "NOUVELLES_CARTES" }]);
    const [carte] = await sql<{ annonceeLe: Date | null }>(
      `SELECT "annonceeLe" FROM "Carte" WHERE nom = $1`,
      [CARTE],
    );
    expect(carte.annonceeLe).not.toBeNull();
  });

  test("serveurs : blocage puis déblocage", async ({ page }) => {
    await connexionAuto(page, "Vincent Moretti");
    await page.goto("/admin/discord/serveurs");
    const ligne = page.getByRole("listitem").filter({ hasText: NOM });
    await expect(ligne).toContainText("Reçoit : Nouvelles cartes");

    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);

    await ligne.getByRole("button", { name: "Bloquer" }).click();
    await page
      .getByRole("dialog", { name: `Bloquer « ${NOM} » ?` })
      .getByRole("button", { name: "Bloquer" })
      .click();
    await expect(page.getByRole("listitem").filter({ hasText: NOM })).toHaveCount(0);
    const [s] = await sql<{ bloque: boolean }>(
      `SELECT bloque FROM "ServeurDiscord" WHERE "guildId" = $1`,
      [GUILDE],
    );
    expect(s.bloque).toBe(true);

    await page.goto("/admin/discord/serveurs?filtre=bloques");
    await page
      .getByRole("listitem")
      .filter({ hasText: NOM })
      .getByRole("button", { name: "Débloquer" })
      .click();
    await expect(page.getByRole("listitem").filter({ hasText: NOM })).toHaveCount(0);
  });
});
