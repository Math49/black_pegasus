"use server";

import { z } from "zod";
import { normaliserCode, schemaDemandeBooster } from "@/domaine/boosters";
import { ErreurMetier } from "@/domaine/types";
import { exigerQuotaCodeBooster, exigerQuotaDemandeBooster } from "@/lib/limites";
import { executer } from "@/lib/resultat";
import { codeUtilisable, ouvrirBooster, recevoirDemandeBooster } from "@/services/boosters";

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

const codeSaisi = z.string().max(40);

/** Champ « J'ai un code » : renvoie le code brut s'il est utilisable (quota anti-devinette). */
export async function actionVerifierCode(saisie: unknown) {
  return executer(async () => {
    await exigerQuotaCodeBooster();
    const code = normaliserCode(codeSaisi.parse(saisie));
    if (!code || !(await codeUtilisable(code)))
      throw new ErreurMetier("Code inconnu : vérifiez la saisie (12 caractères).");
    return code;
  });
}

/** Ouverture : action explicite du client, jamais au simple affichage de la page. */
export async function actionOuvrirBooster(saisie: unknown) {
  return executer(async () => {
    await exigerQuotaCodeBooster();
    const code = normaliserCode(codeSaisi.parse(saisie));
    if (!code) throw new ErreurMetier("Ce code n’est pas valide.");
    const r = await ouvrirBooster(code);
    return { ...r, ouvertLe: r.ouvertLe.toISOString() };
  });
}
