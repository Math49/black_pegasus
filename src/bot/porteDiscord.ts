import type { Client, MessageCreateOptions, MessageEditOptions } from "discord.js";
import type { MessageDiscord } from "@/domaine/discord";
import type { PorteDiscord } from "./file";

// Accès à Discord par discord.js. Les limites de débit sont gérées par sa file REST.

const options = (m: MessageDiscord) => ({
  content: m.content ?? "",
  embeds: m.embeds,
  components: m.components,
  allowedMentions: { parse: [], roles: m.allowed_mentions.roles },
});

async function salonDe(client: Client, guildId: string, salonId: string) {
  const salon = await client.channels.fetch(salonId);
  if (!salon || !salon.isSendable() || !("guildId" in salon))
    throw { code: 10003, status: 404, message: "Salon introuvable ou non textuel" };
  if (salon.guildId !== guildId)
    throw { code: 50001, status: 403, message: "Salon hors du serveur attendu" };
  return salon;
}

export const porteDiscordJs = (client: Client): PorteDiscord => ({
  async envoyer(guildId, salonId, message) {
    const salon = await salonDe(client, guildId, salonId);
    const envoye = await salon.send(options(message) as MessageCreateOptions);
    return envoye.id;
  },
  async modifier(guildId, salonId, messageId, message) {
    const salon = await salonDe(client, guildId, salonId);
    if (!("messages" in salon)) throw { code: 10003, status: 404, message: "Salon sans messages" };
    await salon.messages.edit(messageId, options(message) as MessageEditOptions);
  },
});
