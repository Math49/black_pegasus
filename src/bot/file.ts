import type { Prisma } from "@/generated/prisma/client";
import {
  construireMessage,
  estTypeStaff,
  lireReglagesStaff,
  schemaDonnees,
  type MessageDiscord,
  type Modele,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import {
  BAIL_ENVOI_MS,
  deciderMaj,
  destinations,
  estCibleTest,
  issueEnvoi,
} from "@/domaine/discordFile";
import type { Base } from "./base";

// File d'envoi (CONCEPTION-DISCORD § 4) : distribution des événements en envois, puis envoi.
// Plusieurs instances peuvent tourner : chaque ligne est réservée par FOR UPDATE SKIP LOCKED.

/** Accès à Discord : implémenté par discord.js, remplacé par un faux dans les essais. */
export interface PorteDiscord {
  /** Envoie dans un salon ; vérifie que le salon appartient bien au serveur attendu. */
  envoyer(guildId: string, salonId: string, message: MessageDiscord): Promise<string>;
  modifier(
    guildId: string,
    salonId: string,
    messageId: string,
    message: MessageDiscord,
  ): Promise<void>;
}

export type ErreurPorte = { code?: number | string; status?: number; message: string };

const LOT = 20;

/** Distribue les événements en attente ; renvoie le nombre d'événements traités. */
export async function distribuer(base: Base, maintenant = new Date()): Promise<number> {
  return base.$transaction(async (tx) => {
    const lignes = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "EvenementDiscord" WHERE "distribueLe" IS NULL
      ORDER BY "creeLe" LIMIT ${LOT} FOR UPDATE SKIP LOCKED`;
    if (lignes.length === 0) return 0;
    const evenements = await tx.evenementDiscord.findMany({
      where: { id: { in: lignes.map((l) => l.id) } },
      orderBy: { creeLe: "asc" },
    });
    const p = await tx.parametresDiscord.findUnique({ where: { id: 1 } });
    const staff = lireReglagesStaff(p?.staff);
    let traites = 0;
    for (const e of evenements) {
      const type = e.type as TypeMessageDiscord;
      if (e.maj) {
        const origine = await tx.envoiDiscord.findFirst({
          where: { evenement: { cible: e.cible, maj: false } },
          orderBy: { creeLe: "desc" },
        });
        const decision = deciderMaj(origine, maintenant.getTime() - e.creeLe.getTime());
        if (decision.action === "attendre") continue;
        if (decision.action === "modifier")
          await tx.envoiDiscord.create({
            data: {
              evenementId: e.id,
              guildId: decision.guildId,
              salonId: decision.salonId,
              messageId: decision.messageId,
            },
          });
      } else {
        const abonnements =
          estTypeStaff(type) || estCibleTest(e.cible)
            ? []
            : await tx.abonnementServeur.findMany({
                where: { type },
                include: { serveur: { select: { bloque: true, retireLe: true } } },
              });
        const cibles = destinations(type, e.cible, {
          serveurStaffId: p?.serveurStaffId ?? null,
          salonTestId: p?.salonTestId ?? null,
          staff,
          abonnements,
        });
        if (cibles.length)
          await tx.envoiDiscord.createMany({
            data: cibles.map((c) => ({ evenementId: e.id, ...c })),
          });
      }
      await tx.evenementDiscord.update({ where: { id: e.id }, data: { distribueLe: maintenant } });
      traites++;
    }
    return traites;
  });
}

/** Réserve des envois dus (bail de 2 min) et les renvoie avec leur événement. */
async function reserverEnvois(base: Base, maintenant: Date) {
  return base.$transaction(async (tx) => {
    const lignes = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "EnvoiDiscord"
      WHERE statut IN ('EN_ATTENTE', 'ECHEC') AND "prochainEssai" <= ${maintenant}
      ORDER BY "creeLe" LIMIT ${LOT} FOR UPDATE SKIP LOCKED`;
    if (lignes.length === 0) return [];
    const ids = lignes.map((l) => l.id);
    await tx.envoiDiscord.updateMany({
      where: { id: { in: ids } },
      data: {
        prochainEssai: new Date(maintenant.getTime() + BAIL_ENVOI_MS),
        tentatives: { increment: 1 },
      },
    });
    return tx.envoiDiscord.findMany({
      where: { id: { in: ids } },
      include: { evenement: true },
      orderBy: { creeLe: "asc" },
    });
  });
}

type Contexte = { baseUrl: string; serveurStaffId: string | null; modeles: Map<string, Modele> };

/** Message à envoyer (ou à modifier) pour un envoi ; null si le modèle manque. */
async function preparer(
  base: Base,
  envoi: Awaited<ReturnType<typeof reserverEnvois>>[number],
  ctx: Contexte,
): Promise<MessageDiscord | null> {
  const e = envoi.evenement;
  const type = e.type as TypeMessageDiscord;
  const modele = ctx.modeles.get(type);
  if (!modele) return null;
  let donnees = schemaDonnees.parse(e.donnees);
  if (e.maj) {
    // Le message d'origine est reconstruit, avec le suivi de la mise à jour.
    const origine = await base.evenementDiscord.findFirst({
      where: { cible: e.cible, maj: false },
      orderBy: { creeLe: "desc" },
    });
    if (!origine) return null;
    donnees = { ...schemaDonnees.parse(origine.donnees), suivi: donnees.suivi };
  }
  return construireMessage({ type, modele, donnees, baseUrl: ctx.baseUrl, roleId: envoi.roleId });
}

/** Envoie les envois dus ; renvoie le nombre de tentatives faites. */
export async function envoyer(
  base: Base,
  porte: PorteDiscord,
  baseUrl: string,
  maintenant = () => new Date(),
): Promise<number> {
  const envois = await reserverEnvois(base, maintenant());
  if (envois.length === 0) return 0;
  const [p, modeles] = await Promise.all([
    base.parametresDiscord.findUnique({ where: { id: 1 } }),
    base.modeleMessage.findMany(),
  ]);
  const ctx: Contexte = {
    baseUrl,
    serveurStaffId: p?.serveurStaffId ?? null,
    modeles: new Map(modeles.map((m) => [m.type, m])),
  };
  for (const envoi of envois) {
    const e = envoi.evenement;
    const staff = estTypeStaff(e.type as TypeMessageDiscord) || estCibleTest(e.cible);
    // Le serveur staff est revérifié à chaque envoi : ses messages ne partent jamais ailleurs.
    if (staff && envoi.guildId !== ctx.serveurStaffId) {
      await base.envoiDiscord.update({
        where: { id: envoi.id },
        data: { statut: "ABANDONNE", erreur: "Serveur staff modifié depuis la mise en file" },
      });
      continue;
    }
    const message = await preparer(base, envoi, ctx);
    if (!message) {
      await base.envoiDiscord.update({
        where: { id: envoi.id },
        data: { statut: "ABANDONNE", erreur: "Modèle ou message d'origine introuvable" },
      });
      continue;
    }
    let resultat: { messageId: string } | { erreur: ErreurPorte };
    try {
      if (e.maj && envoi.messageId) {
        await porte.modifier(envoi.guildId, envoi.salonId, envoi.messageId, message);
        resultat = { messageId: envoi.messageId };
      } else resultat = { messageId: await porte.envoyer(envoi.guildId, envoi.salonId, message) };
    } catch (err) {
      const x = err as Partial<ErreurPorte>;
      resultat = { erreur: { code: x.code, status: x.status, message: String(x.message ?? err) } };
    }
    const issue = issueEnvoi({
      resultat,
      tentatives: envoi.tentatives,
      maintenant: maintenant(),
      abonnement: !staff,
    });
    const data: Prisma.EnvoiDiscordUpdateInput =
      issue.statut === "ENVOYE"
        ? { statut: "ENVOYE", messageId: issue.messageId, envoyeLe: maintenant(), erreur: null }
        : issue.statut === "ECHEC"
          ? { statut: "ECHEC", erreur: issue.erreur, prochainEssai: issue.prochainEssai }
          : { statut: "ABANDONNE", erreur: issue.erreur };
    await base.envoiDiscord.update({ where: { id: envoi.id }, data });
    if (issue.statut === "ABANDONNE" && issue.pause)
      await base.abonnementServeur.updateMany({
        where: { guildId: envoi.guildId, salonId: envoi.salonId, type: e.type },
        data: { pause: issue.pause },
      });
  }
  return envois.length;
}

/** Purge des événements anciens (les envois suivent par cascade). */
export async function purger(base: Base, conservationJours: number, maintenant = new Date()) {
  const limite = new Date(maintenant.getTime() - conservationJours * 24 * 3600_000);
  const { count } = await base.evenementDiscord.deleteMany({ where: { creeLe: { lt: limite } } });
  return count;
}
