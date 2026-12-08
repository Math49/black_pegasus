import type { Base } from "./base";

// Serveurs où le bot est présent (CONCEPTION-DISCORD § 6) : arrivée, départ, blocage.

export type InfosServeur = { guildId: string; nom: string; icone: string | null; membres: number };

/** Arrivée (ou mise à jour) d'un serveur. Renvoie « bloque » si le bot doit le quitter. */
export async function enregistrerServeur(
  base: Base,
  s: InfosServeur,
  maintenant = new Date(),
): Promise<"bloque" | "nouveau" | "connu"> {
  const existant = await base.serveurDiscord.findUnique({ where: { guildId: s.guildId } });
  if (existant?.bloque) return "bloque";
  const infos = { nom: s.nom, icone: s.icone, membres: s.membres };
  await base.serveurDiscord.upsert({
    where: { guildId: s.guildId },
    create: { guildId: s.guildId, ...infos, ajouteLe: maintenant },
    update: { ...infos, retireLe: null },
  });
  return !existant || existant.retireLe ? "nouveau" : "connu";
}

export async function retirerServeur(base: Base, guildId: string, maintenant = new Date()) {
  await base.serveurDiscord.updateMany({
    where: { guildId, retireLe: null },
    data: { retireLe: maintenant },
  });
}

/**
 * Au démarrage : les serveurs présents sont enregistrés, ceux de la base absents de Discord
 * sont marqués retirés. Renvoie les serveurs bloqués à quitter.
 */
export async function synchroniserServeurs(
  base: Base,
  presents: InfosServeur[],
  maintenant = new Date(),
): Promise<string[]> {
  const aQuitter: string[] = [];
  for (const s of presents)
    if ((await enregistrerServeur(base, s, maintenant)) === "bloque") aQuitter.push(s.guildId);
  await base.serveurDiscord.updateMany({
    where: { retireLe: null, guildId: { notIn: presents.map((s) => s.guildId) } },
    data: { retireLe: maintenant },
  });
  return aQuitter;
}

/** Serveurs bloqués depuis le panel où le bot est encore présent. */
export async function serveursBloques(base: Base, presents: string[]) {
  const bloques = await base.serveurDiscord.findMany({
    where: { bloque: true, guildId: { in: presents } },
    select: { guildId: true },
  });
  return bloques.map((b) => b.guildId);
}
