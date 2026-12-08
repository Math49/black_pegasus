import "server-only";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import {
  EXEMPLES,
  TYPES,
  lienInvitation,
  lireReglagesStaff,
  verifierModele,
  type Modele,
  type ReglagesStaff,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import { ErreurMetier } from "@/domaine/types";
import type { CompteConnecte } from "@/lib/garde";
import { prisma } from "@/lib/prisma";
import { enTransaction } from "@/lib/transaction";
import { journaliser } from "./audit";

// Discord › Réglages (CONCEPTION-DISCORD § 7) : bot, serveur staff, modèles, envoi de test.

/** Le bot écrit son battement de cœur toutes les 30 s : au-delà de 90 s, il est hors ligne. */
export const DELAI_HORS_LIGNE_MS = 90_000;

export async function lireParametresDiscord() {
  return (
    (await prisma.parametresDiscord.findUnique({ where: { id: 1 } })) ??
    (await prisma.parametresDiscord.create({ data: { id: 1 } }))
  );
}

export async function lireReglagesDiscord() {
  await connection();
  const [p, modeles, file] = await Promise.all([
    lireParametresDiscord(),
    prisma.modeleMessage.findMany(),
    prisma.envoiDiscord.groupBy({
      by: ["statut"],
      _count: true,
      where: { creeLe: { gte: new Date(Date.now() - 7 * 24 * 3600_000) } },
    }),
  ]);
  const enAttente = await prisma.evenementDiscord.count({ where: { distribueLe: null } });
  const parType = new Map(modeles.map((m) => [m.type as TypeMessageDiscord, m]));
  return {
    parametres: {
      actif: p.actif,
      statutBot: p.statutBot,
      serveurStaffId: p.serveurStaffId ?? "",
      salonTestId: p.salonTestId ?? "",
      staff: lireReglagesStaff(p.staff),
    },
    // Heure réelle (et non l'horloge de démonstration) : le bot écrit l'heure réelle.
    etat: {
      enLigne: !!p.botVuLe && Date.now() - p.botVuLe.getTime() < DELAI_HORS_LIGNE_MS,
      vuLe: p.botVuLe,
      nom: p.botNom,
      avatar: p.botAvatar,
    },
    modeles: TYPES.map((type) => {
      const m = parType.get(type);
      return {
        type,
        existe: !!m,
        modele: {
          titre: m?.titre ?? "",
          texte: m?.texte ?? "",
          couleur: m?.couleur ?? "or",
          pied: m?.pied ?? "",
          libelleBouton: m?.libelleBouton ?? "",
          avecImage: m?.avecImage ?? true,
        } satisfies Modele,
      };
    }),
    file: {
      evenementsEnAttente: enAttente,
      ...Object.fromEntries(file.map((f) => [f.statut, f._count])),
    } as { evenementsEnAttente: number } & Partial<
      Record<"EN_ATTENTE" | "ECHEC" | "ENVOYE" | "ABANDONNE", number>
    >,
  };
}

function revaliderDiscord() {
  revalidatePath("/admin/discord", "layout");
  // Le bouton « S'abonner » du site suit l'activation du bot.
  revalidatePath("/", "layout");
}

export async function enregistrerParametresDiscord(
  acteur: CompteConnecte,
  d: {
    actif: boolean;
    statutBot: string;
    serveurStaffId: string;
    salonTestId: string;
    staff: ReglagesStaff;
  },
) {
  await enTransaction(async (tx) => {
    const data = {
      actif: d.actif,
      statutBot: d.statutBot,
      serveurStaffId: d.serveurStaffId || null,
      salonTestId: d.salonTestId || null,
      staff: d.staff as unknown as Prisma.InputJsonValue,
    };
    await tx.parametresDiscord.upsert({
      where: { id: 1 },
      create: { id: 1, ...data },
      update: data,
    });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "discord.parametres",
      cible: "ParametresDiscord:1",
      details: {
        actif: d.actif,
        serveurStaffId: d.serveurStaffId,
        staff: Object.fromEntries(
          Object.entries(d.staff).map(([t, r]) => [t, r.actif ? r.salonId : "désactivé"]),
        ),
      },
    });
  });
  revaliderDiscord();
}

export async function enregistrerModele(
  acteur: CompteConnecte,
  type: TypeMessageDiscord,
  modele: Modele,
) {
  verifierModele(type, modele);
  await enTransaction(async (tx) => {
    const data = { ...modele, modifieParId: acteur.id };
    await tx.modeleMessage.upsert({ where: { type }, create: { type, ...data }, update: data });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "discord.modele",
      cible: `ModeleMessage:${type}`,
    });
  });
  revaliderDiscord();
}

/**
 * Message de test dans le salon de test du serveur staff, avec l'exemple du type et le modèle
 * enregistré. Mis en file même bot désactivé : le bot doit être en ligne pour l'envoyer.
 */
export async function envoyerTest(acteur: CompteConnecte, type: TypeMessageDiscord) {
  await enTransaction(async (tx) => {
    const p = await tx.parametresDiscord.findUnique({ where: { id: 1 } });
    if (!p?.serveurStaffId || !p.salonTestId)
      throw new ErreurMetier("Renseignez le serveur staff et le salon de test, puis enregistrez.");
    if (!(await tx.modeleMessage.findUnique({ where: { type } })))
      throw new ErreurMetier("Enregistrez d’abord ce modèle.");
    await tx.evenementDiscord.create({
      data: {
        type,
        cible: `Test:${type}`,
        donnees: { intro: "Message de test", elements: [EXEMPLES[type]] },
      },
    });
    await journaliser(tx, {
      compteId: acteur.id,
      action: "discord.test",
      cible: `ModeleMessage:${type}`,
    });
  });
}

// ── Salons et rôles du serveur staff (API Discord) ─────────────────────────

export type OptionDiscord = { id: string; nom: string };
export type SalonsEtRoles = { salons: OptionDiscord[]; roles: OptionDiscord[] } | null;

/**
 * Salons textuels et rôles d'un serveur, lus avec le jeton du bot (bot présent sur le serveur).
 * Null si l'API est indisponible : le panel propose alors la saisie des identifiants.
 */
export async function lireSalonsEtRoles(guildId: string): Promise<SalonsEtRoles> {
  const jeton = process.env.DISCORD_BOT_TOKEN;
  if (!jeton || !/^\d{17,20}$/.test(guildId)) return null;
  const appel = async <T>(chemin: string) => {
    const r = await fetch(`https://discord.com/api/v10/guilds/${guildId}/${chemin}`, {
      headers: { Authorization: `Bot ${jeton}` },
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 60 },
    });
    if (!r.ok) throw new Error(`Discord ${r.status}`);
    return (await r.json()) as T;
  };
  try {
    const [salons, roles] = await Promise.all([
      appel<{ id: string; name: string; type: number; position: number }[]>("channels"),
      appel<{ id: string; name: string; position: number; managed: boolean }[]>("roles"),
    ]);
    return {
      // 0 : salon textuel, 5 : salon d'annonces.
      salons: salons
        .filter((s) => s.type === 0 || s.type === 5)
        .sort((a, b) => a.position - b.position)
        .map((s) => ({ id: s.id, nom: `#${s.name}` })),
      roles: roles
        .filter((r) => r.id !== guildId && !r.managed)
        .sort((a, b) => b.position - a.position)
        .map((r) => ({ id: r.id, nom: `@${r.name}` })),
    };
  } catch {
    return null;
  }
}

/** Lien d'invitation du bot pour le bouton public « S'abonner » ; null si le bot est désactivé. */
export async function lireLienAbonnement(): Promise<string | null> {
  const p = await prisma.parametresDiscord.findUnique({
    where: { id: 1 },
    select: { actif: true },
  });
  if (!p?.actif) return null;
  return lienInvitation(process.env.AUTH_DISCORD_ID ?? "");
}
