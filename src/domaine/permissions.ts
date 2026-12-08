import { ErreurMetier, type Role } from "./types";

// HANDOFF § 7.9, complété par la CONCEPTION (§ 6.5, 6.6, 7, 9.1, 9.2).

/** Équipe de l'agence : saisie et gestion courante. */
const TOUS: readonly Role[] = ["ADMIN", "GESTIONNAIRE"];
/** Lecture : l'équipe et le FISC (consultation seule des contrats, du solde et des comptes). */
const LECTURE: readonly Role[] = ["ADMIN", "GESTIONNAIRE", "FISC"];
const ADMIN: readonly Role[] = ["ADMIN"];

const MATRICE = {
  "tableauDeBord.consulter": TOUS,
  "contrat.consulter": LECTURE,
  "contrat.creer": TOUS,
  "contrat.cloturer": TOUS,
  "contrat.pdf": LECTURE,
  "contrat.annuler": ADMIN,
  "vehicule.consulter": TOUS,
  "vehicule.creer": TOUS,
  "vehicule.modifier": TOUS,
  "vehicule.supprimer": ADMIN,
  "solde.consulter": LECTURE,
  "mouvement.creer": TOUS,
  "mouvement.modifier": TOUS,
  "mouvement.contrePasser": ADMIN,
  "comptabilite.consulter": LECTURE,
  "comptabilite.exporterCsv": LECTURE,
  "declaration.brouillon": LECTURE,
  "declaration.exporter": ["ADMIN", "FISC"],
  "semaine.cloturer": ADMIN,
  "compte.gerer": ADMIN,
  "journal.consulter": ADMIN,
  "parametres.gerer": ADMIN,
  "formation.gerer": TOUS,
  "demande.consulter": TOUS,
  "cards.gerer": TOUS,
  "vente.consulter": LECTURE,
  "vente.creer": TOUS,
  "vente.annuler": ADMIN,
  /** Ouvrir, conclure, relancer, annuler une enchère ; voir les enchérisseurs. */
  "enchere.gerer": TOUS,
  /** Écarter une offre fantaisiste. */
  "enchere.ecarter": ADMIN,
  /** Raretés, types de booster et chances (CONCEPTION-BOOSTERS D12). */
  "booster.regler": ADMIN,
  /** Demandes de boosters (valider, refuser) et remise des cartes gagnées. */
  "booster.traiter": TOUS,
  /** Annuler un code non ouvert (contre-passation). */
  "booster.annulerCode": ADMIN,
  /** Section Discord : état du bot, serveurs, annonces envoyées (CONCEPTION-DISCORD D17). */
  "discord.consulter": TOUS,
  /** Réglages du bot, serveur staff et modèles de messages. */
  "discord.regler": ADMIN,
  /** Brouillons d'annonces. */
  "discord.rediger": TOUS,
  /** Envoi d'une annonce aux serveurs abonnés. */
  "discord.annoncer": ADMIN,
  /** Bloquer ou débloquer un serveur. */
  "discord.bloquer": ADMIN,
} as const satisfies Record<string, readonly Role[]>;

export type Action = keyof typeof MATRICE;
export const ACTIONS = Object.keys(MATRICE) as Action[];

export const peut = (role: Role, action: Action): boolean =>
  (MATRICE[action] as readonly Role[]).includes(role);

// ── Protection des comptes (CONCEPTION § 7) ────────────────────────────────

type CompteCible = { id: string; role: Role; actif: boolean };

/**
 * Vérifie qu'une modification de compte est permise. Lève une ErreurMetier sinon.
 * `adminsActifs` : nombre d'administrateurs actifs avant la modification.
 */
export function verifierModificationCompte(p: {
  acteur: { id: string; role: Role };
  cible: CompteCible;
  modification: { role?: Role; actif?: boolean };
  adminsActifs: number;
}): void {
  const { acteur, cible, modification } = p;
  if (!peut(acteur.role, "compte.gerer")) {
    throw new ErreurMetier("Seul un administrateur peut gérer les comptes.");
  }
  const soiMeme = acteur.id === cible.id;
  if (soiMeme && modification.actif === false) {
    throw new ErreurMetier("Vous ne pouvez pas désactiver votre propre compte.");
  }
  const retraitAdmin = modification.role !== undefined && modification.role !== "ADMIN";
  if (soiMeme && retraitAdmin && cible.role === "ADMIN") {
    throw new ErreurMetier("Vous ne pouvez pas retirer votre propre rôle d'administrateur.");
  }
  const retireUnAdminActif =
    cible.role === "ADMIN" && cible.actif && (modification.actif === false || retraitAdmin);
  if (retireUnAdminActif && p.adminsActifs <= 1) {
    throw new ErreurMetier("Il doit rester au moins un administrateur actif.");
  }
}

// ── Connexion (HANDOFF § 7.10) ─────────────────────────────────────────────

export type DecisionConnexion = "autorise" | "inconnu" | "inactif";

/** Accès accordé seulement si l'identifiant Discord figure dans Compte et que le compte est actif. */
export const decisionConnexion = (compte: { actif: boolean } | null): DecisionConnexion =>
  !compte ? "inconnu" : compte.actif ? "autorise" : "inactif";

export const LIBELLES_ROLE: Record<Role, string> = {
  ADMIN: "Administrateur",
  GESTIONNAIRE: "Gestionnaire",
  FISC: "FISC",
};

/** Page d'arrivée du panel : le FISC n'a pas de tableau de bord. */
export const pageAccueilPanel = (role: Role) =>
  peut(role, "tableauDeBord.consulter") ? "/admin" : "/admin/comptabilite";
