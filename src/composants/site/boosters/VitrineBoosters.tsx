"use client";

import { useState, useTransition } from "react";
import { actionDemanderBooster } from "@/app/(public)/cards/boosters/actions";
import { formaterDollars } from "@/domaine/argent";
import type { ModeBooster } from "@/domaine/boosters";
import { formaterTelephoneEnJeu } from "@/domaine/telephone";
import { SachetBooster } from "@/composants/boosters/SachetBooster";
import { Button } from "@/composants/ui/Button";
import { Field, Select } from "@/composants/ui/Field";
import { Icon } from "@/composants/ui/Icon";
import { Modal } from "@/composants/ui/Modal";

export type BoosterPublic = {
  id: string;
  nom: string;
  description: string;
  prix: number;
  mode: ModeBooster;
  couleur: string;
  illustrationUrl: string | null;
  /** 0 : épuisé. */
  quantiteMax: number;
};

function FormulaireDemande({ booster, fermer }: { booster: BoosterPublic; fermer: () => void }) {
  const [enCours, demarrer] = useTransition();
  const [etat, setEtat] = useState<{ ok: boolean; message: string } | null>(null);
  const [telephone, setTelephone] = useState("");
  const [quantite, setQuantite] = useState(1);
  if (etat?.ok)
    return (
      <div className="flex flex-col gap-5">
        <p role="status" className="m-0 flex items-start gap-3 leading-relaxed">
          <Icon nom="valider" className="mt-0.5 flex-none text-or-icone" />
          {etat.message}
        </p>
        <Button taille="site-petit" variante="verre" className="self-end" onClick={fermer}>
          Fermer
        </Button>
      </div>
    );
  return (
    <form
      aria-label={`Demande de booster ${booster.nom}`}
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const donnees = new FormData(e.currentTarget);
        donnees.set("typeBoosterId", booster.id);
        setEtat(null);
        demarrer(async () => {
          const r = await actionDemanderBooster(donnees);
          setEtat(
            r.ok
              ? {
                  ok: true,
                  message:
                    "Demande transmise. L’équipe Black Pégasus Cards vous contacte en jeu pour le paiement, puis vous remet vos codes d’ouverture.",
                }
              : { ok: false, message: r.erreur },
          );
        });
      }}
    >
      <p className="m-0 text-texte-doux">{booster.description || "Une carte à collectionner."}</p>
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <Field label="Prénom" name="prenom" variante="site" required minLength={2} maxLength={40} />
        <Field label="Nom" name="nom" variante="site" required minLength={2} maxLength={40} />
        <Field
          label="Téléphone en jeu"
          name="telephone"
          variante="site"
          required
          inputMode="numeric"
          placeholder="555-0123"
          pattern="\d{3}-\d{4}"
          maxLength={8}
          value={telephone}
          onChange={(e) => setTelephone(formaterTelephoneEnJeu(e.target.value))}
        />
        <Select
          label="Nombre de boosters"
          name="quantite"
          variante="site"
          value={String(quantite)}
          onChange={(e) => setQuantite(Number(e.target.value))}
          options={Array.from({ length: booster.quantiteMax }, (_, i) => ({
            valeur: String(i + 1),
            libelle: String(i + 1),
          }))}
        />
      </div>
      <div hidden aria-hidden="true">
        <label>
          Site web
          <input name="siteWeb" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      <p className="m-0 flex items-baseline justify-between gap-4 rounded-controle border border-[var(--bp-trait-10)] px-4 py-3">
        <span className="text-sm text-texte-doux">Total à régler en jeu</span>
        <span className="texte-or titre text-2xl font-bold chiffres">
          {formaterDollars(booster.prix * quantite)}
        </span>
      </p>
      {etat && !etat.ok && (
        <p role="alert" className="bp-erreur m-0">
          <Icon nom="alerte" taille={18} />
          {etat.message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button taille="site-petit" variante="verre" onClick={fermer} disabled={enCours}>
          Annuler
        </Button>
        <Button type="submit" taille="site-petit" icone="envoyer" disabled={enCours}>
          Envoyer ma demande
        </Button>
      </div>
    </form>
  );
}

/** Boosters proposés : sachet, prix, état ; « Acheter » ouvre la demande. */
export function VitrineBoosters({ boosters }: { boosters: BoosterPublic[] }) {
  const [choisi, setChoisi] = useState<BoosterPublic | null>(null);
  if (boosters.length === 0)
    return <p className="m-0 text-texte-doux">Aucun booster n’est proposé pour le moment.</p>;
  return (
    <>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(230px,100%),1fr))] gap-8 p-0">
        {boosters.map((b) => {
          const epuise = b.quantiteMax === 0;
          return (
            <li key={b.id} aria-label={b.nom} className="flex flex-col gap-4">
              <SachetBooster
                nom={b.nom}
                couleur={b.couleur}
                mode={b.mode}
                illustrationUrl={b.illustrationUrl}
                className={epuise ? "grayscale" : undefined}
              />
              <div className="flex flex-col gap-1">
                <h3 className="m-0 titre text-xl font-semibold">{b.nom}</h3>
                <span className="texte-or titre text-2xl font-bold chiffres">
                  {formaterDollars(b.prix)}
                </span>
              </div>
              <Button
                taille="site-petit"
                icone={epuise ? undefined : "cadeau"}
                variante={epuise ? "verre" : "or"}
                disabled={epuise}
                onClick={() => setChoisi(b)}
                aria-label={epuise ? `${b.nom} : épuisé` : `Acheter ${b.nom}`}
              >
                {epuise ? "Épuisé" : "Acheter"}
              </Button>
            </li>
          );
        })}
      </ul>
      <Modal
        ouvert={choisi !== null}
        onFermer={() => setChoisi(null)}
        titre={choisi ? `Acheter « ${choisi.nom} »` : ""}
        largeur={620}
      >
        {choisi && (
          <FormulaireDemande key={choisi.id} booster={choisi} fermer={() => setChoisi(null)} />
        )}
      </Modal>
    </>
  );
}
