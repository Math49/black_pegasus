import { expect, type Page } from "@playwright/test";
import "dotenv/config";
import { Client } from "pg";

/** Requête SQL directe sur la base de développement (préparation et vérification des tests). */
export async function sql<T>(requete: string, valeurs: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(requete, valeurs)).rows as T[];
  } finally {
    await client.end();
  }
}

/** Connexion de développement avec un compte du seed (nom affiché). */
export async function connexion(page: Page, nom: string) {
  await page.goto("/admin/connexion");
  await page.getByRole("button", { name: new RegExp(`^${nom}`) }).click();
  await expect(page).toHaveURL(/\/admin(\/acces-refuse)?$/);
}

/** Raretés de toutes les cartes (seed), à restaurer après un test de boosters. */
export async function instantaneRaretes() {
  return sql<{ id: string; rareteId: string | null }>(`SELECT id, "rareteId" FROM "Carte"`);
}

export async function restaurerRaretes(lignes: { id: string; rareteId: string | null }[]) {
  for (const l of lignes)
    await sql(`UPDATE "Carte" SET "rareteId" = $2 WHERE id = $1`, [l.id, l.rareteId]);
}

/**
 * Retire la rareté des cartes : seules celles du test entrent dans les boosters. Les raretés
 * tirables par des codes non ouverts (demandes saisies à la main en développement) restent,
 * sinon la garde de réserve bloquerait toute vente.
 */
export async function isolerBoosters() {
  await sql(`UPDATE "Carte" SET "rareteId" = NULL WHERE "rareteId" IS NOT NULL
    AND "rareteId" NOT IN (
      SELECT ch."rareteId" FROM "ChanceBooster" ch
      JOIN "DemandeBooster" d ON d."typeBoosterId" = ch."typeBoosterId"
      JOIN "CodeBooster" c ON c."demandeId" = d.id
      WHERE c.statut = 'A_OUVRIR' AND c.mode = 'NORMAL' AND ch.poids > 0)`);
}

/**
 * Connexion sans l'écran de développement (serveur `next start` local) : crée une session
 * en base pour un compte du seed déjà relié à un utilisateur, puis pose le cookie.
 */
export async function connexionDirecte(page: Page, nom: string) {
  const [c] = await sql<{ userId: string | null }>(
    `SELECT "userId" FROM "Compte" WHERE "nomAffiche" = $1 LIMIT 1`,
    [nom],
  );
  if (!c?.userId)
    throw new Error(`Compte « ${nom} » sans utilisateur : s'y connecter une fois en dev.`);
  const jeton = crypto.randomUUID();
  await sql(
    `INSERT INTO "Session" ("sessionToken", "userId", expires, "updatedAt")
     VALUES ($1, $2, now() + interval '1 hour', now())`,
    [jeton, c.userId],
  );
  const base = new URL(page.url() === "about:blank" ? "http://localhost" : page.url());
  await page
    .context()
    .addCookies([{ name: "authjs.session-token", value: jeton, domain: base.hostname, path: "/" }]);
}

/** Connexion de développement si l'écran la propose, sinon par session directe. */
export async function connexionAuto(page: Page, nom: string) {
  await page.goto("/admin/connexion");
  const bouton = page.getByRole("button", { name: new RegExp(`^${nom}`) });
  if (await bouton.count()) {
    await bouton.click();
    await expect(page).toHaveURL(/\/admin(\/acces-refuse)?$/);
  } else await connexionDirecte(page, nom);
}
