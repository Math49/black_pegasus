import "server-only";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import {
  carteEligible,
  disponibilite,
  estCouleur,
  verifierChances,
  verifierReserveBoosters,
  type CarteBooster,
  type Chance,
  type IntensiteRarete,
  type ModeBooster,
} from "@/domaine/boosters";
import { verifierNouvelOrdre } from "@/domaine/cards";
import { ErreurMetier } from "@/domaine/types";
import type { ImageEnvoyee } from "@/lib/fichiers";
import type { CompteConnecte } from "@/lib/garde";
import { maintenant } from "@/lib/horloge";
import { prisma } from "@/lib/prisma";
import { enTransaction, type Tx } from "@/lib/transaction";
import { journaliser } from "./audit";
import { enregistrerFichier, supprimerFichier } from "./stockage";

// Boosters de Black Pégasus Cards (docs/CONCEPTION-BOOSTERS.md) : réglages, réserve de stock.

/** Client Prisma ou transaction (lectures). */
type Lecteur = Pick<Tx, "carte" | "codeBooster">;

export function revaliderBoosters() {
  revalidatePath("/cards/boosters", "layout");
  revalidatePath("/cards");
  revalidatePath("/admin", "layout");
}

// ── Cartes et réserve ───────────────────────────────────────────────────────

/** Toutes les cartes actives, au format du domaine (rareté, enchère ouverte). */
export async function lireCartesBoosters(db: Lecteur): Promise<
  (CarteBooster & {
    categorieNom: string;
    rareteNom: string | null;
  })[]
> {
  const cartes = await db.carte.findMany({
    where: { supprimeLe: null },
    select: {
      id: true,
      nom: true,
      stock: true,
      visible: true,
      rareteId: true,
      rarete: { select: { nom: true } },
      categorie: { select: { nom: true } },
      _count: { select: { encheres: { where: { statut: "OUVERTE" } } } },
    },
    orderBy: [{ categorie: { ordre: "asc" } }, { ordre: "asc" }, { nom: "asc" }],
  });
  return cartes.map((c) => ({
    id: c.id,
    nom: c.nom,
    stock: c.stock,
    visible: c.visible,
    supprimee: false,
    rareteId: c.rareteId,
    rareteNom: c.rarete?.nom ?? null,
    categorieNom: c.categorie.nom,
    enEnchere: c._count.encheres > 0,
  }));
}

/** Codes de boosters normaux validés et non ouverts : chacun réserve un exemplaire (D4). */
export const codesReserves = (db: Pick<Tx, "codeBooster">) =>
  db.codeBooster.count({ where: { statut: "A_OUVRIR", mode: "NORMAL" } });

/**
 * Garde-fou à appeler à la fin d'une écriture qui peut réduire le stock éligible (vente,
 * enchère, correction de stock, carte masquée ou retirée, rareté retirée) : la transaction
 * échoue si les codes non ouverts ne sont plus couverts.
 */
export async function verifierReserveTx(tx: Tx) {
  const reserves = await codesReserves(tx);
  if (reserves === 0) return;
  const cartes = await lireCartesBoosters(tx);
  const stockEligible = cartes
    .filter((c) => carteEligible(c, "NORMAL"))
    .reduce((t, c) => t + c.stock, 0);
  verifierReserveBoosters(stockEligible, reserves);
}

// ── Lectures du panel ───────────────────────────────────────────────────────

export async function lireReglagesBoosters() {
  await connection();
  const [raretes, types, cartes, reserves] = await Promise.all([
    prisma.rarete.findMany({
      orderBy: [{ ordre: "asc" }, { nom: "asc" }],
      include: { _count: { select: { cartes: { where: { supprimeLe: null } }, chances: true } } },
    }),
    prisma.typeBooster.findMany({
      where: { supprimeLe: null },
      orderBy: [{ ordre: "asc" }, { nom: "asc" }],
      include: { chances: true },
    }),
    lireCartesBoosters(prisma),
    codesReserves(prisma),
  ]);
  // Cartes éligibles par rareté et par mode : signale une rareté vide dans un type.
  const eligibles = (mode: ModeBooster) =>
    Object.fromEntries(
      raretes.map((r) => [
        r.id,
        cartes.filter((c) => c.rareteId === r.id && carteEligible(c, mode)).length,
      ]),
    );
  return {
    raretes,
    types: types.map((t) => ({
      ...t,
      disponibilite: disponibilite(t.mode, cartes, t.mode === "NORMAL" ? reserves : 0),
    })),
    cartes,
    eligibles: { NORMAL: eligibles("NORMAL"), LEGENDAIRE: eligibles("LEGENDAIRE") },
    reserves,
  };
}

// ── Écritures ───────────────────────────────────────────────────────────────

async function ecrire<T>(
  acteur: CompteConnecte,
  action: string,
  cible: string,
  travail: (tx: Tx) => Promise<{ details?: Record<string, string | number | null>; valeur: T }>,
) {
  const valeur = await enTransaction(async (tx) => {
    const r = await travail(tx);
    await journaliser(tx, { compteId: acteur.id, action, cible, details: r.details });
    return r.valeur;
  });
  revaliderBoosters();
  return valeur;
}

export type DonneesRarete = { nom: string; couleur: string; intensite: IntensiteRarete };

export function enregistrerRarete(acteur: CompteConnecte, id: string | null, d: DonneesRarete) {
  return ecrire(acteur, "booster.rarete", id ? `Rarete:${id}` : "Rarete", async (tx) => {
    if (!estCouleur(d.couleur)) throw new ErreurMetier("Couleur inconnue.");
    const doublon = await tx.rarete.findFirst({
      where: { nom: { equals: d.nom, mode: "insensitive" }, ...(id && { id: { not: id } }) },
    });
    if (doublon) throw new ErreurMetier("Une rareté porte déjà ce nom.");
    if (id) {
      if (!(await tx.rarete.findUnique({ where: { id } })))
        throw new ErreurMetier("Rareté introuvable.");
      await tx.rarete.update({ where: { id }, data: d });
    } else {
      const max = await tx.rarete.aggregate({ _max: { ordre: true } });
      await tx.rarete.create({ data: { ...d, ordre: (max._max.ordre ?? 0) + 1 } });
    }
    return { details: { nom: d.nom, intensite: d.intensite }, valeur: undefined };
  });
}

export function supprimerRarete(acteur: CompteConnecte, id: string) {
  return ecrire(acteur, "booster.rarete.supprimer", `Rarete:${id}`, async (tx) => {
    const r = await tx.rarete.findUnique({
      where: { id },
      include: { _count: { select: { cartes: true, chances: true } } },
    });
    if (!r) throw new ErreurMetier("Rareté introuvable.");
    if (r._count.cartes > 0)
      throw new ErreurMetier("Des cartes portent cette rareté : retirez-la d’abord.");
    if (r._count.chances > 0)
      throw new ErreurMetier("Un type de booster utilise cette rareté : modifiez ses chances.");
    await tx.rarete.delete({ where: { id } });
    return { details: { nom: r.nom }, valeur: undefined };
  });
}

export function ordonnerRaretes(acteur: CompteConnecte, ids: readonly string[]) {
  return ecrire(acteur, "booster.rarete.ordre", "Rarete", async (tx) => {
    const existantes = await tx.rarete.findMany({ select: { id: true } });
    verifierNouvelOrdre(
      existantes.map((r) => r.id),
      ids,
    );
    for (const [i, id] of ids.entries())
      await tx.rarete.update({ where: { id }, data: { ordre: i + 1 } });
    return { details: { raretes: ids.length }, valeur: undefined };
  });
}

/** Attribution groupée : la rareté (ou aucune) de plusieurs cartes à la fois. */
export function attribuerRarete(
  acteur: CompteConnecte,
  carteIds: readonly string[],
  rareteId: string | null,
) {
  return ecrire(
    acteur,
    "booster.rarete.cartes",
    rareteId ? `Rarete:${rareteId}` : "Rarete",
    async (tx) => {
      if (carteIds.length === 0) throw new ErreurMetier("Sélectionnez au moins une carte.");
      const rarete = rareteId ? await tx.rarete.findUnique({ where: { id: rareteId } }) : null;
      if (rareteId && !rarete) throw new ErreurMetier("Rareté introuvable.");
      const { count } = await tx.carte.updateMany({
        where: { id: { in: [...carteIds] }, supprimeLe: null },
        data: { rareteId },
      });
      if (count !== carteIds.length)
        throw new ErreurMetier("Carte introuvable : rechargez la page.");
      // Retirer une rareté peut réduire le stock éligible des boosters normaux.
      await verifierReserveTx(tx);
      return { details: { rarete: rarete?.nom ?? "aucune", cartes: count }, valeur: undefined };
    },
  );
}

export type DonneesTypeBooster = {
  nom: string;
  description: string;
  prix: number;
  mode: ModeBooster;
  couleur: string;
  quantiteMaxParDemande: number;
  visible: boolean;
  chances: Chance[];
};

/**
 * Crée ou modifie un type de booster et ses chances. `illustration` : nouvelle image, `null`
 * pour la retirer, `undefined` pour garder l'actuelle.
 */
export async function enregistrerTypeBooster(
  acteur: CompteConnecte,
  id: string | null,
  d: DonneesTypeBooster,
  illustration: ImageEnvoyee | null | undefined,
) {
  const cle = illustration
    ? await enregistrerFichier("photos", illustration.octets, illustration.extension)
    : null;
  let ancienne: string | null = null;
  try {
    await ecrire(acteur, "booster.type", id ? `TypeBooster:${id}` : "TypeBooster", async (tx) => {
      if (!estCouleur(d.couleur)) throw new ErreurMetier("Couleur inconnue.");
      // Une rareté à 0 % n'est pas enregistrée : elle ne compte pas dans le type.
      const chances = d.chances.filter((c) => c.poids > 0);
      verifierChances(chances);
      const connues = await tx.rarete.count({
        where: { id: { in: chances.map((c) => c.rareteId) } },
      });
      if (connues !== chances.length) throw new ErreurMetier("Rareté introuvable : rechargez.");
      const donnees = {
        nom: d.nom,
        description: d.description,
        prix: d.prix,
        mode: d.mode,
        couleur: d.couleur,
        quantiteMaxParDemande: d.quantiteMaxParDemande,
        visible: d.visible,
      };
      const data = { ...donnees, ...(illustration !== undefined && { illustration: cle }) };
      let typeId = id;
      if (id) {
        const avant = await tx.typeBooster.findFirst({ where: { id, supprimeLe: null } });
        if (!avant) throw new ErreurMetier("Type de booster introuvable.");
        if (illustration !== undefined) ancienne = avant.illustration;
        await tx.typeBooster.update({ where: { id }, data });
        await tx.chanceBooster.deleteMany({ where: { typeBoosterId: id } });
      } else {
        const max = await tx.typeBooster.aggregate({ _max: { ordre: true } });
        typeId = (
          await tx.typeBooster.create({ data: { ...data, ordre: (max._max.ordre ?? 0) + 1 } })
        ).id;
      }
      await tx.chanceBooster.createMany({
        data: chances.map((c) => ({
          typeBoosterId: typeId!,
          rareteId: c.rareteId,
          poids: c.poids,
        })),
      });
      return {
        details: {
          nom: d.nom,
          prix: d.prix,
          mode: d.mode,
          chances: chances.map((c) => `${c.rareteId}:${c.poids}`).join(" "),
        },
        valeur: undefined,
      };
    });
  } catch (e) {
    if (cle) await supprimerFichier(cle);
    throw e;
  }
  if (ancienne && ancienne !== cle) await supprimerFichier(ancienne);
}

/** Un type déjà demandé est retiré (suppression logique) ; sinon il est supprimé. */
export async function supprimerTypeBooster(acteur: CompteConnecte, id: string) {
  const instant = await maintenant();
  return ecrire(acteur, "booster.type.supprimer", `TypeBooster:${id}`, async (tx) => {
    const t = await tx.typeBooster.findFirst({
      where: { id, supprimeLe: null },
      include: { _count: { select: { demandes: true } } },
    });
    if (!t) throw new ErreurMetier("Type de booster introuvable.");
    if (t._count.demandes > 0)
      await tx.typeBooster.update({ where: { id }, data: { supprimeLe: instant, visible: false } });
    else await tx.typeBooster.delete({ where: { id } });
    return { details: { nom: t.nom }, valeur: undefined };
  });
}

export function ordonnerTypesBooster(acteur: CompteConnecte, ids: readonly string[]) {
  return ecrire(acteur, "booster.type.ordre", "TypeBooster", async (tx) => {
    const existants = await tx.typeBooster.findMany({
      where: { supprimeLe: null },
      select: { id: true },
    });
    verifierNouvelOrdre(
      existants.map((t) => t.id),
      ids,
    );
    for (const [i, id] of ids.entries())
      await tx.typeBooster.update({ where: { id }, data: { ordre: i + 1 } });
    return { details: { types: ids.length }, valeur: undefined };
  });
}
