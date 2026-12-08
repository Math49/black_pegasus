import "server-only";
import { randomInt } from "node:crypto";
import { TZDate } from "@date-fns/tz";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import {
  carteEligible,
  disponibilite,
  estCouleur,
  formaterCode,
  genererCode,
  montantDemande,
  motifVenteBoosters,
  quantiteMaxDemande,
  tirerCarte,
  verifierChances,
  verifierQuantite,
  verifierReserveBoosters,
  type CarteBooster,
  type DemandeBoosterSaisie,
  raretesTirables,
  type Chance,
  type Reserve,
  type IntensiteRarete,
  type ModeBooster,
} from "@/domaine/boosters";
import { verifierNouvelOrdre } from "@/domaine/cards";
import { preparerContrePassation } from "@/domaine/comptabilite";
import { cleCompteurBoosters, numeroDemandeBooster } from "@/domaine/numerotation";
import { ErreurMetier } from "@/domaine/types";
import type { ImageEnvoyee } from "@/lib/fichiers";
import type { CompteConnecte } from "@/lib/garde";
import { maintenant } from "@/lib/horloge";
import { prisma } from "@/lib/prisma";
import { enTransaction, type Tx } from "@/lib/transaction";
import {
  suiviDemandeBooster,
  suiviRemise,
  valeursDemandeBooster,
  valeursOuvertureBooster,
} from "@/domaine/discord";
import { nomCompte } from "@/domaine/comptes";
import { journaliser } from "./audit";
import { publierEvenementTx, suivreEvenementTx } from "./discordFile";
import { inscrireMouvement, lireRegles } from "./mouvements";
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

/**
 * Verrou de la réserve de stock des boosters, tenu jusqu'à la fin de la transaction : les
 * validations, ouvertures, ventes et corrections de stock s'enchaînent sans se croiser.
 */
export const verrouReserve = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(4247)`;

/**
 * Garde-fou à appeler à la fin d'une écriture qui peut réduire le stock éligible (vente,
 * enchère, correction de stock, carte masquée ou retirée, rareté retirée) : la transaction
 * échoue si les codes non ouverts ne sont plus couverts.
 */
export async function verifierReserveTx(tx: Tx) {
  await verrouReserve(tx);
  const reserves = await lireReserves(tx);
  if (reserves.length === 0) return;
  verifierReserveBoosters(await lireCartesBoosters(tx), reserves);
}

/**
 * Codes normaux non ouverts, regroupés par type avec les raretés que ce type peut tirer
 * (chances actuelles).
 */
export async function lireReserves(db: Pick<Tx, "codeBooster" | "chanceBooster">) {
  const codes = await db.codeBooster.findMany({
    where: { statut: "A_OUVRIR", mode: "NORMAL" },
    select: { demande: { select: { typeBoosterId: true } } },
  });
  const parType = new Map<string, number>();
  for (const c of codes)
    parType.set(c.demande.typeBoosterId, (parType.get(c.demande.typeBoosterId) ?? 0) + 1);
  if (parType.size === 0) return [];
  const chances = await db.chanceBooster.findMany({
    where: { typeBoosterId: { in: [...parType.keys()] } },
  });
  return [...parType].map(([typeId, n]): Reserve => ({
    typeId,
    raretes: raretesTirables(chances.filter((c) => c.typeBoosterId === typeId)),
    codes: n,
  }));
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
    lireReserves(prisma),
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
      disponibilite: disponibilite(t.mode, t.chances, cartes, reserves),
    })),
    cartes,
    eligibles: { NORMAL: eligibles("NORMAL"), LEGENDAIRE: eligibles("LEGENDAIRE") },
    reserves: reserves.reduce((n, x) => n + x.codes, 0),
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
  quantiteMaxParDemande: number;
  visible: boolean;
  chances: Chance[];
};

/** Teinte des tranches du sachet en 3D, le visuel importé couvrant la face. */
const couleurParMode = (mode: ModeBooster) => (mode === "LEGENDAIRE" ? "or" : "violet");

/**
 * Crée ou modifie un type de booster et ses chances. `illustration` : visuel du sachet,
 * obligatoire à la création ; `undefined` en modification pour garder l'actuel.
 */
export async function enregistrerTypeBooster(
  acteur: CompteConnecte,
  id: string | null,
  d: DonneesTypeBooster,
  illustration: ImageEnvoyee | undefined,
) {
  if (!id && !illustration) throw new ErreurMetier("Visuel du booster : importez une image.");
  const cle = illustration
    ? await enregistrerFichier("photos", illustration.octets, illustration.extension)
    : null;
  let ancienne: string | null = null;
  try {
    await ecrire(acteur, "booster.type", id ? `TypeBooster:${id}` : "TypeBooster", async (tx) => {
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
        couleur: couleurParMode(d.mode),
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

// ── Site public : boosters proposés ─────────────────────────────────────────

/** Types visibles, avec leur disponibilité et la quantité maximale d'une demande. */
export async function lireBoostersPublics() {
  await connection();
  const [types, cartes, reserves] = await Promise.all([
    prisma.typeBooster.findMany({
      where: { visible: true, supprimeLe: null },
      orderBy: [{ ordre: "asc" }, { nom: "asc" }],
      select: {
        id: true,
        nom: true,
        description: true,
        prix: true,
        mode: true,
        couleur: true,
        illustration: true,
        quantiteMaxParDemande: true,
        chances: { select: { rareteId: true, poids: true } },
      },
    }),
    lireCartesBoosters(prisma),
    lireReserves(prisma),
  ]);
  // Aucune rareté ni chance n'est exposée au public (D3) : elles ne quittent pas ce service.
  return types.map(({ chances, ...t }) => {
    const d = disponibilite(t.mode, chances, cartes, reserves);
    return { ...t, disponibilite: d, quantiteMax: quantiteMaxDemande(t.quantiteMaxParDemande, d) };
  });
}

/** Demande publique : revérifie la visibilité, la disponibilité et la quantité au dépôt. */
export async function recevoirDemandeBooster(d: DemandeBoosterSaisie) {
  const instant = await maintenant();
  await enTransaction(async (tx) => {
    const cards = await tx.filiale.findUnique({ where: { code: "BPC" } });
    if (!cards?.visible) throw new ErreurMetier("Les boosters sont indisponibles pour le moment.");
    const type = await tx.typeBooster.findFirst({
      where: { id: d.typeBoosterId, visible: true, supprimeLe: null },
      include: { chances: true },
    });
    if (!type) throw new ErreurMetier("Ce booster n’est plus proposé.");
    const dispo = disponibilite(
      type.mode,
      type.chances,
      await lireCartesBoosters(tx),
      await lireReserves(tx),
    );
    verifierQuantite(d.quantite, quantiteMaxDemande(type.quantiteMaxParDemande, dispo));
    const demande = await tx.demandeBooster.create({
      data: {
        typeBoosterId: type.id,
        typeNom: type.nom,
        mode: type.mode,
        prixUnitaire: type.prix,
        quantite: d.quantite,
        montant: montantDemande(type.prix, d.quantite),
        prenom: d.prenom,
        nom: d.nom,
        telephone: d.telephone,
        creeLe: instant,
      },
    });
    // Le journal public ne recopie ni le nom ni le téléphone.
    await journaliser(tx, {
      compteId: null,
      action: "booster.demande",
      cible: `DemandeBooster:${demande.id}`,
      details: { type: type.nom, quantite: d.quantite },
    });
    await publierEvenementTx(tx, {
      type: "DEMANDE_BOOSTER",
      cible: `DemandeBooster:${demande.id}`,
      donnees: { elements: [valeursDemandeBooster(demande)] },
    });
  });
  revaliderBoosters();
}

// ── Panel : demandes ────────────────────────────────────────────────────────

export type StatutFiltreDemandes = "NOUVELLE" | "VALIDEE" | "REFUSEE";

export async function lireDemandesBoosters(statut: StatutFiltreDemandes) {
  await connection();
  const [demandes, compteurs] = await Promise.all([
    prisma.demandeBooster.findMany({
      where: { statut },
      orderBy: statut === "NOUVELLE" ? { creeLe: "asc" } : { traiteeLe: "desc" },
      take: 200,
      include: {
        traiteePar: { select: { nomRp: true, nomAffiche: true, pseudo: true, discordId: true } },
        codes: { orderBy: { id: "asc" } },
        mouvements: { select: { semaine: { select: { statut: true } }, annulePar: true } },
      },
    }),
    prisma.demandeBooster.groupBy({ by: ["statut"], _count: true }),
  ]);
  return {
    demandes,
    compteurs: Object.fromEntries(compteurs.map((c) => [c.statut, c._count])) as Partial<
      Record<StatutFiltreDemandes, number>
    >,
  };
}

/** Recette de la demande encore active (ni contre-passée, ni contre-passation). */
const recetteActive = (tx: Tx, demandeId: string) =>
  tx.mouvement.findFirst({
    where: { demandeBoosterId: demandeId, annuleMouvementId: null, annulePar: null },
    include: { semaine: true },
  });

/** Code inédit (la collision est improbable, mais vérifiée). */
async function nouveauCode(tx: Tx, dejaTires: Set<string>) {
  for (;;) {
    const code = genererCode(randomInt);
    if (!dejaTires.has(code) && !(await tx.codeBooster.findUnique({ where: { code } }))) {
      dejaTires.add(code);
      return code;
    }
  }
}

/**
 * Validation (le client a payé en jeu) : contrôle de disponibilité, n° BPB, recette au
 * registre, un code par booster (D4, D5, D13).
 */
export async function validerDemandeBooster(acteur: CompteConnecte, id: string) {
  const instant = await maintenant();
  const numero = await enTransaction(async (tx) => {
    await verrouReserve(tx);
    await tx.$queryRaw`SELECT id FROM "DemandeBooster" WHERE id = ${id} FOR UPDATE`;
    const d = await tx.demandeBooster.findUnique({ where: { id } });
    if (!d) throw new ErreurMetier("Demande introuvable.");
    if (d.statut !== "NOUVELLE") throw new ErreurMetier("Cette demande a déjà été traitée.");
    const type = await tx.typeBooster.findUnique({
      where: { id: d.typeBoosterId },
      include: { chances: true },
    });
    if (!type) throw new ErreurMetier("Type de booster introuvable.");
    // La disponibilité se mesure maintenant, pas au dépôt de la demande.
    const dispo = disponibilite(
      d.mode,
      type.chances,
      await lireCartesBoosters(tx),
      await lireReserves(tx),
    );
    if (!dispo.achetable)
      throw new ErreurMetier("Ce booster est épuisé : refusez la demande ou ajoutez du stock.");
    if (dispo.restant !== null && d.quantite > dispo.restant)
      throw new ErreurMetier(
        `Seulement ${dispo.restant} booster${dispo.restant > 1 ? "s" : ""} disponible${dispo.restant > 1 ? "s" : ""} : refusez la demande ou ajoutez du stock.`,
      );

    const regles = await lireRegles(tx);
    const annee = new TZDate(instant.getTime(), regles.fuseau).getFullYear();
    const compteur = await tx.compteur.upsert({
      where: { cle: cleCompteurBoosters(annee) },
      create: { cle: cleCompteurBoosters(annee), valeur: 1 },
      update: { valeur: { increment: 1 } },
    });
    const numero = numeroDemandeBooster(annee, compteur.valeur);
    const tires = new Set<string>();
    const codes: string[] = [];
    for (let i = 0; i < d.quantite; i++) codes.push(await nouveauCode(tx, tires));
    await tx.demandeBooster.update({
      where: { id },
      data: {
        numero,
        statut: "VALIDEE",
        traiteeLe: instant,
        traiteeParId: acteur.id,
        codes: { create: codes.map((code) => ({ code, mode: d.mode })) },
      },
    });
    const mouvement = await inscrireMouvement(
      tx,
      {
        date: instant,
        sens: "ENTREE",
        categorie: "VENTE_BOOSTERS",
        montant: d.montant,
        motif: motifVenteBoosters({
          quantite: d.quantite,
          typeNom: d.typeNom,
          prenom: d.prenom,
          nom: d.nom,
        }),
        automatique: true,
        filiale: "BPC",
        saisiParId: acteur.id,
      },
      regles.fuseau,
    );
    await tx.mouvement.update({ where: { id: mouvement.id }, data: { demandeBoosterId: id } });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "booster.valider",
      cible: `DemandeBooster:${numero}`,
      details: { type: d.typeNom, quantite: d.quantite, montant: d.montant },
    });
    await suivreEvenementTx(
      tx,
      "DEMANDE_BOOSTER",
      `DemandeBooster:${id}`,
      suiviDemandeBooster("VALIDEE", nomCompte(acteur), numero),
    );
    return numero;
  });
  revaliderBoosters();
  return { numero };
}

export async function refuserDemandeBooster(
  acteur: CompteConnecte,
  id: string,
  motif: string | null,
) {
  const instant = await maintenant();
  await enTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "DemandeBooster" WHERE id = ${id} FOR UPDATE`;
    const d = await tx.demandeBooster.findUnique({ where: { id } });
    if (!d) throw new ErreurMetier("Demande introuvable.");
    if (d.statut !== "NOUVELLE") throw new ErreurMetier("Cette demande a déjà été traitée.");
    await tx.demandeBooster.update({
      where: { id },
      data: { statut: "REFUSEE", motifRefus: motif, traiteeLe: instant, traiteeParId: acteur.id },
    });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "booster.refuser",
      cible: `DemandeBooster:${id}`,
      details: { type: d.typeNom, quantite: d.quantite, motif },
    });
    await suivreEvenementTx(
      tx,
      "DEMANDE_BOOSTER",
      `DemandeBooster:${id}`,
      suiviDemandeBooster("REFUSEE", nomCompte(acteur)),
    );
  });
  revaliderBoosters();
}

/**
 * Annulation d'un code non ouvert (administrateur) : la recette de la demande est
 * contre-passée puis réinscrite pour les codes restants, ce qui rembourse exactement un
 * booster. Refusée si la recette appartient à une semaine clôturée.
 */
export async function annulerCodeBooster(acteur: CompteConnecte, codeId: string) {
  const instant = await maintenant();
  await enTransaction(async (tx) => {
    await verrouReserve(tx);
    await tx.$queryRaw`SELECT id FROM "CodeBooster" WHERE id = ${codeId} FOR UPDATE`;
    const code = await tx.codeBooster.findUnique({
      where: { id: codeId },
      include: { demande: { include: { codes: true } } },
    });
    if (!code) throw new ErreurMetier("Code introuvable.");
    if (code.statut === "OUVERT") throw new ErreurMetier("Ce booster a déjà été ouvert.");
    if (code.statut === "ANNULE") throw new ErreurMetier("Ce code est déjà annulé.");
    const d = code.demande;
    const recette = await recetteActive(tx, d.id);
    if (!recette) throw new ErreurMetier("Recette de la demande introuvable.");
    if (recette.semaine.statut === "CLOTUREE")
      throw new ErreurMetier(
        "La recette appartient à une semaine clôturée : remboursez par un mouvement au solde.",
      );
    const regles = await lireRegles(tx);
    const inverse = await inscrireMouvement(
      tx,
      {
        ...preparerContrePassation(recette, false),
        date: instant,
        automatique: true,
        filiale: recette.filiale,
        saisiParId: acteur.id,
      },
      regles.fuseau,
    );
    await tx.mouvement.update({ where: { id: inverse.id }, data: { demandeBoosterId: d.id } });
    const restants = d.codes.filter((c) => c.id !== codeId && c.statut !== "ANNULE").length;
    if (restants > 0) {
      const nouvelle = await inscrireMouvement(
        tx,
        {
          date: instant,
          sens: "ENTREE",
          categorie: "VENTE_BOOSTERS",
          montant: montantDemande(d.prixUnitaire, restants),
          motif: `${motifVenteBoosters({
            quantite: restants,
            typeNom: d.typeNom,
            prenom: d.prenom,
            nom: d.nom,
          })} · après annulation d’un code`,
          automatique: true,
          filiale: "BPC",
          saisiParId: acteur.id,
        },
        regles.fuseau,
      );
      await tx.mouvement.update({ where: { id: nouvelle.id }, data: { demandeBoosterId: d.id } });
    }
    await tx.codeBooster.update({
      where: { id: codeId },
      data: { statut: "ANNULE", annuleLe: instant, annuleParId: acteur.id },
    });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "booster.code.annuler",
      cible: `DemandeBooster:${d.numero}`,
      details: { code: formaterCode(code.code), rembourse: d.prixUnitaire },
    });
  });
  revaliderBoosters();
}

// ── Ouverture (D4, D6) ──────────────────────────────────────────────────────

export type ResultatOuverture = {
  carteNom: string;
  /** Photo publique filigranée, ou null (visuel par défaut). */
  photoUrl: string | null;
  intensite: IntensiteRarete;
  ouvertLe: Date;
};

const versResultat = (c: {
  carteNom: string | null;
  intensite: IntensiteRarete | null;
  ouvertLe: Date | null;
  carte: { id: string; photo: string | null; visible: boolean; supprimeLe: Date | null } | null;
}): ResultatOuverture => ({
  carteNom: c.carteNom ?? "",
  photoUrl:
    c.carte?.photo && c.carte.visible && !c.carte.supprimeLe
      ? `/api/cartes/${c.carte.id}/photo`
      : null,
  intensite: c.intensite ?? "SOBRE",
  ouvertLe: c.ouvertLe!,
});

const AVEC_CARTE = {
  carte: { select: { id: true, photo: true, visible: true, supprimeLe: true } },
  demande: {
    select: {
      typeNom: true,
      mode: true,
      typeBooster: { select: { couleur: true, illustration: true } },
    },
  },
} as const;

/** État public d'un code (aucune donnée du client, aucune rareté nommée). */
export async function lireCodePublic(code: string) {
  await connection();
  const c = await prisma.codeBooster.findUnique({ where: { code }, include: AVEC_CARTE });
  if (!c || c.statut === "ANNULE") return null;
  return {
    code: c.code,
    statut: c.statut,
    typeNom: c.demande.typeNom,
    mode: c.demande.mode,
    couleur: c.demande.typeBooster.couleur,
    illustration: c.demande.typeBooster.illustration,
    resultat: c.statut === "OUVERT" ? versResultat(c) : null,
  };
}

/** Vrai si le code existe et n'est pas annulé (saisie du champ « J'ai un code »). */
export async function codeUtilisable(code: string) {
  const c = await prisma.codeBooster.findUnique({ where: { code }, select: { statut: true } });
  return Boolean(c && c.statut !== "ANNULE");
}

/**
 * Ouvre un booster : tirage à l'ouverture, stock baissé pour un booster normal. Une seule
 * ouverture par code : un code déjà ouvert renvoie son résultat, sans nouveau tirage.
 */
export async function ouvrirBooster(code: string): Promise<ResultatOuverture> {
  const instant = await maintenant();
  const resultat = await enTransaction(async (tx) => {
    await verrouReserve(tx);
    await tx.$queryRaw`SELECT id FROM "CodeBooster" WHERE code = ${code} FOR UPDATE`;
    const c = await tx.codeBooster.findUnique({
      where: { code },
      include: {
        ...AVEC_CARTE,
        demande: { include: { typeBooster: { include: { chances: true } } } },
      },
    });
    if (!c || c.statut === "ANNULE") throw new ErreurMetier("Ce code n’est pas valide.");
    if (c.statut === "OUVERT") return versResultat(c);

    const cartes = await lireCartesBoosters(tx);
    const tirage = tirerCarte(c.mode, c.demande.typeBooster.chances, cartes, randomInt);
    const rarete = await tx.rarete.findUniqueOrThrow({ where: { id: tirage.rareteId } });
    if (c.mode === "NORMAL") {
      await tx.$queryRaw`SELECT id FROM "Carte" WHERE id = ${tirage.carte.id} FOR UPDATE`;
      // La contrainte « stock ≥ 0 » protège d'un exemplaire vendu entre-temps.
      await tx.carte.update({
        where: { id: tirage.carte.id },
        data: { stock: { decrement: 1 } },
      });
    }
    const ouvert = await tx.codeBooster.update({
      where: { id: c.id },
      data: {
        statut: "OUVERT",
        ouvertLe: instant,
        carteId: tirage.carte.id,
        carteNom: tirage.carte.nom,
        rareteNom: rarete.nom,
        intensite: rarete.intensite,
      },
      include: AVEC_CARTE,
    });
    // Ouverture publique : ni nom ni téléphone du client au journal.
    await journaliser(tx, {
      compteId: null,
      action: "booster.ouvrir",
      cible: `CodeBooster:${formaterCode(c.code)}`,
      details: {
        type: c.demande.typeNom,
        carte: tirage.carte.nom,
        rarete: rarete.nom,
        poids: tirage.poidsAppliques.map((p) => `${p.rareteId}:${p.poids}`).join(" "),
      },
    });
    await publierEvenementTx(tx, {
      type: "OUVERTURE_BOOSTER",
      cible: `CodeBooster:${c.id}`,
      donnees: {
        elements: [
          valeursOuvertureBooster({
            numero: c.demande.numero,
            prenom: c.demande.prenom,
            nom: c.demande.nom,
            typeNom: c.demande.typeNom,
            carteNom: tirage.carte.nom,
            rareteNom: rarete.nom,
            carteId: tirage.carte.id,
          }),
        ],
      },
    });
    return versResultat(ouvert);
  });
  // Le panel seulement : la disponibilité publique ne change pas (stock et réserve baissent
  // ensemble), et rafraîchir la page d'ouverture interromprait la mise en scène.
  revalidatePath("/admin", "layout");
  return resultat;
}

// ── Panel : ouvertures et remise ────────────────────────────────────────────

export async function lireOuvertures(aRemettre: boolean) {
  await connection();
  const [codes, compteurs] = await Promise.all([
    prisma.codeBooster.findMany({
      where: { statut: "OUVERT", remiseLe: aRemettre ? null : { not: null } },
      orderBy: aRemettre ? { ouvertLe: "asc" } : { remiseLe: "desc" },
      take: 200,
      include: {
        demande: {
          select: { numero: true, prenom: true, nom: true, telephone: true, typeNom: true },
        },
        carte: { select: { id: true, photo: true, rarete: { select: { couleur: true } } } },
        remisePar: { select: { nomRp: true, nomAffiche: true, pseudo: true, discordId: true } },
      },
    }),
    Promise.all([
      prisma.codeBooster.count({ where: { statut: "OUVERT", remiseLe: null } }),
      prisma.codeBooster.count({ where: { statut: "OUVERT", remiseLe: { not: null } } }),
    ]),
  ]);
  return { codes, aRemettre: compteurs[0], remises: compteurs[1] };
}

export async function remettreCarteBooster(acteur: CompteConnecte, codeId: string) {
  const instant = await maintenant();
  await enTransaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "CodeBooster" WHERE id = ${codeId} FOR UPDATE`;
    const c = await tx.codeBooster.findUnique({ where: { id: codeId } });
    if (!c || c.statut !== "OUVERT") throw new ErreurMetier("Booster introuvable ou non ouvert.");
    if (c.remiseLe) throw new ErreurMetier("Cette carte a déjà été remise.");
    await tx.codeBooster.update({
      where: { id: codeId },
      data: { remiseLe: instant, remiseParId: acteur.id },
    });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "booster.remise",
      cible: `CodeBooster:${formaterCode(c.code)}`,
      details: { carte: c.carteNom },
    });
    await suivreEvenementTx(
      tx,
      "OUVERTURE_BOOSTER",
      `CodeBooster:${codeId}`,
      suiviRemise(nomCompte(acteur)),
    );
  });
  revaliderBoosters();
}
