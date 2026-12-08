"use client";

import { useState } from "react";
import { actionBloquerServeur } from "@/app/admin/(panel)/discord/actions";
import { TYPES_MESSAGE, type TypeMessageDiscord } from "@/domaine/discord";
import { Button } from "@/composants/ui/Button";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Icon } from "@/composants/ui/Icon";
import { Modal } from "@/composants/ui/Modal";
import { Statut } from "@/composants/ui/Statut";
import { MessageEtat, useEnregistrement } from "@/composants/admin/parametres/Section";

export type ServeurEcran = {
  guildId: string;
  nom: string;
  icone: string | null;
  membres: number;
  ajouteLe: string;
  retireLe: string | null;
  bloque: boolean;
  bloqueLe: string | null;
  bloquePar: string | null;
  staff: boolean;
  abonnements: { type: TypeMessageDiscord; actif: boolean; pause: string | null }[];
};

const date = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

function LigneServeur({ s, peutBloquer }: { s: ServeurEcran; peutBloquer: boolean }) {
  const [confirmer, setConfirmer] = useState(false);
  const blocage = useEnregistrement((bloque: boolean) => actionBloquerServeur(s.guildId, bloque));
  const actifs = s.abonnements.filter((a) => a.actif && !a.pause);
  const pauses = s.abonnements.filter((a) => a.pause);
  return (
    <li className="flex flex-wrap items-center gap-4 rounded-controle border border-[var(--bp-trait-8)] p-4">
      {s.icone ? (
        // Icône hébergée par Discord.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={s.icone} alt="" width={44} height={44} className="size-11 rounded-full" />
      ) : (
        <span
          aria-hidden="true"
          className="grid size-11 place-items-center rounded-full bg-[var(--bp-voile-8)] text-sm font-semibold text-texte"
        >
          {s.nom.slice(0, 2).toUpperCase()}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-texte">
          {s.nom}
          {s.staff && <Statut ton="or">Serveur staff</Statut>}
        </span>
        <span className="text-xs text-texte-attenue">
          {s.membres} membre{s.membres > 1 ? "s" : ""} · ajouté le {date(s.ajouteLe)}
          {s.retireLe && ` · parti le ${date(s.retireLe)}`}
          {s.bloque && s.bloqueLe && ` · bloqué le ${date(s.bloqueLe)} par ${s.bloquePar}`}
        </span>
        <span className="text-xs text-texte-doux">
          {actifs.length
            ? `Reçoit : ${actifs.map((a) => TYPES_MESSAGE[a.type].libelle).join(", ")}`
            : pauses.length
              ? "Aucune annonce active"
              : "Aucune annonce configurée"}
        </span>
        {pauses.map((a) => (
          <span key={a.type} className="flex items-center gap-1.5 text-xs text-alerte-texte">
            <Icon nom="alerte" taille={13} />
            {TYPES_MESSAGE[a.type].libelle} en pause : {a.pause}
          </span>
        ))}
        <MessageEtat etat={blocage.etat} />
      </div>
      {peutBloquer && !s.staff && (
        <Button
          taille="panel-petit"
          variante={s.bloque ? "verre" : "danger"}
          icone={s.bloque ? "cadenasOuvert" : "cadenas"}
          disabled={blocage.enCours}
          onClick={() =>
            s.bloque ? blocage.enregistrer(false, "Serveur débloqué.") : setConfirmer(true)
          }
        >
          {s.bloque ? "Débloquer" : "Bloquer"}
        </Button>
      )}
      <Modal
        ouvert={confirmer}
        onFermer={() => setConfirmer(false)}
        titre={`Bloquer « ${s.nom} » ?`}
        icone="cadenas"
        actions={
          <>
            <Button taille="panel" variante="verre" onClick={() => setConfirmer(false)}>
              Annuler
            </Button>
            <Button
              taille="panel"
              variante="danger"
              icone="cadenas"
              onClick={() => {
                setConfirmer(false);
                blocage.enregistrer(true, "Serveur bloqué : le bot le quitte.");
              }}
            >
              Bloquer
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm text-texte-doux">
          Le bot quitte ce serveur dans la minute et en repartira s’il y est de nouveau ajouté. Vous
          pourrez le débloquer ensuite.
        </p>
      </Modal>
    </li>
  );
}

export function ServeursDiscord({
  serveurs,
  peutBloquer,
  vide,
}: {
  serveurs: ServeurEcran[];
  peutBloquer: boolean;
  vide: string;
}) {
  return (
    <GlassCard
      as="section"
      variante="admin"
      aria-label="Serveurs Discord"
      className="flex flex-col gap-4 rounded-[24px] px-7 py-[26px]"
    >
      {serveurs.length === 0 ? (
        <p className="m-0 text-[13px] text-texte-attenue">{vide}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {serveurs.map((s) => (
            <LigneServeur key={s.guildId} s={s} peutBloquer={peutBloquer} />
          ))}
        </ul>
      )}
    </GlassCard>
  );
}
