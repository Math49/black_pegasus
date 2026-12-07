import { z } from "zod";
import { schemaTelephoneEnJeu } from "./telephone";
import { ErreurMetier } from "./types";

// Boosters de Black Pégasus Cards (docs/CONCEPTION-BOOSTERS.md). Fonctions pures : montants
// entiers, chances en points de base, hasard injecté (crypto.randomInt côté serveur).

export type ModeBooster = "NORMAL" | "LEGENDAIRE";
export type IntensiteRarete = "SOBRE" | "BRILLANT" | "SPECTACULAIRE";

export const LIBELLES_MODE: Record<ModeBooster, string> = {
  NORMAL: "Normal · carte en stock",
  LEGENDAIRE: "Légendaire · carte épuisée",
};

export const LIBELLES_INTENSITE: Record<IntensiteRarete, string> = {
  SOBRE: "Sobre",
  BRILLANT: "Brillant",
  SPECTACULAIRE: "Spectaculaire",
};

/**
 * Couleurs des sachets et des raretés : uniquement des jetons de la charte (aucune couleur en
 * dur). Le rouge est exclu, réservé aux alertes.
 */
export const COULEURS = {
  or: { libelle: "Or", jeton: "var(--bp-or-charte)" },
  argent: { libelle: "Argent", jeton: "var(--bp-silver-1)" },
  bleu: { libelle: "Bleu horizon", jeton: "var(--bp-filiale-location)" },
  vert: { libelle: "Vert brevet", jeton: "var(--bp-filiale-formation)" },
  violet: { libelle: "Violet holo", jeton: "var(--bp-filiale-cards)" },
} as const;

export type CouleurBooster = keyof typeof COULEURS;

export const estCouleur = (c: string): c is CouleurBooster => Object.hasOwn(COULEURS, c);

/** Jeton CSS d'une couleur enregistrée (or si la clé est inconnue). */
export const jetonCouleur = (c: string) => (estCouleur(c) ? COULEURS[c] : COULEURS.or).jeton;

/** Quantité maximale par demande proposée pour un nouveau type (D11). */
export const QUANTITE_MAX_PAR_DEFAUT = 5;
export const QUANTITE_MAX_BORNE = 50;

// ── Chances ─────────────────────────────────────────────────────────────────

/** 100 % = 10 000 points de base : deux décimales de pourcentage, en entiers. */
export const POIDS_TOTAL = 10_000;

/** « 12,5 » ou « 12.50 » → 1250 points ; null si la saisie n'est pas un pourcentage valide. */
export function pourcentEnPoids(saisie: string): number | null {
  const t = saisie.trim().replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(t)) return null;
  const poids = Math.round(Number(t) * 100);
  return poids <= POIDS_TOTAL ? poids : null;
}

/** 1250 → « 12,5 % » (sans zéro inutile). */
export const poidsEnPourcent = (poids: number) =>
  `${(poids / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

export type Chance = { rareteId: string; poids: number };

/** Chances d'un type : entiers ≥ 0, une ligne par rareté, total exactement 100 %. */
export function verifierChances(chances: readonly Chance[]): void {
  const vues = new Set<string>();
  for (const c of chances) {
    if (!Number.isSafeInteger(c.poids) || c.poids < 0 || c.poids > POIDS_TOTAL)
      throw new ErreurMetier("Chance invalide : entre 0 et 100 %, deux décimales au plus.");
    if (vues.has(c.rareteId)) throw new ErreurMetier("Une rareté apparaît deux fois.");
    vues.add(c.rareteId);
  }
  const total = chances.reduce((t, c) => t + c.poids, 0);
  if (total !== POIDS_TOTAL)
    throw new ErreurMetier(
      `Le total des chances doit faire 100 % (actuellement ${poidsEnPourcent(total)}).`,
    );
}

// ── Cartes éligibles et disponibilité ───────────────────────────────────────

export type CarteBooster = {
  id: string;
  nom: string;
  stock: number;
  visible: boolean;
  supprimee: boolean;
  rareteId: string | null;
  /** Une enchère ouverte porte sur cette carte. */
  enEnchere: boolean;
};

/**
 * Carte pouvant sortir d'un booster : visible, non retirée, avec une rareté (D10, § 3).
 * Normal : en stock et hors enchère. Légendaire : épuisée (stock 0).
 */
export function carteEligible(c: CarteBooster, mode: ModeBooster): boolean {
  if (!c.visible || c.supprimee || !c.rareteId) return false;
  return mode === "NORMAL" ? c.stock > 0 && !c.enEnchere : c.stock === 0;
}

export type Disponibilite = {
  achetable: boolean;
  /** Boosters encore commandables ; null : sans limite de stock (légendaire). */
  restant: number | null;
};

/** Codes normaux non ouverts d'un type, et les raretés que ce type peut tirer. */
export type Reserve = { typeId: string; raretes: readonly string[]; codes: number };

/** Raretés réellement tirables d'un type : chance supérieure à 0. */
export const raretesTirables = (chances: readonly Chance[]) =>
  chances.filter((c) => c.poids > 0).map((c) => c.rareteId);

/**
 * Codes qui pèsent sur le stock d'un ensemble de raretés : ceux de tout type dont les raretés
 * le recoupent (un tel code peut y prendre un exemplaire).
 */
export const codesConcurrents = (raretes: readonly string[], reserves: readonly Reserve[]) =>
  reserves
    .filter((r) => r.raretes.some((id) => raretes.includes(id)))
    .reduce((t, r) => t + r.codes, 0);

/** Exemplaires éligibles (mode normal) dans un ensemble de raretés. */
export const stockTirable = (cartes: readonly CarteBooster[], raretes: readonly string[]) =>
  cartes
    .filter((c) => carteEligible(c, "NORMAL") && raretes.includes(c.rareteId!))
    .reduce((t, c) => t + c.stock, 0);

/**
 * Normal : exemplaires des raretés tirables du type, moins les codes non ouverts qui peuvent
 * y puiser (D4). Légendaire : achetable tant qu'une carte épuisée d'une de ses raretés existe.
 */
export function disponibilite(
  mode: ModeBooster,
  chances: readonly Chance[],
  cartes: readonly CarteBooster[],
  reserves: readonly Reserve[],
): Disponibilite {
  const raretes = raretesTirables(chances);
  if (mode === "LEGENDAIRE")
    return {
      achetable: cartes.some(
        (c) => carteEligible(c, "LEGENDAIRE") && raretes.includes(c.rareteId!),
      ),
      restant: null,
    };
  const restant = Math.max(0, stockTirable(cartes, raretes) - codesConcurrents(raretes, reserves));
  return { achetable: restant > 0, restant };
}

/** Quantité maximale d'une demande : réglage du type, plafonné par la disponibilité. */
export const quantiteMaxDemande = (quantiteMaxType: number, d: Disponibilite) =>
  d.achetable ? Math.min(quantiteMaxType, d.restant ?? quantiteMaxType) : 0;

/**
 * Garde-fou des ventes classiques, enchères et corrections de stock (§ 3) : pour chaque type
 * qui a des codes non ouverts, ses raretés tirables doivent garder assez d'exemplaires pour
 * tous les codes qui peuvent y puiser.
 */
export function verifierReserveBoosters(
  cartes: readonly CarteBooster[],
  reserves: readonly Reserve[],
): void {
  for (const r of reserves) {
    if (r.codes === 0) continue;
    const besoin = codesConcurrents(r.raretes, reserves);
    if (stockTirable(cartes, r.raretes) < besoin)
      throw new ErreurMetier(
        `Ces exemplaires sont réservés par ${besoin} booster${besoin > 1 ? "s" : ""} non ouvert${besoin > 1 ? "s" : ""} : vente impossible.`,
      );
  }
}

// ── Tirage ──────────────────────────────────────────────────────────────────

/** Entier aléatoire dans [0, max[ (crypto.randomInt côté serveur, déterministe en test). */
export type Alea = (max: number) => number;

export type ResultatTirage<C> = {
  carte: C;
  rareteId: string;
  /** Poids réellement appliqués, après retrait des raretés sans carte (journal). */
  poidsAppliques: Chance[];
};

/**
 * Tire une carte (§ 3) : rareté au hasard pondéré parmi celles qui ont au moins une carte
 * éligible (poids renormalisés de fait), puis carte au hasard uniforme dans cette rareté.
 */
export function tirerCarte<C extends CarteBooster>(
  mode: ModeBooster,
  chances: readonly Chance[],
  cartes: readonly C[],
  alea: Alea,
): ResultatTirage<C> {
  const eligibles = cartes.filter((c) => carteEligible(c, mode));
  const poidsAppliques = chances.filter(
    (ch) => ch.poids > 0 && eligibles.some((c) => c.rareteId === ch.rareteId),
  );
  const total = poidsAppliques.reduce((t, ch) => t + ch.poids, 0);
  if (total === 0)
    throw new ErreurMetier("Aucune carte ne peut sortir de ce booster : contactez la boutique.");
  let tirage = alea(total);
  const rarete = poidsAppliques.find((ch) => (tirage -= ch.poids) < 0)!;
  const candidates = eligibles.filter((c) => c.rareteId === rarete.rareteId);
  return { carte: candidates[alea(candidates.length)], rareteId: rarete.rareteId, poidsAppliques };
}

// ── Codes ───────────────────────────────────────────────────────────────────

/** Sans caractères ambigus (0/O, 1/I/L) : 31 symboles, 12 caractères ≈ 59 bits. */
export const ALPHABET_CODE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const LONGUEUR_CODE = 12;

/** Code brut de 12 caractères. */
export const genererCode = (alea: Alea) =>
  Array.from({ length: LONGUEUR_CODE }, () => ALPHABET_CODE[alea(ALPHABET_CODE.length)]).join("");

/** « ABCDEFGHJKMN » → « ABCD-EFGH-JKMN ». */
export const formaterCode = (code: string) => code.match(/.{1,4}/g)!.join("-");

/** Saisie du client → code brut (casse, espaces et tirets ignorés) ; null si invalide. */
export function normaliserCode(saisie: string): string | null {
  const brut = saisie.toUpperCase().replace(/[\s-]/g, "");
  if (brut.length !== LONGUEUR_CODE) return null;
  return [...brut].every((c) => ALPHABET_CODE.includes(c)) ? brut : null;
}

// ── Demandes ────────────────────────────────────────────────────────────────

const champNom = (libelle: string) =>
  z
    .string({ error: `${libelle} : obligatoire.` })
    .trim()
    .min(2, `${libelle} : 2 caractères minimum.`)
    .max(40, `${libelle} : 40 caractères maximum.`);

/** Formulaire public d'une demande ; la quantité est revérifiée contre le type et le stock. */
export const schemaDemandeBooster = z.object({
  typeBoosterId: z.string().trim().min(1).max(100),
  prenom: champNom("Prénom"),
  nom: champNom("Nom"),
  telephone: schemaTelephoneEnJeu,
  quantite: z.coerce
    .number({ error: "Quantité : nombre attendu." })
    .int("Quantité : nombre entier attendu.")
    .min(1, "Quantité : au moins 1 booster.")
    .max(QUANTITE_MAX_BORNE, `Quantité : ${QUANTITE_MAX_BORNE} au maximum.`),
});

export type DemandeBoosterSaisie = z.infer<typeof schemaDemandeBooster>;

/** Contrôle d'une quantité demandée (formulaire public et validation). */
export function verifierQuantite(quantite: number, max: number): void {
  if (max === 0) throw new ErreurMetier("Ce booster est épuisé pour le moment.");
  if (quantite > max)
    throw new ErreurMetier(`${max} booster${max > 1 ? "s" : ""} au maximum pour cette demande.`);
}

/** Montant d'une demande : prix figé × quantité (entiers). */
export function montantDemande(prix: number, quantite: number): number {
  if (!Number.isSafeInteger(prix) || prix < 1) throw new ErreurMetier("Prix du booster invalide.");
  if (!Number.isSafeInteger(quantite) || quantite < 1) throw new ErreurMetier("Quantité invalide.");
  const montant = prix * quantite;
  if (!Number.isSafeInteger(montant)) throw new ErreurMetier("Montant trop élevé.");
  return montant;
}

/** Motif de la recette au registre. */
export const motifVenteBoosters = (d: {
  quantite: number;
  typeNom: string;
  prenom: string;
  nom: string;
}) => `Vente de boosters · ${d.quantite} × ${d.typeNom} · ${d.prenom} ${d.nom}`;
