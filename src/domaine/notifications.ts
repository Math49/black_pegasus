import { minutesDepassement, estEnRetard } from "./retard";

// Notifications de la cloche du panel (CONCEPTION § 9.3), calculées à l'affichage.

export type Notification = {
  cle: string;
  type: "retard" | "semaine" | "justificatif" | "formation" | "enchere" | "booster";
  message: string;
  href: string;
};

/** « 40 min », « 1 h 10 », « 3 h ». */
export function formaterDuree(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

export function notificationsPanel(p: {
  contratsEnCours: readonly { numero: string; clientNom: string; finPrevue: Date }[];
  /** Semaine précédente encore ouverte (numéro), ou null. */
  semainePrecedenteOuverte: number | null;
  /** Dépenses des semaines ouvertes sans justificatif (numéros affichés). */
  depensesSansJustificatif: readonly string[];
  maintenant: Date;
  fuseau: string;
  demandesFormationNouvelles?: number;
  /** Enchères terminées à conclure : identifiant et nom de la carte. */
  encheresAConclure?: readonly { id: string; carte: string }[];
  /** Offres reçues sur les dernières 24 heures. */
  offresRecentes?: number;
  /** Demandes de boosters en attente de validation. */
  demandesBoosters?: number;
  /** Boosters ouverts dont la carte n'est pas encore remise. */
  boostersARemettre?: number;
}): Notification[] {
  const notifications: Notification[] = p.contratsEnCours
    .filter((c) => estEnRetard(c.finPrevue, p.maintenant))
    .sort((a, b) => a.finPrevue.getTime() - b.finPrevue.getTime())
    .map((c) => ({
      cle: `retard:${c.numero}`,
      type: "retard",
      message: `${c.numero} · ${c.clientNom} : retard de ${formaterDuree(minutesDepassement(c.finPrevue, p.maintenant, p.fuseau))}`,
      href: "/admin/contrats",
    }));

  if (p.semainePrecedenteOuverte !== null) {
    notifications.push({
      cle: "semaine",
      type: "semaine",
      message: `La semaine ${p.semainePrecedenteOuverte} n’est pas encore clôturée`,
      href: "/admin/comptabilite",
    });
  }

  const n = p.depensesSansJustificatif.length;
  if (n > 0) {
    notifications.push({
      cle: "justificatifs",
      type: "justificatif",
      message:
        n === 1
          ? `${p.depensesSansJustificatif[0]} : dépense sans justificatif`
          : `${n} dépenses sans justificatif (${p.depensesSansJustificatif.join(", ")})`,
      href: "/admin/solde",
    });
  }
  const demandes = p.demandesFormationNouvelles ?? 0;
  if (demandes > 0)
    notifications.push({
      cle: "formation",
      type: "formation",
      message: `${demandes} demande${demandes > 1 ? "s" : ""} de formation`,
      href: "/admin/formation/demandes",
    });
  for (const e of p.encheresAConclure ?? [])
    notifications.push({
      cle: `enchere:${e.id}`,
      type: "enchere",
      message: `Enchère terminée sur ${e.carte} : à conclure`,
      href: `/admin/cards/encheres/${e.id}`,
    });
  const offres = p.offresRecentes ?? 0;
  if (offres > 0)
    notifications.push({
      cle: "offres",
      type: "enchere",
      message: `${offres} nouvelle${offres > 1 ? "s" : ""} offre${offres > 1 ? "s" : ""} d’enchère (24 h)`,
      href: "/admin/cards",
    });
  const boosters = p.demandesBoosters ?? 0;
  if (boosters > 0)
    notifications.push({
      cle: "boosters",
      type: "booster",
      message: `${boosters} demande${boosters > 1 ? "s" : ""} de boosters à traiter`,
      href: "/admin/cards/boosters",
    });
  const aRemettre = p.boostersARemettre ?? 0;
  if (aRemettre > 0)
    notifications.push({
      cle: "boosters-remise",
      type: "booster",
      message: `${aRemettre} carte${aRemettre > 1 ? "s" : ""} de booster à remettre`,
      href: "/admin/cards/boosters/ouvertures",
    });
  return notifications;
}
