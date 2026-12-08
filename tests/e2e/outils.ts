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
