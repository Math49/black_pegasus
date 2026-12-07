"use server";

import { z } from "zod";
import { COULEURS, POIDS_TOTAL, QUANTITE_MAX_BORNE, type CouleurBooster } from "@/domaine/boosters";
import { ErreurMetier } from "@/domaine/types";
import { lireImageEnvoyee } from "@/lib/fichiers";
import { exigerRole } from "@/lib/garde";
import { exigerQuotaEnvoi } from "@/lib/limites";
import { executer } from "@/lib/resultat";
import {
  annulerCodeBooster,
  attribuerRarete,
  enregistrerRarete,
  enregistrerTypeBooster,
  ordonnerRaretes,
  ordonnerTypesBooster,
  supprimerRarete,
  supprimerTypeBooster,
  refuserDemandeBooster,
  remettreCarteBooster,
  validerDemandeBooster,
} from "@/services/boosters";

// Réglages des boosters (CONCEPTION-BOOSTERS § 5) : administrateurs seulement (D12).

const id = z.string().trim().min(1, "Identifiant manquant.").max(100);
const listeIds = z.array(id).max(5000);
const couleur = z.enum(Object.keys(COULEURS) as [CouleurBooster, ...CouleurBooster[]], {
  message: "Couleur inconnue.",
});
const nom = (libelle: string, max: number) =>
  z
    .string()
    .trim()
    .min(2, `${libelle} : 2 caractères minimum.`)
    .max(max, `${libelle} : ${max} caractères maximum.`);

const schemaRarete = z.object({
  nom: nom("Nom", 40),
  couleur,
  intensite: z.enum(["SOBRE", "BRILLANT", "SPECTACULAIRE"], {
    message: "Intensité inconnue.",
  }),
});

const schemaType = z.object({
  nom: nom("Nom", 60),
  description: z.string().trim().max(400, "Description : 400 caractères maximum."),
  prix: z.coerce
    .number({ error: "Prix : nombre attendu." })
    .int("Prix : nombre entier de dollars.")
    .min(1, "Prix : au moins $1.")
    .max(10_000_000, "Prix : maximum $10 000 000."),
  mode: z.enum(["NORMAL", "LEGENDAIRE"], { message: "Mode inconnu." }),
  couleur,
  quantiteMaxParDemande: z.coerce
    .number({ error: "Quantité maximale : nombre attendu." })
    .int("Quantité maximale : nombre entier.")
    .min(1, "Quantité maximale : au moins 1.")
    .max(QUANTITE_MAX_BORNE, `Quantité maximale : ${QUANTITE_MAX_BORNE} au plus.`),
  visible: z.enum(["0", "1"]).transform((v) => v === "1"),
  // Chances en points de base, envoyées en JSON par le formulaire.
  chances: z
    .string()
    .transform((t, ctx) => {
      try {
        return JSON.parse(t) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Chances illisibles." });
        return z.NEVER;
      }
    })
    .pipe(
      z
        .array(
          z.object({
            rareteId: id,
            poids: z.number().int("Chance : deux décimales au plus.").min(0).max(POIDS_TOTAL),
          }),
        )
        .max(50),
    ),
});

export async function actionEnregistrerRarete(cible: unknown, donnees: unknown) {
  return executer(async () =>
    enregistrerRarete(
      await exigerRole("booster.regler"),
      id.nullable().parse(cible),
      schemaRarete.parse(donnees),
    ),
  );
}

export async function actionSupprimerRarete(cible: unknown) {
  return executer(async () => supprimerRarete(await exigerRole("booster.regler"), id.parse(cible)));
}

export async function actionOrdonnerRaretes(ids: unknown) {
  return executer(async () =>
    ordonnerRaretes(await exigerRole("booster.regler"), listeIds.parse(ids)),
  );
}

export async function actionAttribuerRarete(carteIds: unknown, rareteId: unknown) {
  return executer(async () =>
    attribuerRarete(
      await exigerRole("booster.regler"),
      listeIds.parse(carteIds),
      id.nullable().parse(rareteId),
    ),
  );
}

/** Type de booster : champs du formulaire, `illustration` facultative, `retirerIllustration=1`. */
export async function actionEnregistrerTypeBooster(formulaire: FormData) {
  return executer(async () => {
    const acteur = await exigerRole("booster.regler");
    const cible = id.nullable().parse(formulaire.get("id") || null);
    const donnees = schemaType.parse(Object.fromEntries(formulaire));
    let illustration = undefined;
    if (formulaire.get("retirerIllustration") === "1") illustration = null;
    else {
      const fichier = formulaire.get("illustration");
      if (fichier instanceof File && fichier.size > 0) {
        exigerQuotaEnvoi(acteur.id);
        illustration = await lireImageEnvoyee(fichier);
        if (!illustration) throw new ErreurMetier("Illustration illisible.");
      }
    }
    return enregistrerTypeBooster(acteur, cible, donnees, illustration);
  });
}

export async function actionSupprimerTypeBooster(cible: unknown) {
  return executer(async () =>
    supprimerTypeBooster(await exigerRole("booster.regler"), id.parse(cible)),
  );
}

export async function actionOrdonnerTypesBooster(ids: unknown) {
  return executer(async () =>
    ordonnerTypesBooster(await exigerRole("booster.regler"), listeIds.parse(ids)),
  );
}

// ── Demandes (administrateurs et gestionnaires) ─────────────────────────────

export async function actionValiderDemandeBooster(cible: unknown) {
  return executer(async () =>
    validerDemandeBooster(await exigerRole("booster.traiter"), id.parse(cible)),
  );
}

export async function actionRefuserDemandeBooster(cible: unknown, motif: unknown) {
  return executer(async () =>
    refuserDemandeBooster(
      await exigerRole("booster.traiter"),
      id.parse(cible),
      z
        .string()
        .trim()
        .max(200, "Motif : 200 caractères maximum.")
        .transform((m) => m || null)
        .parse(motif ?? ""),
    ),
  );
}

export async function actionAnnulerCodeBooster(cible: unknown) {
  return executer(async () =>
    annulerCodeBooster(await exigerRole("booster.annulerCode"), id.parse(cible)),
  );
}

export async function actionRemettreCarteBooster(cible: unknown) {
  return executer(async () =>
    remettreCarteBooster(await exigerRole("booster.traiter"), id.parse(cible)),
  );
}
