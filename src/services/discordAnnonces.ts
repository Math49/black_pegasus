import "server-only";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import {
  TYPE_DE_GENRE,
  decouper,
  valeursBooster,
  valeursCarte,
  valeursPromotion,
  verifierAnnoncePrete,
  type DonneesEvenement,
  type Element,
  type GenreAnnonce,
  type SaisieAnnonce,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import { ErreurMetier } from "@/domaine/types";
import type { ImageEnvoyee } from "@/lib/fichiers";
import type { CompteConnecte } from "@/lib/garde";
import { maintenant } from "@/lib/horloge";
import { prisma } from "@/lib/prisma";
import { enTransaction, type Tx } from "@/lib/transaction";
import { journaliser } from "./audit";
import { botActif } from "./discordFile";
import { enregistrerFichier, supprimerFichier } from "./stockage";

// Discord › Annonces (CONCEPTION-DISCORD D10) : brouillons, test, envoi aux serveurs abonnés.

const idsDe = (json: Prisma.JsonValue) =>
  Array.isArray(json) ? json.filter((x): x is string => typeof x === "string") : [];

/** Serveurs qui recevraient un type de message (abonnement actif, serveur présent). */
const filtreAbonnes = (type: TypeMessageDiscord) => ({
  type,
  actif: true,
  pause: null,
  serveur: { bloque: false, retireLe: null },
});

export async function lireEcranAnnonces() {
  await connection();
  const [annonces, cartes, boosters, abonnes, actif, modeles] = await Promise.all([
    prisma.annonce.findMany({
      orderBy: [{ statut: "asc" }, { creeLe: "desc" }],
      take: 100,
      include: {
        creePar: { select: { nomRp: true, nomAffiche: true, pseudo: true, discordId: true } },
        envoyeePar: { select: { nomRp: true, nomAffiche: true, pseudo: true, discordId: true } },
        evenements: { select: { envois: { select: { statut: true } } } },
      },
    }),
    prisma.carte.findMany({
      where: { supprimeLe: null, visible: true },
      orderBy: [{ categorie: { ordre: "asc" } }, { ordre: "asc" }],
      select: {
        id: true,
        nom: true,
        prix: true,
        stock: true,
        photo: true,
        annonceeLe: true,
        categorie: { select: { nom: true } },
      },
    }),
    prisma.typeBooster.findMany({
      where: { supprimeLe: null, visible: true },
      orderBy: { ordre: "asc" },
      select: {
        id: true,
        nom: true,
        description: true,
        prix: true,
        illustration: true,
        annonceLe: true,
      },
    }),
    Promise.all(
      (["NOUVELLES_CARTES", "RETOUR_STOCK", "NOUVEAUX_BOOSTERS", "PROMOTION"] as const).map(
        async (t) =>
          [t, await prisma.abonnementServeur.count({ where: filtreAbonnes(t) })] as const,
      ),
    ),
    botActif(prisma),
    prisma.modeleMessage.findMany({
      where: {
        type: { in: ["NOUVELLES_CARTES", "RETOUR_STOCK", "NOUVEAUX_BOOSTERS", "PROMOTION"] },
      },
    }),
  ]);
  return {
    actif,
    modeles,
    abonnes: Object.fromEntries(abonnes) as Record<TypeMessageDiscord, number>,
    cartes,
    boosters,
    annonces: annonces.map((a) => {
      const envois = a.evenements.flatMap((e) => e.envois);
      return {
        ...a,
        carteIds: idsDe(a.carteIds),
        typeBoosterIds: idsDe(a.typeBoosterIds),
        envois: {
          total: envois.length,
          envoyes: envois.filter((e) => e.statut === "ENVOYE").length,
          echecs: envois.filter((e) => e.statut === "ABANDONNE").length,
        },
      };
    }),
  };
}

function revaliderAnnonces() {
  revalidatePath("/admin/discord", "layout");
}

/** Crée ou modifie un brouillon. `image` : nouvelle image (promotion) ; `retirerImage`. */
export async function enregistrerAnnonce(
  acteur: CompteConnecte,
  id: string | null,
  saisie: SaisieAnnonce,
  image: ImageEnvoyee | null,
  retirerImage: boolean,
) {
  const cle = image ? await enregistrerFichier("photos", image.octets, image.extension) : null;
  let ancienne: string | null = null;
  const resultat = await enTransaction(async (tx) => {
    const data = {
      ...saisie,
      lien: saisie.lien || null,
      libelleBouton: saisie.libelleBouton || null,
      // Seules les promotions portent une image propre.
      ...(saisie.genre !== "PROMOTION" || retirerImage ? { image: null } : {}),
      ...(cle ? { image: cle } : {}),
    };
    let annonce;
    if (id) {
      const avant = await tx.annonce.findUnique({ where: { id } });
      if (!avant) throw new ErreurMetier("Annonce introuvable.");
      if (avant.statut !== "BROUILLON")
        throw new ErreurMetier("Une annonce envoyée ne se modifie plus.");
      if (avant.image && data.image !== undefined && data.image !== avant.image)
        ancienne = avant.image;
      annonce = await tx.annonce.update({ where: { id }, data });
    } else annonce = await tx.annonce.create({ data: { ...data, creeParId: acteur.id } });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "discord.annonce",
      cible: `Annonce:${annonce.id}`,
      details: { genre: saisie.genre },
    });
    return { id: annonce.id, image: annonce.image };
  }).catch(async (e) => {
    if (cle) await supprimerFichier(cle);
    throw e;
  });
  if (ancienne) await supprimerFichier(ancienne);
  revaliderAnnonces();
  return resultat;
}

export async function supprimerAnnonce(acteur: CompteConnecte, id: string) {
  const image = await enTransaction(async (tx) => {
    const a = await tx.annonce.findUnique({ where: { id } });
    if (!a) throw new ErreurMetier("Annonce introuvable.");
    if (a.statut !== "BROUILLON") throw new ErreurMetier("Une annonce envoyée ne se supprime pas.");
    await tx.annonce.delete({ where: { id } });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "discord.annonce.supprimer",
      cible: `Annonce:${id}`,
    });
    return a.image;
  });
  if (image) await supprimerFichier(image);
  revaliderAnnonces();
}

/** Messages d'une annonce : un par paquet de 10 cartes ou boosters, l'introduction en tête. */
async function messagesAnnonce(
  tx: Tx,
  a: {
    genre: GenreAnnonce;
    titre: string;
    texte: string;
    image: string | null;
    lien: string | null;
    libelleBouton: string | null;
    carteIds: string[];
    typeBoosterIds: string[];
  },
): Promise<DonneesEvenement[]> {
  verifierAnnoncePrete(a);
  let elements: Element[];
  if (a.genre === "PROMOTION") return [{ elements: [valeursPromotion(a)] }];
  if (a.genre === "BOOSTERS") {
    const types = await tx.typeBooster.findMany({
      where: { id: { in: a.typeBoosterIds }, supprimeLe: null, visible: true },
      orderBy: { ordre: "asc" },
    });
    elements = types.map(valeursBooster);
  } else {
    const cartes = await tx.carte.findMany({
      where: { id: { in: a.carteIds }, supprimeLe: null, visible: true },
      orderBy: [{ categorie: { ordre: "asc" } }, { ordre: "asc" }],
      include: { categorie: { select: { nom: true } } },
    });
    elements = cartes.map((c) =>
      valeursCarte({
        id: c.id,
        nom: c.nom,
        categorie: c.categorie.nom,
        prix: c.prix,
        stock: c.stock,
        avecPhoto: c.photo !== null,
      }),
    );
  }
  if (elements.length === 0)
    throw new ErreurMetier("Aucun élément sélectionné n’est encore visible sur le site.");
  return decouper(elements).map((paquet, i) => ({
    ...(i === 0 && a.texte ? { intro: a.texte } : {}),
    elements: paquet,
  }));
}

const lireAnnonce = async (tx: Tx, id: string) => {
  const a = await tx.annonce.findUnique({ where: { id } });
  if (!a) throw new ErreurMetier("Annonce introuvable.");
  return { ...a, carteIds: idsDe(a.carteIds), typeBoosterIds: idsDe(a.typeBoosterIds) };
};

/** Envoi de test : salon de test du serveur staff, même mise en forme. */
export async function testerAnnonce(acteur: CompteConnecte, id: string) {
  await enTransaction(async (tx) => {
    const p = await tx.parametresDiscord.findUnique({ where: { id: 1 } });
    if (!p?.serveurStaffId || !p.salonTestId)
      throw new ErreurMetier("Salon de test non réglé (Discord › Réglages).");
    const a = await lireAnnonce(tx, id);
    for (const donnees of await messagesAnnonce(tx, a))
      await tx.evenementDiscord.create({
        data: {
          type: TYPE_DE_GENRE[a.genre],
          cible: `Test:Annonce:${id}`,
          donnees: donnees as Prisma.InputJsonValue,
        },
      });
    await journaliser(tx, { compteId: acteur.id, action: "discord.test", cible: `Annonce:${id}` });
  });
}

/** Envoi aux serveurs abonnés : un événement par message, éléments marqués annoncés. */
export async function envoyerAnnonce(acteur: CompteConnecte, id: string) {
  const instant = await maintenant();
  const r = await enTransaction(async (tx) => {
    if (!(await botActif(tx))) throw new ErreurMetier("Le bot est désactivé (Discord › Réglages).");
    await tx.$queryRaw`SELECT id FROM "Annonce" WHERE id = ${id} FOR UPDATE`;
    const a = await lireAnnonce(tx, id);
    if (a.statut !== "BROUILLON") throw new ErreurMetier("Cette annonce a déjà été envoyée.");
    const type = TYPE_DE_GENRE[a.genre];
    const messages = await messagesAnnonce(tx, a);
    for (const donnees of messages)
      await tx.evenementDiscord.create({
        data: {
          type,
          cible: `Annonce:${id}`,
          annonceId: id,
          donnees: donnees as Prisma.InputJsonValue,
        },
      });
    if (a.genre === "CARTES" || a.genre === "RETOUR_STOCK")
      await tx.carte.updateMany({
        where: { id: { in: a.carteIds } },
        data: { annonceeLe: instant },
      });
    if (a.genre === "BOOSTERS")
      await tx.typeBooster.updateMany({
        where: { id: { in: a.typeBoosterIds } },
        data: { annonceLe: instant },
      });
    await tx.annonce.update({
      where: { id },
      data: { statut: "ENVOYEE", envoyeeLe: instant, envoyeeParId: acteur.id },
    });
    const serveurs = await tx.abonnementServeur.count({ where: filtreAbonnes(type) });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "discord.annonce.envoyer",
      cible: `Annonce:${id}`,
      details: { genre: a.genre, messages: messages.length, serveurs },
    });
    return { serveurs };
  });
  revaliderAnnonces();
  return r;
}
