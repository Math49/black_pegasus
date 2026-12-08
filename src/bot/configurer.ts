import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
  RoleSelectMenuBuilder,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  type Interaction,
  type InteractionReplyOptions,
  type InteractionUpdateOptions,
  type MessageActionRowComponentBuilder,
} from "discord.js";
import {
  TYPES_ABONNES,
  TYPES_MESSAGE,
  couleurDiscord,
  estTypeMessage,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import type { Base } from "./base";

// Commandes /configurer et /statut (CONCEPTION-DISCORD § 6) : chaque serveur choisit, pour
// chaque type de message abonné, un salon, un rôle à mentionner et l'activation.

export const COMMANDES = [
  new SlashCommandBuilder()
    .setName("configurer")
    .setDescription("Choisir les annonces Black Pégasus reçues sur ce serveur et leurs salons")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild),
  new SlashCommandBuilder()
    .setName("statut")
    .setDescription("Voir les annonces Black Pégasus reçues sur ce serveur")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild),
].map((c) => c.toJSON());

/** Droits du bot exigés dans un salon d'annonces. */
const DROITS_SALON = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
];

type Abonnement = {
  type: string;
  salonId: string;
  roleId: string | null;
  actif: boolean;
  pause: string | null;
};

const ligne = (t: TypeMessageDiscord, a: Abonnement | undefined) => {
  const libelle = `**${TYPES_MESSAGE[t].libelle}**`;
  if (!a) return `${libelle} · non configuré`;
  const etat = a.pause ? `⚠️ en pause : ${a.pause}` : a.actif ? "✅ activé" : "désactivé";
  return `${libelle} · <#${a.salonId}>${a.roleId ? ` · <@&${a.roleId}>` : ""} · ${etat}`;
};

async function lireAbonnements(base: Base, guildId: string) {
  const liste = await base.abonnementServeur.findMany({ where: { guildId } });
  return new Map(liste.map((a) => [a.type as TypeMessageDiscord, a]));
}

function vueListe(abonnements: Map<TypeMessageDiscord, Abonnement>) {
  const fiche = new EmbedBuilder()
    .setTitle("Annonces Black Pégasus")
    .setColor(couleurDiscord("or"))
    .setDescription(
      [
        "Choisissez un type d’annonce pour régler son salon, le rôle à mentionner et son activation.",
        "",
        ...TYPES_ABONNES.map((t) => ligne(t, abonnements.get(t))),
        "",
        "Pour ne plus rien recevoir : désactivez les annonces, ou retirez le bot du serveur.",
      ].join("\n"),
    );
  const menu = new StringSelectMenuBuilder()
    .setCustomId("cfg:type")
    .setPlaceholder("Choisir une annonce à régler")
    .addOptions(
      TYPES_ABONNES.map((t) => ({
        label: TYPES_MESSAGE[t].libelle,
        value: t,
        description: TYPES_MESSAGE[t].declenchement,
      })),
    );
  return {
    embeds: [fiche],
    components: [new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(menu)],
    allowedMentions: { parse: [] },
  };
}

function vueType(t: TypeMessageDiscord, a: Abonnement | undefined, note?: string) {
  const fiche = new EmbedBuilder()
    .setTitle(TYPES_MESSAGE[t].libelle)
    .setColor(couleurDiscord("or"))
    .setDescription(
      [
        ligne(t, a),
        "",
        "1. Choisissez le salon où publier.",
        "2. Facultatif : un rôle à mentionner.",
        "3. Activez ou désactivez.",
        ...(note ? ["", note] : []),
      ].join("\n"),
    );
  const salon = new ChannelSelectMenuBuilder()
    .setCustomId(`cfg:salon:${t}`)
    .setPlaceholder("Salon où publier")
    .setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    .setMinValues(1)
    .setMaxValues(1);
  if (a) salon.setDefaultChannels(a.salonId);
  const role = new RoleSelectMenuBuilder()
    .setCustomId(`cfg:role:${t}`)
    .setPlaceholder("Rôle à mentionner (facultatif)")
    .setMinValues(0)
    .setMaxValues(1)
    .setDisabled(!a);
  if (a?.roleId) role.setDefaultRoles(a.roleId);
  const boutons = [
    new ButtonBuilder()
      .setCustomId(`cfg:basculer:${t}`)
      .setLabel(a?.actif ? "Désactiver" : "Activer")
      .setStyle(a?.actif ? ButtonStyle.Danger : ButtonStyle.Success)
      .setDisabled(!a),
    new ButtonBuilder()
      .setCustomId("cfg:retour")
      .setLabel("Retour")
      .setStyle(ButtonStyle.Secondary),
  ];
  const rangee = (...c: MessageActionRowComponentBuilder[]) =>
    new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(...c);
  return {
    embeds: [fiche],
    components: [rangee(salon), rangee(role), rangee(...boutons)],
    allowedMentions: { parse: [] },
  };
}

async function journaliser(base: Base, guildId: string, discordId: string, details: object) {
  await base.journalAudit.create({
    data: {
      compteId: null,
      action: "discord.serveur.configurer",
      cible: `ServeurDiscord:${guildId}`,
      details: { discordId, ...details },
    },
  });
}

/** Traite une interaction ; renvoie false si elle ne concerne pas ces commandes. */
export async function traiterInteraction(
  base: Base,
  interaction: Interaction,
  serveurStaffId: () => Promise<string | null>,
): Promise<boolean> {
  if (!interaction.inGuild() || !interaction.guild) return false;
  const guildId = interaction.guildId;
  const estCommande =
    interaction.isChatInputCommand() &&
    (interaction.commandName === "configurer" || interaction.commandName === "statut");
  const estComposant = interaction.isMessageComponent() && interaction.customId.startsWith("cfg:");
  if (!estCommande && !estComposant) return false;

  const repondre = (contenu: InteractionReplyOptions & InteractionUpdateOptions) =>
    interaction.isMessageComponent()
      ? interaction.update(contenu)
      : interaction.isRepliable()
        ? interaction.reply({ ...contenu, flags: MessageFlags.Ephemeral })
        : Promise.resolve();

  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    if (interaction.isRepliable())
      await interaction.reply({
        content: "Réservé aux membres qui peuvent gérer le serveur.",
        flags: MessageFlags.Ephemeral,
      });
    return true;
  }
  const serveur = await base.serveurDiscord.findUnique({ where: { guildId } });
  if (serveur?.bloque) {
    if (interaction.isRepliable())
      await interaction.reply({
        content: "Ce serveur n’a plus accès aux annonces.",
        flags: MessageFlags.Ephemeral,
      });
    return true;
  }

  let abonnements = await lireAbonnements(base, guildId);
  const staff = (await serveurStaffId()) === guildId;
  const noteStaff = staff
    ? "\n\nServeur staff : les messages à traiter (demandes, ouvertures, licences) se règlent dans le panel."
    : "";

  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === "statut") {
      await interaction.reply({
        content: TYPES_ABONNES.map((t) => ligne(t, abonnements.get(t))).join("\n") + noteStaff,
        flags: MessageFlags.Ephemeral,
        allowedMentions: { parse: [] },
      });
      return true;
    }
    await repondre(vueListe(abonnements));
    return true;
  }

  if (!interaction.isMessageComponent()) return true;
  const [, action, brut] = interaction.customId.split(":");
  if (action === "retour") {
    await repondre(vueListe(abonnements));
    return true;
  }
  const type = (
    action === "type" && interaction.isStringSelectMenu() ? interaction.values[0] : brut
  ) as string;
  if (!estTypeMessage(type) || !TYPES_ABONNES.includes(type)) return true;
  const actuel = abonnements.get(type);
  const auteur = interaction.user.id;

  if (action === "salon" && interaction.isChannelSelectMenu()) {
    const salonId = interaction.values[0]!;
    const salon = await interaction.guild.channels.fetch(salonId).catch(() => null);
    const moi = interaction.guild.members.me;
    if (!salon || !moi || !salon.permissionsFor(moi).has(DROITS_SALON)) {
      await repondre(
        vueType(
          type,
          actuel,
          "⚠️ Le bot doit pouvoir voir ce salon, y envoyer des messages et y intégrer des liens. Ajustez ses permissions puis choisissez de nouveau.",
        ),
      );
      return true;
    }
    await base.abonnementServeur.upsert({
      where: { guildId_type: { guildId, type } },
      create: { guildId, type, salonId, actif: true, modifieParDiscordId: auteur },
      update: { salonId, pause: null, modifieParDiscordId: auteur },
    });
    await journaliser(base, guildId, auteur, { type, salonId });
  } else if (action === "role" && interaction.isRoleSelectMenu() && actuel) {
    const roleId = interaction.values[0] ?? null;
    await base.abonnementServeur.update({
      where: { guildId_type: { guildId, type } },
      data: { roleId, modifieParDiscordId: auteur },
    });
    await journaliser(base, guildId, auteur, { type, roleId });
  } else if (action === "basculer" && actuel) {
    await base.abonnementServeur.update({
      where: { guildId_type: { guildId, type } },
      data: { actif: !actuel.actif, pause: null, modifieParDiscordId: auteur },
    });
    await journaliser(base, guildId, auteur, { type, actif: !actuel.actif });
  }
  abonnements = await lireAbonnements(base, guildId);
  await repondre(vueType(type, abonnements.get(type)));
  return true;
}
