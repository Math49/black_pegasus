import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ActivityType,
  Client,
  Events,
  GatewayIntentBits,
  PermissionFlagsBits,
  type Guild,
} from "discord.js";
import { CONSERVATION_JOURS, couleurDiscord } from "@/domaine/discord";
import { creerBase } from "./base";
import { COMMANDES, traiterInteraction } from "./configurer";
import { annoncerFinsEncheres } from "./encheres";
import { distribuer, envoyer, purger } from "./file";
import { porteDiscordJs } from "./porteDiscord";
import {
  enregistrerServeur,
  retirerServeur,
  serveursBloques,
  synchroniserServeurs,
  type InfosServeur,
} from "./serveurs";

// Service bot Discord (docs/CONCEPTION-DISCORD.md § 6). Lancement : `npm run bot`.
// Variables : DISCORD_BOT_TOKEN, base de données (DATABASE_URL ou POSTGRES_*), AUTH_URL
// (adresse publique du site, pour les images et les liens).

const jeton = process.env.DISCORD_BOT_TOKEN;
const baseUrl = process.env.AUTH_URL ?? "";
if (!jeton) {
  // Sortie normale : le conteneur (restart: on-failure) reste arrêté tant qu'aucun jeton
  // n'est fourni, sans boucle de redémarrage.
  console.warn("⚠ DISCORD_BOT_TOKEN absent : bot non démarré.");
  process.exit(0);
}
if (!/^https?:\/\//.test(baseUrl)) console.warn("⚠ AUTH_URL absent : images et liens désactivés.");

/** Fichier touché à chaque battement de cœur (healthcheck du conteneur). */
export const FICHIER_VIE = path.join(tmpdir(), "bot-vivant");

const base = creerBase();
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const porte = porteDiscordJs(client);

const infos = (g: Guild): InfosServeur => ({
  guildId: g.id,
  nom: g.name,
  icone: g.iconURL({ size: 128 }),
  membres: g.memberCount,
});

const journal = (message: string, e?: unknown) =>
  console[e ? "error" : "log"](`[bot ${new Date().toISOString()}] ${message}`, e ?? "");

/** Boucle sans chevauchement : la tâche suivante attend la fin de la précédente. */
function boucle(nom: string, intervalleMs: number, tache: () => Promise<unknown>) {
  const tour = async () => {
    try {
      await tache();
    } catch (e) {
      journal(`échec de la tâche « ${nom} »`, e);
    }
    setTimeout(tour, intervalleMs);
  };
  void tour();
}

let statutAffiche: string | null = null;

async function battement() {
  const p = await base.parametresDiscord.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  const statut = p.statutBot.trim();
  if (statut !== statutAffiche) {
    client.user?.setPresence({
      activities: statut ? [{ type: ActivityType.Custom, name: "Statut", state: statut }] : [],
    });
    statutAffiche = statut;
  }
  await base.parametresDiscord.update({
    where: { id: 1 },
    data: {
      botVuLe: new Date(),
      botNom: client.user?.displayName ?? null,
      botAvatar: client.user?.displayAvatarURL({ size: 128 }) ?? null,
    },
  });
  // Serveurs bloqués depuis le panel : le bot les quitte.
  for (const guildId of await serveursBloques(base, [...client.guilds.cache.keys()])) {
    journal(`serveur bloqué ${guildId} : départ`);
    await client.guilds.cache.get(guildId)?.leave();
  }
  await writeFile(FICHIER_VIE, new Date().toISOString());
}

async function accueillir(guild: Guild) {
  const salon = guild.systemChannel;
  const moi = guild.members.me;
  if (!salon || !moi) return;
  const droits = salon.permissionsFor(moi);
  if (!droits.has([PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) return;
  await salon.send({
    embeds: [
      {
        title: "Merci d’avoir ajouté Black Pégasus",
        description:
          "Nouvelles cartes, boosters, enchères et promotions : tapez **/configurer** pour choisir les annonces à recevoir et leurs salons.",
        color: couleurDiscord("or"),
      },
    ],
    allowedMentions: { parse: [] },
  });
}

client.once(Events.ClientReady, async (c) => {
  journal(`connecté en tant que ${c.user.tag} sur ${c.guilds.cache.size} serveur(s)`);
  await c.application.commands.set(COMMANDES);
  const aQuitter = await synchroniserServeurs(base, c.guilds.cache.map(infos));
  for (const id of aQuitter) await c.guilds.cache.get(id)?.leave();
  boucle("battement", 30_000, battement);
  boucle("distribution", 2_000, async () => {
    while ((await distribuer(base)) > 0);
  });
  boucle("envoi", 2_000, async () => {
    while ((await envoyer(base, porte, baseUrl)) > 0);
  });
  boucle("fins d'enchères", 60_000, () => annoncerFinsEncheres(base));
  boucle("purge", 24 * 3600_000, () => purger(base, CONSERVATION_JOURS));
});

client.on(Events.GuildCreate, async (guild) => {
  try {
    const etat = await enregistrerServeur(base, infos(guild));
    if (etat === "bloque") {
      journal(`serveur bloqué ${guild.id} : départ`);
      await guild.leave();
    } else if (etat === "nouveau") await accueillir(guild);
  } catch (e) {
    journal(`arrivée sur ${guild.id}`, e);
  }
});

client.on(Events.GuildUpdate, async (_, guild) => {
  await enregistrerServeur(base, infos(guild)).catch((e) => journal(`mise à jour ${guild.id}`, e));
});

client.on(Events.GuildDelete, async (guild) => {
  // Un serveur momentanément indisponible (panne Discord) n'est pas un départ.
  if (!guild.available) return;
  await retirerServeur(base, guild.id).catch((e) => journal(`départ de ${guild.id}`, e));
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    await traiterInteraction(base, interaction, async () => {
      const p = await base.parametresDiscord.findUnique({ where: { id: 1 } });
      return p?.serveurStaffId ?? null;
    });
  } catch (e) {
    journal("interaction", e);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred)
      await interaction
        .reply({ content: "Une erreur est survenue. Réessayez.", flags: 64 })
        .catch(() => undefined);
  }
});

const arreter = async () => {
  journal("arrêt");
  await client.destroy();
  await base.$disconnect();
  process.exit(0);
};
process.on("SIGTERM", arreter);
process.on("SIGINT", arreter);

void client.login(jeton);
