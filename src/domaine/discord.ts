import { z } from "zod";
import { formaterDollars } from "./argent";
import { estCouleur, type CouleurBooster } from "./boosters";
import { estIdentifiantDiscord } from "./comptes";
import { ErreurMetier } from "./types";

// Bot Discord (docs/CONCEPTION-DISCORD.md). Fonctions pures : types de messages, variables,
// rendu des modèles en messages de l'API Discord, limites, classement des erreurs.

export type TypeMessageDiscord =
  | "DEMANDE_BOOSTER"
  | "OUVERTURE_BOOSTER"
  | "DEMANDE_LICENCE"
  | "NOUVELLES_CARTES"
  | "RETOUR_STOCK"
  | "NOUVEAUX_BOOSTERS"
  | "PROMOTION"
  | "ENCHERE_OUVERTE"
  | "ENCHERE_OFFRE"
  | "ENCHERE_TERMINEE";

export type Destinataires = "STAFF" | "ABONNES";

type Variable = { cle: string; libelle: string };

type DefinitionType = {
  libelle: string;
  destinataires: Destinataires;
  declenchement: string;
  variables: readonly Variable[];
};

const v = (cle: string, libelle: string): Variable => ({ cle, libelle });

/** Types de messages (§ 2), dans l'ordre d'affichage. */
export const TYPES_MESSAGE: Record<TypeMessageDiscord, DefinitionType> = {
  DEMANDE_BOOSTER: {
    libelle: "Demande de boosters",
    destinataires: "STAFF",
    declenchement: "Demande reçue sur le site",
    variables: [
      v("prenom", "Prénom"),
      v("nom", "Nom"),
      v("telephone", "Téléphone"),
      v("booster", "Booster"),
      v("quantite", "Quantité"),
      v("montant", "Montant"),
      v("lien_panel", "Lien du panel"),
    ],
  },
  OUVERTURE_BOOSTER: {
    libelle: "Ouverture de booster",
    destinataires: "STAFF",
    declenchement: "Code ouvert sur le site",
    variables: [
      v("numero", "N° de demande"),
      v("prenom", "Prénom"),
      v("nom", "Nom"),
      v("booster", "Booster"),
      v("carte", "Carte gagnée"),
      v("rarete", "Rareté"),
      v("lien_panel", "Lien du panel"),
    ],
  },
  DEMANDE_LICENCE: {
    libelle: "Demande de licence",
    destinataires: "STAFF",
    declenchement: "Demande de contact de la Formation",
    variables: [
      v("nom_rp", "Nom RP"),
      v("telephone", "Téléphone"),
      v("permis", "Permis"),
      v("domaine", "Domaine"),
      v("message", "Message"),
      v("lien_panel", "Lien du panel"),
    ],
  },
  NOUVELLES_CARTES: {
    libelle: "Nouvelles cartes",
    destinataires: "ABONNES",
    declenchement: "Annonce depuis le panel",
    variables: [
      v("carte", "Carte"),
      v("categorie", "Catégorie"),
      v("prix", "Prix"),
      v("stock", "Exemplaires"),
      v("lien", "Lien du site"),
    ],
  },
  RETOUR_STOCK: {
    libelle: "Retours en stock",
    destinataires: "ABONNES",
    declenchement: "Annonce depuis le panel",
    variables: [
      v("carte", "Carte"),
      v("categorie", "Catégorie"),
      v("prix", "Prix"),
      v("stock", "Exemplaires"),
      v("lien", "Lien du site"),
    ],
  },
  NOUVEAUX_BOOSTERS: {
    libelle: "Nouveaux boosters",
    destinataires: "ABONNES",
    declenchement: "Annonce depuis le panel",
    variables: [
      v("booster", "Booster"),
      v("description", "Description"),
      v("prix", "Prix"),
      v("lien", "Lien du site"),
    ],
  },
  PROMOTION: {
    libelle: "Promotions",
    destinataires: "ABONNES",
    declenchement: "Annonce depuis le panel",
    variables: [v("titre", "Titre de l'annonce"), v("texte", "Texte de l'annonce")],
  },
  ENCHERE_OUVERTE: {
    libelle: "Enchères : ouverture",
    destinataires: "ABONNES",
    declenchement: "Enchère ouverte",
    variables: [
      v("carte", "Carte"),
      v("montant_depart", "Mise à prix"),
      v("pas", "Pas minimum"),
      v("fin", "Fin prévue"),
      v("lien", "Lien du site"),
    ],
  },
  ENCHERE_OFFRE: {
    libelle: "Enchères : nouvelles offres",
    destinataires: "ABONNES",
    declenchement: "Offre déposée",
    variables: [
      v("carte", "Carte"),
      v("montant", "Montant de l'offre"),
      v("fin", "Fin prévue"),
      v("lien", "Lien du site"),
    ],
  },
  ENCHERE_TERMINEE: {
    libelle: "Enchères : résultats",
    destinataires: "ABONNES",
    declenchement: "Fin prévue atteinte",
    variables: [
      v("carte", "Carte"),
      v("montant", "Meilleure offre (« aucune offre » sinon)"),
      v("lien", "Lien du site"),
    ],
  },
};

export const TYPES = Object.keys(TYPES_MESSAGE) as TypeMessageDiscord[];
export const TYPES_STAFF = TYPES.filter((t) => TYPES_MESSAGE[t].destinataires === "STAFF");
export const TYPES_ABONNES = TYPES.filter((t) => TYPES_MESSAGE[t].destinataires === "ABONNES");

export const estTypeMessage = (t: string): t is TypeMessageDiscord =>
  Object.hasOwn(TYPES_MESSAGE, t);
export const estTypeStaff = (t: TypeMessageDiscord) => TYPES_MESSAGE[t].destinataires === "STAFF";

/** Types dont l'élément porte une image (photo de carte, visuel de booster, image d'annonce). */
const TYPES_AVEC_IMAGE: ReadonlySet<TypeMessageDiscord> = new Set([
  "OUVERTURE_BOOSTER",
  "NOUVELLES_CARTES",
  "RETOUR_STOCK",
  "NOUVEAUX_BOOSTERS",
  "PROMOTION",
  "ENCHERE_OUVERTE",
  "ENCHERE_OFFRE",
  "ENCHERE_TERMINEE",
]);
export const typeAvecImage = (t: TypeMessageDiscord) => TYPES_AVEC_IMAGE.has(t);

// ── Limites de l'API Discord ────────────────────────────────────────────────

export const LIMITES = {
  titre: 256,
  texte: 4096,
  pied: 2048,
  bouton: 80,
  contenu: 2000,
  totalFiche: 6000,
  fichesParMessage: 10,
} as const;

/** Coupe un texte trop long avec « … » (Discord refuse tout message hors limites). */
export function couper(texte: string, max: number): string {
  const caracteres = Array.from(texte);
  return caracteres.length <= max ? texte : `${caracteres.slice(0, max - 1).join("")}…`;
}

// ── Neutralisation des valeurs ─────────────────────────────────────────────

/**
 * Valeur insérée dans un message : le markdown est échappé et les mentions (@everyone, <@id>)
 * sont désamorcées par un espace sans chasse. Les liens masqués tombent avec les crochets.
 */
/** Espace sans chasse : coupe une mention sans changer l'affichage. */
export const ESPACE_SANS_CHASSE = String.fromCharCode(0x200b);

export function neutraliser(valeur: string): string {
  return valeur
    .replace(/[\\*_~`|>[\]()#-]/g, (c) => `\\${c}`)
    .replace(/@/g, `@${ESPACE_SANS_CHASSE}`)
    .replace(/</g, `<${ESPACE_SANS_CHASSE}`);
}

// ── Modèles ─────────────────────────────────────────────────────────────────

export type Modele = {
  titre: string;
  texte: string;
  couleur: string;
  pied: string;
  libelleBouton: string;
  avecImage: boolean;
};

const MOTIF_VARIABLE = /\{([a-z_]+)\}/g;

/** Variables utilisées dans un gabarit, sans doublon. */
export const variablesDe = (gabarit: string) =>
  Array.from(new Set(Array.from(gabarit.matchAll(MOTIF_VARIABLE), (m) => m[1]!)));

/** Remplace `{variable}` par sa valeur (vide si absente). */
export const remplir = (gabarit: string, valeurs: Readonly<Record<string, string>>) =>
  gabarit.replace(MOTIF_VARIABLE, (_, cle: string) => valeurs[cle] ?? "");

export const schemaModele = z.object({
  titre: z.string().trim().min(1, "Titre requis.").max(LIMITES.titre),
  texte: z.string().trim().max(LIMITES.texte),
  couleur: z.string().refine(estCouleur, "Couleur inconnue."),
  pied: z.string().trim().max(LIMITES.pied),
  libelleBouton: z.string().trim().max(LIMITES.bouton),
  avecImage: z.boolean(),
});

/** Refuse un modèle qui utilise une variable inconnue pour son type. */
export function verifierModele(type: TypeMessageDiscord, modele: Modele): void {
  const connues = new Set(TYPES_MESSAGE[type].variables.map((x) => x.cle));
  const inconnues = [modele.titre, modele.texte, modele.pied, modele.libelleBouton]
    .flatMap(variablesDe)
    .filter((cle) => !connues.has(cle));
  if (inconnues.length > 0)
    throw new ErreurMetier(
      `Variable inconnue pour ce message : ${Array.from(new Set(inconnues), (c) => `{${c}}`).join(", ")}.`,
    );
}

// ── Couleurs ────────────────────────────────────────────────────────────────

/**
 * Valeurs des jetons de `COULEURS` (domaine boosters), en entier pour l'API Discord.
 * Un test vérifie qu'elles restent égales aux jetons des feuilles de style.
 */
export const HEX_COULEURS: Record<CouleurBooster, string> = {
  or: "#E8C877",
  argent: "#C8C8CC",
  bleu: "#6cb4e4",
  vert: "#5cc08f",
  violet: "#b48cf0",
};

export const couleurDiscord = (cle: string) =>
  parseInt((estCouleur(cle) ? HEX_COULEURS[cle] : HEX_COULEURS.or).slice(1), 16);

// ── Données d'un événement ─────────────────────────────────────────────────

/** Variables d'un élément ; `_image` et `_lien` sont des chemins du site (« /api/… »). */
export type Element = Record<string, string>;

export type DonneesEvenement = {
  /** Texte libre placé au-dessus des fiches (annonces) */
  intro?: string;
  elements: Element[];
  /** Suivi ajouté au message d'origine par une mise à jour (D13) */
  suivi?: string;
};

export const schemaDonnees = z.object({
  intro: z.string().optional(),
  elements: z.array(z.record(z.string(), z.string())),
  suivi: z.string().optional(),
});

/** Découpe une liste en paquets de `taille` (annonces de plus de 10 cartes). */
export function decouper<T>(liste: readonly T[], taille: number = LIMITES.fichesParMessage): T[][] {
  const paquets: T[][] = [];
  for (let i = 0; i < liste.length; i += taille) paquets.push(liste.slice(i, i + taille));
  return paquets;
}

// ── Construction d'un message ──────────────────────────────────────────────

export type FicheDiscord = {
  title: string;
  description?: string;
  color: number;
  url?: string;
  image?: { url: string };
  footer?: { text: string };
  fields?: { name: string; value: string; inline?: boolean }[];
};

export type MessageDiscord = {
  content?: string;
  embeds: FicheDiscord[];
  components: {
    type: 1;
    components: { type: 2; style: 5; label: string; url: string }[];
  }[];
  allowed_mentions: { parse: []; roles: string[] };
};

/** Chemin du site → adresse absolue (Discord télécharge les images depuis le site public). */
export function adresseAbsolue(chemin: string | undefined, baseUrl: string): string | undefined {
  if (!chemin) return undefined;
  if (/^https:\/\//.test(chemin)) return chemin;
  if (!chemin.startsWith("/")) return undefined;
  return `${baseUrl.replace(/\/+$/, "")}${chemin}`;
}

/** Adresse acceptée par Discord pour un bouton-lien ou une image. */
const adresseValide = (url: string | undefined): url is string =>
  !!url && /^https?:\/\/[^\s]+$/.test(url);

function construireFiche(
  modele: Modele,
  element: Element,
  baseUrl: string,
  avecImage: boolean,
): FicheDiscord {
  const valeurs: Record<string, string> = { ...element };
  // Les liens sont remplis en adresses absolues dans les textes.
  for (const cle of ["lien", "lien_panel"])
    if (valeurs[cle]) valeurs[cle] = adresseAbsolue(valeurs[cle], baseUrl) ?? "";
  const titre = couper(remplir(modele.titre, valeurs).trim() || "—", LIMITES.titre);
  const texte = couper(remplir(modele.texte, valeurs).trim(), LIMITES.texte);
  const pied = couper(remplir(modele.pied, valeurs).trim(), LIMITES.pied);
  const fiche: FicheDiscord = { title: titre, color: couleurDiscord(modele.couleur) };
  if (texte) fiche.description = texte;
  if (pied) fiche.footer = { text: pied };
  const image = adresseAbsolue(element._image, baseUrl);
  if (avecImage && modele.avecImage && adresseValide(image)) fiche.image = { url: image };
  const lien = adresseAbsolue(element._lien, baseUrl);
  if (adresseValide(lien)) fiche.url = lien;
  return fiche;
}

/** Taille d'un message au sens de Discord (somme des textes de toutes les fiches). */
const tailleFiche = (f: FicheDiscord) =>
  f.title.length +
  (f.description?.length ?? 0) +
  (f.footer?.text.length ?? 0) +
  (f.fields ?? []).reduce((t, c) => t + c.name.length + c.value.length, 0);

/**
 * Message de l'API Discord pour un événement : une fiche par élément (10 au plus), la mention
 * du rôle réglé en tête, un bouton-lien vers le premier élément, et le suivi éventuel.
 */
export function construireMessage(p: {
  type: TypeMessageDiscord;
  modele: Modele;
  donnees: DonneesEvenement;
  baseUrl: string;
  roleId?: string | null;
}): MessageDiscord {
  const { type, modele, donnees, baseUrl } = p;
  const elements = donnees.elements.slice(0, LIMITES.fichesParMessage);
  const fiches = elements.map((e) => construireFiche(modele, e, baseUrl, typeAvecImage(type)));
  // Discord n'affiche qu'une fiche parmi celles qui partagent une adresse : on les distingue.
  const vues = new Set<string>();
  fiches.forEach((f, i) => {
    if (!f.url) return;
    if (vues.has(f.url)) {
      // Paramètre de requête plutôt que fragment, que Discord peut ignorer en comparant.
      const [avant, fragment] = f.url.split("#");
      const u = `${avant}${avant!.includes("?") ? "&" : "?"}fiche=${i + 1}`;
      f.url = fragment ? `${u}#${fragment}` : u;
    }
    vues.add(f.url);
  });

  if (donnees.suivi && fiches[0])
    fiches[0].fields = [{ name: "Suivi", value: couper(donnees.suivi, 1024) }];

  // Somme des fiches ≤ 6 000 : les descriptions sont raccourcies de la fin vers le début.
  let depassement = fiches.reduce((t, f) => t + tailleFiche(f), 0) - LIMITES.totalFiche;
  for (let i = fiches.length - 1; depassement > 0 && i >= 0; i--) {
    const d = fiches[i]!.description;
    if (!d) continue;
    const garde = Math.max(1, d.length - depassement);
    fiches[i]!.description = couper(d, garde);
    depassement -= d.length - fiches[i]!.description!.length;
  }

  const lignes: string[] = [];
  const roleId = p.roleId && estIdentifiantDiscord(p.roleId) ? p.roleId : null;
  if (roleId) lignes.push(`<@&${roleId}>`);
  if (donnees.intro?.trim()) lignes.push(donnees.intro.trim());
  const contenu = couper(lignes.join("\n"), LIMITES.contenu);

  const premier = elements[0] ?? {};
  // Plusieurs éléments : le bouton mène à la page (sans la recherche du premier élément).
  const lienBouton = elements.length > 1 ? premier._lien?.split(/[?#]/)[0] : premier._lien;
  const urlBouton = adresseAbsolue(lienBouton, baseUrl);
  // Promotion : libellé propre à l'annonce ; sinon celui du modèle.
  const libelle = couper(
    (premier._bouton ?? remplir(modele.libelleBouton, premier)).trim(),
    LIMITES.bouton,
  );
  const components: MessageDiscord["components"] =
    libelle && adresseValide(urlBouton)
      ? [{ type: 1, components: [{ type: 2, style: 5, label: libelle, url: urlBouton }] }]
      : [];

  return {
    ...(contenu ? { content: contenu } : {}),
    embeds: fiches,
    components,
    allowed_mentions: { parse: [], roles: roleId ? [roleId] : [] },
  };
}

// ── Valeurs des événements (formatées et neutralisées) ─────────────────────

const n = neutraliser;
const horodatage = (d: Date) => {
  const s = Math.floor(d.getTime() / 1000);
  // Discord affiche l'heure dans le fuseau de chaque lecteur.
  return `<t:${s}:f> (<t:${s}:R>)`;
};

export const lienPanel = (chemin: string) => `/admin${chemin}`;

export const valeursDemandeBooster = (d: {
  id: string;
  prenom: string;
  nom: string;
  telephone: string;
  typeNom: string;
  quantite: number;
  montant: number;
}): Element => ({
  prenom: n(d.prenom),
  nom: n(d.nom),
  telephone: n(d.telephone),
  booster: n(d.typeNom),
  quantite: String(d.quantite),
  montant: formaterDollars(d.montant),
  lien_panel: lienPanel("/cards/boosters"),
  _lien: lienPanel("/cards/boosters"),
});

export const valeursOuvertureBooster = (d: {
  numero: string | null;
  prenom: string;
  nom: string;
  typeNom: string;
  carteNom: string;
  rareteNom: string;
  carteId: string;
}): Element => ({
  numero: d.numero ?? "",
  prenom: n(d.prenom),
  nom: n(d.nom),
  booster: n(d.typeNom),
  carte: n(d.carteNom),
  rarete: n(d.rareteNom),
  lien_panel: lienPanel("/cards/boosters/ouvertures"),
  _lien: lienPanel("/cards/boosters/ouvertures"),
  _image: `/api/cartes/${d.carteId}/photo`,
});

export const valeursDemandeLicence = (d: {
  nomRp: string;
  telephone: string;
  permis: string | null;
  domaine: string | null;
  message: string;
}): Element => ({
  nom_rp: n(d.nomRp),
  telephone: n(d.telephone),
  permis: d.permis ? n(d.permis) : "Aucun permis précisé",
  domaine: d.domaine ? n(d.domaine) : "",
  message: n(d.message),
  lien_panel: lienPanel("/formation/demandes"),
  _lien: lienPanel("/formation/demandes"),
});

export const valeursCarte = (c: {
  id: string;
  nom: string;
  categorie: string;
  prix: number;
  stock: number;
  avecPhoto: boolean;
}): Element => ({
  carte: n(c.nom),
  categorie: n(c.categorie),
  prix: formaterDollars(c.prix),
  stock: String(c.stock),
  lien: "/cards",
  // Lien propre à la carte : Discord fusionne les fiches qui partagent la même adresse.
  _lien: `/cards?${new URLSearchParams({ q: c.nom })}#catalogue`,
  ...(c.avecPhoto ? { _image: `/api/cartes/${c.id}/photo` } : {}),
});

export const valeursBooster = (b: {
  nom: string;
  description: string;
  prix: number;
  illustration: string | null;
}): Element => ({
  booster: n(b.nom),
  description: n(b.description),
  prix: formaterDollars(b.prix),
  lien: "/cards/boosters",
  _lien: "/cards/boosters",
  ...(b.illustration ? { _image: `/api/fichiers/${b.illustration}` } : {}),
});

/** Promotion : titre et texte rédigés par l'équipe (markdown conservé). */
export const valeursPromotion = (a: {
  titre: string;
  texte: string;
  image: string | null;
  lien: string | null;
  libelleBouton: string | null;
}): Element => ({
  titre: a.titre,
  texte: a.texte,
  ...(a.image ? { _image: `/api/fichiers/${a.image}` } : {}),
  ...(a.lien ? { _lien: a.lien } : {}),
  _bouton: a.libelleBouton ?? "",
});

export const valeursEnchere = (e: {
  id: string;
  carteId: string;
  carteNom: string;
  avecPhoto: boolean;
  montantDepart?: number;
  pas?: number;
  montant?: number | null;
  fin?: Date;
}): Element => ({
  carte: n(e.carteNom),
  ...(e.montantDepart !== undefined ? { montant_depart: formaterDollars(e.montantDepart) } : {}),
  ...(e.pas !== undefined ? { pas: formaterDollars(e.pas) } : {}),
  ...(e.montant !== undefined
    ? { montant: e.montant === null ? "aucune offre" : formaterDollars(e.montant) }
    : {}),
  ...(e.fin ? { fin: horodatage(e.fin) } : {}),
  lien: `/cards/encheres/${e.id}`,
  _lien: `/cards/encheres/${e.id}`,
  ...(e.avecPhoto ? { _image: `/api/cartes/${e.carteId}/photo` } : {}),
});

// ── Suivi des messages staff (D13) ─────────────────────────────────────────

export const suiviDemandeBooster = (statut: "VALIDEE" | "REFUSEE", par: string, numero?: string) =>
  statut === "VALIDEE"
    ? `✅ Validée par ${n(par)}${numero ? ` · ${numero}` : ""}`
    : `❌ Refusée par ${n(par)}`;

export const suiviRemise = (par: string) => `✅ Carte remise par ${n(par)}`;
export const suiviContact = (par: string) => `✅ Traitée par ${n(par)}`;

// ── Réglages ────────────────────────────────────────────────────────────────

const identifiant = z
  .string()
  .trim()
  .refine(
    (s) => s === "" || estIdentifiantDiscord(s),
    "Identifiant Discord invalide (17 à 20 chiffres).",
  );

export const schemaStaffType = z.object({
  actif: z.boolean(),
  salonId: identifiant,
  roleId: identifiant,
});

export type ReglageStaff = { actif: boolean; salonId: string; roleId: string };
export type ReglagesStaff = Record<(typeof TYPES_STAFF)[number], ReglageStaff>;

/** Réglages staff lus en base (JSON libre) : valeurs par défaut pour les clés absentes. */
export function lireReglagesStaff(json: unknown): ReglagesStaff {
  const objet = (json && typeof json === "object" ? json : {}) as Record<string, unknown>;
  return Object.fromEntries(
    TYPES_STAFF.map((t) => {
      const r = schemaStaffType.safeParse(objet[t]);
      return [t, r.success ? r.data : { actif: false, salonId: "", roleId: "" }];
    }),
  ) as ReglagesStaff;
}

export const schemaParametresDiscord = z
  .object({
    actif: z.boolean(),
    statutBot: z.string().trim().max(128),
    serveurStaffId: identifiant,
    salonTestId: identifiant,
    staff: z.record(z.string(), schemaStaffType),
  })
  .superRefine((p, ctx) => {
    for (const [type, r] of Object.entries(p.staff)) {
      if (r.actif && !r.salonId)
        ctx.addIssue({ code: "custom", message: `Salon requis pour « ${libelleType(type)} ».` });
      if (r.actif && !p.serveurStaffId)
        ctx.addIssue({ code: "custom", message: "Serveur staff requis pour activer un message." });
    }
  });

const libelleType = (t: string) => (estTypeMessage(t) ? TYPES_MESSAGE[t].libelle : t);

// ── Invitation ──────────────────────────────────────────────────────────────

/** Voir les salons, envoyer des messages, intégrer des liens, joindre des fichiers. */
export const PERMISSIONS_BOT = 1024 + 2048 + 16384 + 32768;

export function lienInvitation(clientId: string): string | null {
  if (!estIdentifiantDiscord(clientId)) return null;
  const q = new URLSearchParams({
    client_id: clientId.trim(),
    permissions: String(PERMISSIONS_BOT),
    scope: "bot applications.commands",
  });
  return `https://discord.com/oauth2/authorize?${q}`;
}

// ── Erreurs et nouvelles tentatives ────────────────────────────────────────

export type ClasseErreur =
  /** Réseau, limite de débit, panne : nouvel essai */
  | "TEMPORAIRE"
  /** Salon ou serveur inaccessible : abonnement en pause */
  | "ACCES"
  /** Message refusé (contenu, message d'origine supprimé) : abandon */
  | "DEFINITIVE";

const CODES_ACCES = new Set([10003, 10004, 50001, 50013]);

/** Classe une erreur de l'API Discord par son code JSON et son statut HTTP. */
export function classerErreur(e: { code?: number | string; status?: number }): ClasseErreur {
  const code = typeof e.code === "number" ? e.code : Number.NaN;
  if (CODES_ACCES.has(code)) return "ACCES";
  if (e.status === 429 || (e.status !== undefined && e.status >= 500)) return "TEMPORAIRE";
  if (e.status !== undefined && e.status >= 400) return "DEFINITIVE";
  return "TEMPORAIRE";
}

export const MOTIFS_PAUSE: Record<number, string> = {
  10003: "Salon introuvable (supprimé ?)",
  10004: "Serveur inaccessible",
  50001: "Le bot n'a pas accès au salon",
  50013: "Permission manquante dans le salon",
};

export const motifPause = (code: number | string | undefined) =>
  (typeof code === "number" && MOTIFS_PAUSE[code]) || "Salon inaccessible";

export const TENTATIVES_MAX = 5;

/** Délai avant le n-ième nouvel essai : 30 s, 1 min, 2 min, 4 min… plafonné à 30 min. */
export const delaiNouvelEssaiMs = (tentatives: number) =>
  Math.min(30_000 * 2 ** Math.max(0, tentatives - 1), 30 * 60_000);

/** Événements et envois purgés au-delà de cette ancienneté (§ 3). */
export const CONSERVATION_JOURS = 90;

// ── Annonces ────────────────────────────────────────────────────────────────

export type GenreAnnonce = "CARTES" | "RETOUR_STOCK" | "BOOSTERS" | "PROMOTION";

export const TYPE_DE_GENRE: Record<GenreAnnonce, TypeMessageDiscord> = {
  CARTES: "NOUVELLES_CARTES",
  RETOUR_STOCK: "RETOUR_STOCK",
  BOOSTERS: "NOUVEAUX_BOOSTERS",
  PROMOTION: "PROMOTION",
};

export const LIBELLES_GENRE: Record<GenreAnnonce, string> = {
  CARTES: "Nouvelles cartes",
  RETOUR_STOCK: "Retours en stock",
  BOOSTERS: "Nouveaux boosters",
  PROMOTION: "Promotion",
};

const lienAnnonce = z
  .string()
  .trim()
  .max(512)
  .refine((s) => s === "" || /^https:\/\/[^\s]+$/.test(s) || /^\/[^\s]*$/.test(s), {
    message: "Lien invalide : adresse https:// ou chemin du site (/cards…).",
  });

export const schemaAnnonce = z
  .object({
    genre: z.enum(["CARTES", "RETOUR_STOCK", "BOOSTERS", "PROMOTION"]),
    titre: z.string().trim().max(LIMITES.titre),
    texte: z.string().trim().max(LIMITES.texte, "Texte trop long."),
    lien: lienAnnonce,
    libelleBouton: z.string().trim().max(LIMITES.bouton),
    carteIds: z.array(z.string().min(1)).max(100),
    typeBoosterIds: z.array(z.string().min(1)).max(50),
  })
  .superRefine((a, ctx) => {
    if (a.genre === "PROMOTION" && !a.titre)
      ctx.addIssue({ code: "custom", message: "Titre requis pour une promotion." });
    // Hors promotion, le texte est l'introduction du message (contenu ≤ 2 000).
    if (a.genre !== "PROMOTION" && a.texte.length > LIMITES.contenu - 30)
      ctx.addIssue({ code: "custom", message: "Introduction trop longue." });
    if (a.libelleBouton && !a.lien)
      ctx.addIssue({ code: "custom", message: "Un bouton demande un lien." });
  });

export type SaisieAnnonce = z.infer<typeof schemaAnnonce>;

/** Une annonce prête à l'envoi a au moins un élément (cartes, boosters) ou un titre (promotion). */
export function verifierAnnoncePrete(a: {
  genre: GenreAnnonce;
  titre: string;
  carteIds: readonly string[];
  typeBoosterIds: readonly string[];
}): void {
  if (
    a.genre === "PROMOTION"
      ? !a.titre.trim()
      : (a.genre === "BOOSTERS" ? a.typeBoosterIds : a.carteIds).length === 0
  )
    throw new ErreurMetier(
      a.genre === "PROMOTION" ? "Titre requis." : "Sélectionnez au moins un élément à annoncer.",
    );
}

// ── Exemples (aperçu et envoi de test) ─────────────────────────────────────

const FIN_EXEMPLE = new Date("2026-12-12T20:00:00Z");

/** Élément fictif par type : aperçu du panel et message de test. */
export const EXEMPLES: Record<TypeMessageDiscord, Element> = {
  DEMANDE_BOOSTER: valeursDemandeBooster({
    id: "exemple",
    prenom: "Ada",
    nom: "Lovelace",
    telephone: "555-0142",
    typeNom: "Éclat",
    quantite: 3,
    montant: 15000,
  }),
  OUVERTURE_BOOSTER: {
    ...valeursOuvertureBooster({
      numero: "BPB-2026-0042",
      prenom: "Ada",
      nom: "Lovelace",
      typeNom: "Éclat",
      carteNom: "Dragon d'or",
      rareteNom: "Légendaire",
      carteId: "exemple",
    }),
    _image: "/images/bp-logo.png",
  },
  DEMANDE_LICENCE: valeursDemandeLicence({
    nomRp: "Jack Hawkins",
    telephone: "555-0177",
    permis: "Licence de pilote d'avion",
    domaine: "Aérien",
    message: "Bonjour, je souhaite passer la licence la semaine prochaine.",
  }),
  NOUVELLES_CARTES: {
    ...valeursCarte({
      id: "exemple",
      nom: "Dragon d'or",
      categorie: "Mythes",
      prix: 28000,
      stock: 2,
      avecPhoto: false,
    }),
    _image: "/images/bp-logo.png",
  },
  RETOUR_STOCK: {
    ...valeursCarte({
      id: "exemple",
      nom: "Loup des neiges",
      categorie: "Faune",
      prix: 9000,
      stock: 1,
      avecPhoto: false,
    }),
    _image: "/images/bp-logo.png",
  },
  NOUVEAUX_BOOSTERS: {
    ...valeursBooster({
      nom: "Couronne",
      description: "Une carte épuisée, introuvable ailleurs.",
      prix: 50000,
      illustration: null,
    }),
    _image: "/images/bp-logo.png",
  },
  PROMOTION: {
    ...valeursPromotion({
      titre: "Week-end boosters",
      texte: "**−20 %** sur tous les boosters jusqu'à dimanche soir.",
      image: null,
      lien: "/cards/boosters",
      libelleBouton: "J'en profite",
    }),
    _image: "/images/bp-logo.png",
  },
  ENCHERE_OUVERTE: {
    ...valeursEnchere({
      id: "exemple",
      carteId: "exemple",
      carteNom: "Phénix",
      avecPhoto: false,
      montantDepart: 10000,
      pas: 500,
      fin: FIN_EXEMPLE,
    }),
    _image: "/images/bp-logo.png",
  },
  ENCHERE_OFFRE: valeursEnchere({
    id: "exemple",
    carteId: "exemple",
    carteNom: "Phénix",
    avecPhoto: false,
    montant: 12500,
    fin: FIN_EXEMPLE,
  }),
  ENCHERE_TERMINEE: {
    ...valeursEnchere({
      id: "exemple",
      carteId: "exemple",
      carteNom: "Phénix",
      avecPhoto: false,
      montant: 14000,
    }),
    _image: "/images/bp-logo.png",
  },
};

// ── Aperçu du markdown Discord (panel) ─────────────────────────────────────

export type Segment = { texte: string; gras?: boolean; italique?: boolean; date?: boolean };

const formaterHorodatage = (secondes: number, style: string, fuseau: string) => {
  const d = new Date(secondes * 1000);
  if (style === "R") return "dans quelques jours";
  return d.toLocaleString("fr-FR", {
    timeZone: fuseau,
    dateStyle: "long",
    timeStyle: "short",
  });
};

/**
 * Découpe un texte Discord en segments affichables : **gras**, *italique*, échappements
 * (\*), horodatages <t:…> et espaces sans chasse retirés. Suffisant pour l'aperçu du panel.
 */
export function segmentsApercu(texte: string, fuseau = "Europe/Paris"): Segment[] {
  const segments: Segment[] = [];
  const motif = /\\(.)|\*\*((?:\\.|[^\\])+?)\*\*|\*((?:\\.|[^\\*])+?)\*|<t:(\d+):([a-zA-Z])>/g;
  let dernier = 0;
  const pousser = (s: Segment) => {
    const t = s.texte.replaceAll(ESPACE_SANS_CHASSE, "");
    if (t) segments.push({ ...s, texte: t });
  };
  for (const m of texte.matchAll(motif)) {
    if (m.index > dernier) pousser({ texte: texte.slice(dernier, m.index) });
    if (m[1] !== undefined) pousser({ texte: m[1] });
    else if (m[2] !== undefined) pousser({ texte: m[2].replace(/\\(.)/g, "$1"), gras: true });
    else if (m[3] !== undefined) pousser({ texte: m[3].replace(/\\(.)/g, "$1"), italique: true });
    else pousser({ texte: formaterHorodatage(Number(m[4]), m[5]!, fuseau), date: true });
    dernier = m.index + m[0].length;
  }
  if (dernier < texte.length) pousser({ texte: texte.slice(dernier) });
  // Fusionne les segments simples consécutifs (échappements).
  return segments.reduce<Segment[]>((acc, s) => {
    const p = acc.at(-1);
    if (p && !p.gras && !p.italique && !p.date && !s.gras && !s.italique && !s.date)
      p.texte += s.texte;
    else acc.push({ ...s });
    return acc;
  }, []);
}
