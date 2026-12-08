"use server";

import { z } from "zod";
import {
  TYPES,
  TYPES_STAFF,
  schemaAnnonce,
  schemaModele,
  schemaParametresDiscord,
  type ReglagesStaff,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import { lireImageEnvoyee } from "@/lib/fichiers";
import { exigerRole } from "@/lib/garde";
import { exigerQuotaEnvoi } from "@/lib/limites";
import { executer } from "@/lib/resultat";
import {
  enregistrerAnnonce,
  envoyerAnnonce,
  supprimerAnnonce,
  testerAnnonce,
} from "@/services/discordAnnonces";
import { bloquerServeur } from "@/services/discordServeurs";
import {
  enregistrerModele,
  enregistrerParametresDiscord,
  envoyerTest,
} from "@/services/discordReglages";

// Section Discord du panel (CONCEPTION-DISCORD § 7, D17).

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

// ── Annonces (brouillon : équipe ; envoi : administrateur) ─────────────────

const id = z.string().trim().min(1, "Identifiant manquant.").max(100);

/** Brouillon : champs du formulaire, listes en JSON, `image` facultative (promotion). */
export async function actionEnregistrerAnnonce(formulaire: FormData) {
  return executer(async () => {
    const acteur = await exigerRole("discord.rediger");
    const cible = id.nullable().parse(formulaire.get("id") || null);
    const liste = (cle: string) => {
      try {
        return JSON.parse(String(formulaire.get(cle) ?? "[]")) as unknown;
      } catch {
        return [];
      }
    };
    const saisie = schemaAnnonce.parse({
      genre: formulaire.get("genre"),
      titre: formulaire.get("titre") ?? "",
      texte: formulaire.get("texte") ?? "",
      lien: formulaire.get("lien") ?? "",
      libelleBouton: formulaire.get("libelleBouton") ?? "",
      carteIds: liste("carteIds"),
      typeBoosterIds: liste("typeBoosterIds"),
    });
    const fichier = formulaire.get("image");
    let image = null;
    if (fichier instanceof File && fichier.size > 0) {
      exigerQuotaEnvoi(acteur.id);
      image = await lireImageEnvoyee(fichier);
    }
    return enregistrerAnnonce(acteur, cible, saisie, image, formulaire.get("retirerImage") === "1");
  });
}

export async function actionSupprimerAnnonce(cible: unknown) {
  return executer(async () =>
    supprimerAnnonce(await exigerRole("discord.rediger"), id.parse(cible)),
  );
}

export async function actionTesterAnnonce(cible: unknown) {
  return executer(async () => testerAnnonce(await exigerRole("discord.rediger"), id.parse(cible)));
}

export async function actionEnvoyerAnnonce(cible: unknown) {
  return executer(async () =>
    envoyerAnnonce(await exigerRole("discord.annoncer"), id.parse(cible)),
  );
}

// ── Serveurs ────────────────────────────────────────────────────────────────

export async function actionBloquerServeur(cible: unknown, bloque: unknown) {
  return executer(async () =>
    bloquerServeur(
      await exigerRole("discord.bloquer"),
      z
        .string()
        .regex(/^\d{17,20}$/, "Serveur inconnu.")
        .parse(cible),
      z.boolean().parse(bloque),
    ),
  );
}
