"use client";

import { actionRemettreCarteBooster } from "@/app/admin/(panel)/cards/boosters/actions";
import { formaterCode, jetonCouleur } from "@/domaine/boosters";
import { Button } from "@/composants/ui/Button";
import { DataGrid } from "@/composants/ui/DataGrid";
import { Statut } from "@/composants/ui/Statut";
import { MessageEtat, useEnregistrement } from "@/composants/admin/parametres/Section";

export type OuvertureAffichee = {
  id: string;
  code: string;
  ouvertLe: string;
  numero: string | null;
  client: string;
  telephone: string;
  typeNom: string;
  carteNom: string;
  rareteNom: string;
  rareteCouleur: string | null;
  remise: string | null;
};

function Remise({ ouverture }: { ouverture: OuvertureAffichee }) {
  const remise = useEnregistrement(actionRemettreCarteBooster);
  if (ouverture.remise) return <span className="text-xs text-texte-doux">{ouverture.remise}</span>;
  return (
    <span className="flex flex-col items-start gap-1">
      <Button
        taille="panel-petit"
        icone="valider"
        disabled={remise.enCours}
        onClick={() => remise.enregistrer(ouverture.id, "Carte remise.")}
        aria-label={`Carte remise pour le code ${formaterCode(ouverture.code)}`}
      >
        Carte remise
      </Button>
      <MessageEtat etat={remise.etat?.ok ? null : remise.etat} />
    </span>
  );
}

/** Boosters ouverts : carte gagnée et rareté (interne) pour la remise en jeu. */
export function OuverturesBoosters({ ouvertures }: { ouvertures: OuvertureAffichee[] }) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Boosters ouverts">
      <DataGrid
        libelle="Boosters ouverts"
        className="min-w-[980px]"
        vide="Aucun booster dans cette liste."
        colonnes={[
          { cle: "date", titre: "Ouvert le", largeur: "minmax(150px,1fr)" },
          { cle: "code", titre: "Code", largeur: "150px" },
          { cle: "client", titre: "Client", largeur: "minmax(150px,1fr)" },
          { cle: "booster", titre: "Booster", largeur: "minmax(130px,1fr)" },
          { cle: "carte", titre: "Carte gagnée", largeur: "minmax(170px,1.3fr)" },
          { cle: "remise", titre: "Remise", largeur: "170px" },
        ]}
        lignes={ouvertures.map((o) => ({
          cle: o.id,
          cellules: {
            date: o.ouvertLe,
            code: <span className="font-bold chiffres">{formaterCode(o.code)}</span>,
            client: (
              <span className="flex flex-col gap-0.5">
                <span>{o.client}</span>
                <span className="text-xs chiffres text-texte-doux">{o.telephone}</span>
              </span>
            ),
            booster: (
              <span className="flex flex-col gap-0.5">
                <span>{o.typeNom}</span>
                {o.numero && <span className="text-xs text-texte-doux">{o.numero}</span>}
              </span>
            ),
            carte: (
              <span className="flex flex-col items-start gap-1">
                <span className="font-bold">{o.carteNom}</span>
                <span
                  className="bp-tag text-[11px]"
                  style={
                    o.rareteCouleur
                      ? {
                          borderColor: jetonCouleur(o.rareteCouleur),
                          color: jetonCouleur(o.rareteCouleur),
                        }
                      : undefined
                  }
                >
                  {o.rareteNom}
                </span>
              </span>
            ),
            remise: o.remise ? (
              <Statut ton="ok" point>
                Remise
              </Statut>
            ) : (
              <Remise ouverture={o} />
            ),
          },
        }))}
      />
    </div>
  );
}
