"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState, useTransition } from "react";
import { actionDemanderBooster } from "@/app/(public)/cards/boosters/actions";
import { formaterDollars } from "@/domaine/argent";
import type { ModeBooster } from "@/domaine/boosters";
import { formaterTelephoneEnJeu } from "@/domaine/telephone";
import { Button } from "@/composants/ui/Button";
import { Field, Select } from "@/composants/ui/Field";
import { Icon } from "@/composants/ui/Icon";
import { Modal } from "@/composants/ui/Modal";
import { cx } from "@/lib/classes";
import { COURBE } from "../anime/Anime";
import { SachetInteractif } from "./SachetInteractif";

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

/** Panneau de présentation du booster choisi : grand sachet en 3D, prix, achat. */
function Presentation({ booster, acheter }: { booster: BoosterPublic; acheter: () => void }) {
  const epuise = booster.quantiteMax === 0;
  return (
    <section
      aria-label={`Présentation de ${booster.nom}`}
      className="glass-site relative isolate flex flex-col items-center gap-6 overflow-hidden p-7 lg:sticky lg:top-28"
    >
      <div
        aria-hidden="true"
        className="bp-aurore -top-20 left-1/2 -z-10 size-80 -translate-x-1/2 bg-[var(--bp-or-22)]"
      />
      <AnimatePresence mode="wait">
        <motion.div
          key={booster.id}
          data-anime=""
          className="w-[min(240px,62vw)]"
          initial={{ opacity: 0, rotateY: -90, scale: 0.9 }}
          animate={{ opacity: 1, rotateY: 0, scale: 1 }}
          exit={{ opacity: 0, rotateY: 90, scale: 0.9 }}
          transition={{ duration: 0.55, ease: COURBE }}
          style={{ transformPerspective: 1000 }}
        >
          <SachetInteractif
            nom={booster.nom}
            couleur={booster.couleur}
            mode={booster.mode}
            illustrationUrl={booster.illustrationUrl}
            className={cx("bp-flotte-lente", epuise && "grayscale")}
          />
        </motion.div>
      </AnimatePresence>
      <div className="flex w-full flex-col gap-3 text-center">
        <span className="libelle text-or-texte">
          {booster.mode === "LEGENDAIRE" ? "Édition légendaire" : "Booster"}
        </span>
        <h2 className="m-0 titre text-[clamp(26px,2.6vw,34px)] leading-tight font-semibold">
          {booster.nom}
        </h2>
        <p className="m-0 text-texte-doux">
          {booster.description || "Une carte à collectionner, tirée au hasard."}
        </p>
        <span className="texte-or titre text-[34px] leading-none font-bold chiffres">
          {formaterDollars(booster.prix)}
        </span>
      </div>
      <Button
        taille="site"
        icone={epuise ? undefined : "cadeau"}
        variante={epuise ? "verre" : "or"}
        disabled={epuise}
        className="w-full justify-center"
        onClick={acheter}
        aria-label={epuise ? `${booster.nom} : épuisé` : `Acheter ${booster.nom}`}
      >
        {epuise ? "Épuisé pour le moment" : "Acheter"}
      </Button>
    </section>
  );
}

/**
 * Boosters proposés (inspiration : sachets métallisés inclinables, panneau de présentation).
 * Choisir un sachet le présente à droite ; « Acheter » ouvre la demande.
 */
export function VitrineBoosters({ boosters }: { boosters: BoosterPublic[] }) {
  const [choisiId, setChoisiId] = useState(boosters.find((b) => b.quantiteMax > 0)?.id);
  const [achat, setAchat] = useState<BoosterPublic | null>(null);
  if (boosters.length === 0)
    return <p className="m-0 text-texte-doux">Aucun booster n’est proposé pour le moment.</p>;
  const choisi = boosters.find((b) => b.id === choisiId) ?? boosters[0];
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,380px)] items-start gap-10 max-lg:grid-cols-1">
      <ul
        aria-label="Boosters disponibles"
        className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(170px,100%),1fr))] gap-x-6 gap-y-10 p-0 max-lg:order-2"
      >
        {boosters.map((b, i) => {
          const epuise = b.quantiteMax === 0;
          const actif = b.id === choisi.id;
          return (
            <motion.li
              key={b.id}
              data-anime=""
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: i * 0.07, ease: COURBE }}
              className="flex flex-col"
            >
              <button
                type="button"
                aria-pressed={actif}
                aria-label={`${b.nom}, ${formaterDollars(b.prix)}${epuise ? ", épuisé" : ""}`}
                onClick={() => setChoisiId(b.id)}
                className={cx(
                  "group flex cursor-pointer flex-col gap-4 rounded-[18px] border-0 bg-transparent p-2 text-left font-[inherit] text-texte transition-transform duration-300",
                  actif ? "bp-sachet-choisi" : "hover:-translate-y-1",
                )}
              >
                <SachetInteractif
                  nom={b.nom}
                  couleur={b.couleur}
                  mode={b.mode}
                  illustrationUrl={b.illustrationUrl}
                  compact
                  className={epuise ? "grayscale" : undefined}
                />
                <span className="flex flex-col gap-1 px-1">
                  <span className="titre text-lg leading-tight font-semibold">{b.nom}</span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="texte-or titre text-xl font-bold chiffres">
                      {formaterDollars(b.prix)}
                    </span>
                    {epuise && <span className="text-xs text-texte-doux">Épuisé</span>}
                  </span>
                </span>
              </button>
            </motion.li>
          );
        })}
      </ul>
      <div className="max-lg:order-1">
        <Presentation booster={choisi} acheter={() => setAchat(choisi)} />
      </div>
      <Modal
        ouvert={achat !== null}
        onFermer={() => setAchat(null)}
        titre={achat ? `Acheter « ${achat.nom} »` : ""}
        largeur={620}
      >
        {achat && (
          <FormulaireDemande key={achat.id} booster={achat} fermer={() => setAchat(null)} />
        )}
      </Modal>
    </div>
  );
}
