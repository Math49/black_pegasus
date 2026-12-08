"use server";

import { z } from "zod";
import {
  TYPES,
  TYPES_STAFF,
  schemaModele,
  schemaParametresDiscord,
  type ReglagesStaff,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import { exigerRole } from "@/lib/garde";
import { executer } from "@/lib/resultat";
import {
  enregistrerModele,
  enregistrerParametresDiscord,
  envoyerTest,
} from "@/services/discordReglages";

// Discord › Réglages (CONCEPTION-DISCORD § 7) : administrateurs seulement (D17).

const type = z.enum(TYPES as [TypeMessageDiscord, ...TypeMessageDiscord[]], {
  message: "Type de message inconnu.",
});

export async function actionEnregistrerParametresDiscord(donnees: unknown) {
  return executer(async () => {
    const acteur = await exigerRole("discord.regler");
    const d = schemaParametresDiscord.parse(donnees);
    // Seuls les types staff sont conservés.
    const staff = Object.fromEntries(
      TYPES_STAFF.map((t) => [t, d.staff[t] ?? { actif: false, salonId: "", roleId: "" }]),
    ) as ReglagesStaff;
    return enregistrerParametresDiscord(acteur, { ...d, staff });
  });
}

export async function actionEnregistrerModele(cible: unknown, donnees: unknown) {
  return executer(async () =>
    enregistrerModele(
      await exigerRole("discord.regler"),
      type.parse(cible),
      schemaModele.parse(donnees),
    ),
  );
}

export async function actionEnvoyerTest(cible: unknown) {
  return executer(async () => envoyerTest(await exigerRole("discord.regler"), type.parse(cible)));
}
