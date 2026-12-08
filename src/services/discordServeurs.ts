import "server-only";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { ErreurMetier } from "@/domaine/types";
import type { CompteConnecte } from "@/lib/garde";
import { maintenant } from "@/lib/horloge";
import { prisma } from "@/lib/prisma";
import { enTransaction } from "@/lib/transaction";
import { journaliser } from "./audit";

// Discord › Serveurs (CONCEPTION-DISCORD D14, § 7) : serveurs où le bot a été ajouté.

export type FiltreServeurs = "presents" | "partis" | "bloques";

const FILTRES = {
  presents: { retireLe: null, bloque: false },
  partis: { retireLe: { not: null }, bloque: false },
  bloques: { bloque: true },
} as const;

export async function lireServeurs(filtre: FiltreServeurs) {
  await connection();
  const [serveurs, compteurs] = await Promise.all([
    prisma.serveurDiscord.findMany({
      where: FILTRES[filtre],
      orderBy: [{ membres: "desc" }, { nom: "asc" }],
      take: 500,
      include: {
        abonnements: { select: { type: true, actif: true, pause: true } },
        bloquePar: { select: { nomRp: true, nomAffiche: true, pseudo: true, discordId: true } },
      },
    }),
    Promise.all(
      (Object.keys(FILTRES) as FiltreServeurs[]).map(
        async (f) => [f, await prisma.serveurDiscord.count({ where: FILTRES[f] })] as const,
      ),
    ),
  ]);
  return { serveurs, compteurs: Object.fromEntries(compteurs) as Record<FiltreServeurs, number> };
}

/** Bloque (le bot quitte le serveur à son prochain battement) ou débloque un serveur. */
export async function bloquerServeur(acteur: CompteConnecte, guildId: string, bloque: boolean) {
  const instant = await maintenant();
  await enTransaction(async (tx) => {
    const s = await tx.serveurDiscord.findUnique({ where: { guildId } });
    if (!s) throw new ErreurMetier("Serveur introuvable.");
    if (s.bloque === bloque) return;
    const p = await tx.parametresDiscord.findUnique({ where: { id: 1 } });
    if (bloque && p?.serveurStaffId === guildId)
      throw new ErreurMetier("Le serveur staff ne peut pas être bloqué.");
    await tx.serveurDiscord.update({
      where: { guildId },
      data: bloque
        ? { bloque: true, bloqueLe: instant, bloqueParId: acteur.id }
        : { bloque: false, bloqueLe: null, bloqueParId: null },
    });
    await journaliser(tx, {
      compteId: acteur.id,
      action: bloque ? "discord.serveur.bloquer" : "discord.serveur.debloquer",
      cible: `ServeurDiscord:${guildId}`,
      details: { nom: s.nom },
    });
  });
  revalidatePath("/admin/discord", "layout");
}
