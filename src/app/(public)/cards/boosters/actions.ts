"use server";

import { z } from "zod";
import { schemaDemandeBooster } from "@/domaine/boosters";
import { exigerQuotaDemandeBooster } from "@/lib/limites";
import { executer } from "@/lib/resultat";
import { recevoirDemandeBooster } from "@/services/boosters";

/** Demande d'achat publique (sans session) : quota par adresse et piège anti-robot. */
export async function actionDemanderBooster(formulaire: FormData) {
  return executer(async () => {
    await exigerQuotaDemandeBooster();
    const piege = z
      .string()
      .max(200)
      .parse(formulaire.get("siteWeb") ?? "");
    if (piege.trim()) return;
    await recevoirDemandeBooster(
      schemaDemandeBooster.parse({
        typeBoosterId: formulaire.get("typeBoosterId"),
        prenom: formulaire.get("prenom"),
        nom: formulaire.get("nom"),
        telephone: formulaire.get("telephone"),
        quantite: formulaire.get("quantite"),
      }),
    );
  });
}
