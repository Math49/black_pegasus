"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { actionVerifierCode } from "@/app/(public)/cards/boosters/actions";
import { Button } from "@/composants/ui/Button";
import { Icon } from "@/composants/ui/Icon";

/** « J'ai un code » : vérifie le code puis mène à la page d'ouverture (sans l'ouvrir). */
export function SaisieCode() {
  const router = useRouter();
  const [saisie, setSaisie] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, demarrer] = useTransition();
  return (
    <form
      role="search"
      aria-label="J’ai un code"
      className="glass-site flex flex-col gap-3 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        setErreur(null);
        demarrer(async () => {
          const r = await actionVerifierCode(saisie);
          if (r.ok) router.push(`/cards/boosters/ouvrir/${r.donnees}`);
          else setErreur(r.erreur);
        });
      }}
    >
      <label htmlFor="code-booster" className="titre text-lg font-semibold">
        J’ai un code
      </label>
      <div className="flex flex-wrap gap-3">
        <span className="bp-champ-cadre min-w-[220px] flex-1">
          <Icon nom="cadeau" taille={15} />
          <input
            id="code-booster"
            name="code"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABCD-EFGH-JKMN"
            maxLength={20}
            value={saisie}
            onChange={(e) => setSaisie(e.target.value.toUpperCase())}
            aria-describedby={erreur ? "code-booster-erreur" : undefined}
            className="bp-fld bp-fld--site bp-fld--avec-icone min-h-11 tracking-[0.08em]"
          />
        </span>
        <Button type="submit" taille="site-petit" disabled={enCours || saisie.trim() === ""}>
          Ouvrir mon booster
        </Button>
      </div>
      {erreur && (
        <p id="code-booster-erreur" role="alert" className="bp-erreur m-0">
          <Icon nom="alerte" taille={18} />
          {erreur}
        </p>
      )}
    </form>
  );
}
