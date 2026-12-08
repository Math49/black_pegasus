import {
  TENTATIVES_MAX,
  classerErreur,
  delaiNouvelEssaiMs,
  estTypeStaff,
  motifPause,
  type ReglagesStaff,
  type TypeMessageDiscord,
} from "./discord";

// File d'envoi Discord (CONCEPTION-DISCORD § 4) : décisions pures du service bot. Le bot lit la
// base, appelle ces fonctions, puis écrit leurs résultats.

export type Destination = { guildId: string; salonId: string; roleId: string | null };

export type ContexteDistribution = {
  serveurStaffId: string | null;
  salonTestId: string | null;
  staff: ReglagesStaff;
  /** Abonnements du type, avec l'état de leur serveur */
  abonnements: {
    guildId: string;
    salonId: string;
    roleId: string | null;
    actif: boolean;
    pause: string | null;
    serveur: { bloque: boolean; retireLe: Date | null };
  }[];
};

const PREFIXE_TEST = "Test:";
export const estCibleTest = (cible: string) => cible.startsWith(PREFIXE_TEST);

/**
 * Destinations d'un nouvel événement (hors mise à jour) :
 * - test : salon de test du serveur staff ;
 * - type staff : salon réglé pour ce type sur le serveur staff, si actif ;
 * - type abonnés : chaque abonnement actif, hors pause, d'un serveur présent et non bloqué.
 */
export function destinations(
  type: TypeMessageDiscord,
  cible: string,
  ctx: ContexteDistribution,
): Destination[] {
  if (estCibleTest(cible))
    return ctx.serveurStaffId && ctx.salonTestId
      ? [{ guildId: ctx.serveurStaffId, salonId: ctx.salonTestId, roleId: null }]
      : [];
  if (estTypeStaff(type)) {
    const r = ctx.staff[type as keyof ReglagesStaff];
    return ctx.serveurStaffId && r?.actif && r.salonId
      ? [{ guildId: ctx.serveurStaffId, salonId: r.salonId, roleId: r.roleId || null }]
      : [];
  }
  return ctx.abonnements
    .filter((a) => a.actif && !a.pause && !a.serveur.bloque && !a.serveur.retireLe)
    .map((a) => ({ guildId: a.guildId, salonId: a.salonId, roleId: a.roleId }));
}

export type EnvoiOrigine = {
  salonId: string;
  guildId: string;
  messageId: string | null;
  statut: "EN_ATTENTE" | "ECHEC" | "ENVOYE" | "ABANDONNE";
};

/** Une mise à jour sans message d'origine envoyé est abandonnée après ce délai. */
export const ATTENTE_ORIGINE_MS = 24 * 3600_000;

export type DecisionMaj =
  | { action: "attendre" }
  | { action: "ignorer" }
  | { action: "modifier"; guildId: string; salonId: string; messageId: string };

/**
 * Mise à jour d'un message staff (D13) : modifie le message d'origine s'il a été envoyé ;
 * attend s'il est encore en file ; sinon (jamais envoyé, abandonné, trop ancien) rien.
 */
export function deciderMaj(origine: EnvoiOrigine | null, ageMs: number): DecisionMaj {
  if (!origine || origine.statut === "ABANDONNE") return { action: "ignorer" };
  if (origine.statut === "ENVOYE" && origine.messageId)
    return {
      action: "modifier",
      guildId: origine.guildId,
      salonId: origine.salonId,
      messageId: origine.messageId,
    };
  return ageMs < ATTENTE_ORIGINE_MS ? { action: "attendre" } : { action: "ignorer" };
}

export type IssueEnvoi =
  | { statut: "ENVOYE"; messageId: string }
  | { statut: "ECHEC"; prochainEssai: Date; erreur: string }
  | { statut: "ABANDONNE"; erreur: string; pause: string | null };

/**
 * Résultat d'une tentative d'envoi : succès, nouvel essai différé (erreur temporaire), ou
 * abandon (erreur définitive, tentatives épuisées). Un salon inaccessible met l'abonnement en
 * pause (D15), sauf pour le serveur staff et les tests, réglés dans le panel.
 */
export function issueEnvoi(p: {
  resultat:
    | { messageId: string }
    | { erreur: { code?: number | string; status?: number; message: string } };
  tentatives: number;
  maintenant: Date;
  abonnement: boolean;
}): IssueEnvoi {
  if ("messageId" in p.resultat) return { statut: "ENVOYE", messageId: p.resultat.messageId };
  const e = p.resultat.erreur;
  const texte = `${e.code ?? e.status ?? "réseau"} : ${e.message}`.slice(0, 500);
  const classe = classerErreur(e);
  if (classe === "ACCES")
    return { statut: "ABANDONNE", erreur: texte, pause: p.abonnement ? motifPause(e.code) : null };
  if (classe === "DEFINITIVE" || p.tentatives >= TENTATIVES_MAX)
    return { statut: "ABANDONNE", erreur: texte, pause: null };
  return {
    statut: "ECHEC",
    erreur: texte,
    prochainEssai: new Date(p.maintenant.getTime() + delaiNouvelEssaiMs(p.tentatives)),
  };
}

/** Bail d'un envoi réservé : un bot arrêté en plein envoi ne bloque pas la ligne. */
export const BAIL_ENVOI_MS = 2 * 60_000;

/** Fin d'enchère trop ancienne (bot arrêté, activé après coup) : marquée sans message. */
export const RETARD_MAX_FIN_ENCHERE_MS = 3600_000;

export const finEnchereAAnnoncer = (finPrevue: Date, maintenant: Date) =>
  maintenant.getTime() - finPrevue.getTime() <= RETARD_MAX_FIN_ENCHERE_MS;
