"use client";

import { useState } from "react";
import {
  actionAnnulerCodeBooster,
  actionRefuserDemandeBooster,
  actionValiderDemandeBooster,
} from "@/app/admin/(panel)/cards/boosters/actions";
import { formaterDollars } from "@/domaine/argent";
import { formaterCode, LIBELLES_MODE, type ModeBooster } from "@/domaine/boosters";
import { Button } from "@/composants/ui/Button";
import { Field } from "@/composants/ui/Field";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Icon } from "@/composants/ui/Icon";
import { Modal } from "@/composants/ui/Modal";
import { MessageEtat, useEnregistrement } from "@/composants/admin/parametres/Section";

export type CodeAffiche = {
  id: string;
  code: string;
  statut: "A_OUVRIR" | "OUVERT" | "ANNULE";
  carteNom: string | null;
};

export type DemandeAffichee = {
  id: string;
  numero: string | null;
  statut: "NOUVELLE" | "VALIDEE" | "REFUSEE";
  creeLe: string;
  traiteeLe: string | null;
  traiteePar: string | null;
  client: string;
  telephone: string;
  typeNom: string;
  mode: ModeBooster;
  quantite: number;
  prixUnitaire: number;
  montant: number;
  motifRefus: string | null;
  codes: CodeAffiche[];
  /** La recette est dans une semaine clôturée : plus d'annulation de code. */
  recetteCloturee: boolean;
};

const LIBELLES_CODE = { A_OUVRIR: "À ouvrir", OUVERT: "Ouvert", ANNULE: "Annulé" } as const;

function Codes({ demande, peutAnnuler }: { demande: DemandeAffichee; peutAnnuler: boolean }) {
  const [message, setMessage] = useState<string | null>(null);
  const [aAnnuler, setAAnnuler] = useState<CodeAffiche | null>(null);
  const annulation = useEnregistrement(async (id: string) => {
    const r = await actionAnnulerCodeBooster(id);
    if (r.ok) setAAnnuler(null);
    return r;
  });
  const aOuvrir = demande.codes.filter((c) => c.statut === "A_OUVRIR");
  const copier = async (texte: string, libelle: string) => {
    try {
      await navigator.clipboard.writeText(texte);
      setMessage(`${libelle} copié${libelle.endsWith("s") ? "s" : ""}.`);
    } catch {
      setMessage("Copie impossible : sélectionnez le code à la main.");
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="libelle">Codes à transmettre au client</span>
        {aOuvrir.length > 1 && (
          <Button
            taille="panel-petit"
            variante="verre"
            icone="document"
            onClick={() =>
              copier(aOuvrir.map((c) => formaterCode(c.code)).join("\n"), "Codes à ouvrir")
            }
          >
            Copier les {aOuvrir.length} codes
          </Button>
        )}
      </div>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-2 p-0">
        {demande.codes.map((c) => (
          <li
            key={c.id}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-controle border border-[var(--bp-trait-8)] bg-[var(--bp-voile-3)] py-1.5 pr-1.5 pl-3"
          >
            <span className="flex flex-col gap-0.5">
              <span
                className={
                  c.statut === "A_OUVRIR"
                    ? "font-bold tracking-[0.06em] chiffres whitespace-nowrap select-all"
                    : "font-bold tracking-[0.06em] chiffres whitespace-nowrap text-texte-attenue line-through"
                }
              >
                {formaterCode(c.code)}
              </span>
              <span className="text-xs text-texte-doux">
                {LIBELLES_CODE[c.statut]}
                {c.carteNom && ` · ${c.carteNom}`}
              </span>
            </span>
            {c.statut === "A_OUVRIR" && (
              <span className="ml-auto flex shrink-0 gap-1">
                <Button
                  taille="panel-petit"
                  variante="verre"
                  onClick={() => copier(formaterCode(c.code), "Code")}
                  aria-label={`Copier le code ${formaterCode(c.code)}`}
                >
                  Copier
                </Button>
                {peutAnnuler && !demande.recetteCloturee && (
                  <Button
                    taille="panel-petit"
                    variante="danger"
                    onClick={() => {
                      annulation.effacer();
                      setAAnnuler(c);
                    }}
                    aria-label={`Annuler le code ${formaterCode(c.code)}`}
                  >
                    Annuler
                  </Button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      {message && (
        <p role="status" className="m-0 flex items-center gap-2 text-[13px] text-texte-doux">
          <Icon nom="valider" taille={16} className="text-or-icone" />
          {message}
        </p>
      )}
      <Modal
        ouvert={aAnnuler !== null}
        onFermer={() => {
          if (!annulation.enCours) setAAnnuler(null);
        }}
        titre="Annuler le code"
        icone="alerte"
        actions={
          <>
            <Button
              variante="verre"
              taille="panel"
              disabled={annulation.enCours}
              onClick={() => setAAnnuler(null)}
            >
              Conserver le code
            </Button>
            <Button
              variante="danger"
              taille="panel"
              icone="fermer"
              disabled={annulation.enCours}
              onClick={() => aAnnuler && annulation.enregistrer(aAnnuler.id)}
            >
              Annuler et rembourser
            </Button>
          </>
        }
      >
        <p className="m-0 leading-relaxed">
          Le code {aAnnuler && formaterCode(aAnnuler.code)} ne pourra plus être ouvert. La recette
          de {demande.numero} est contre-passée puis réinscrite sans ce booster : le registre
          rembourse {formaterDollars(demande.prixUnitaire)}. Remettez cette somme au client en jeu.
        </p>
        <MessageEtat etat={annulation.etat} />
      </Modal>
    </div>
  );
}

function FicheDemande({
  demande,
  peutAnnuler,
}: {
  demande: DemandeAffichee;
  peutAnnuler: boolean;
}) {
  const [action, setAction] = useState<"valider" | "refuser" | null>(null);
  const [motif, setMotif] = useState("");
  const validation = useEnregistrement(async (id: string) => {
    const r = await actionValiderDemandeBooster(id);
    if (r.ok) setAction(null);
    return r;
  });
  const refus = useEnregistrement(async (id: string) => {
    const r = await actionRefuserDemandeBooster(id, motif);
    if (r.ok) setAction(null);
    return r;
  });
  const occupe = validation.enCours || refus.enCours;
  return (
    <GlassCard
      as="article"
      variante="admin"
      aria-label={`Demande de ${demande.client}`}
      className="flex flex-col gap-4 p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-texte-doux">
            {demande.numero ? `${demande.numero} · ` : ""}Reçue {demande.creeLe}
          </span>
          <h2 className="m-0 titre text-lg font-semibold">{demande.client}</h2>
          <span className="flex items-center gap-2 text-sm text-texte-doux">
            <Icon nom="telephone" taille={14} />
            <span className="chiffres">{demande.telephone}</span>
          </span>
        </div>
        <div className="flex flex-col items-end gap-1 text-right">
          <span className="font-bold">
            {demande.quantite} × {demande.typeNom}
          </span>
          <span className="text-xs text-texte-doux">{LIBELLES_MODE[demande.mode]}</span>
          <span className="text-lg font-extrabold chiffres text-or-texte">
            {formaterDollars(demande.montant)}
          </span>
        </div>
      </div>

      {demande.statut === "NOUVELLE" && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            taille="panel"
            variante="verre"
            disabled={occupe}
            onClick={() => {
              refus.effacer();
              setMotif("");
              setAction("refuser");
            }}
          >
            Refuser
          </Button>
          <Button
            taille="panel"
            icone="valider"
            disabled={occupe}
            onClick={() => {
              validation.effacer();
              setAction("valider");
            }}
          >
            Valider le paiement
          </Button>
        </div>
      )}
      {demande.statut === "VALIDEE" && <Codes demande={demande} peutAnnuler={peutAnnuler} />}
      {demande.statut !== "NOUVELLE" && (
        <p className="m-0 text-xs text-texte-doux">
          {demande.statut === "VALIDEE" ? "Validée" : "Refusée"} {demande.traiteeLe}
          {demande.traiteePar && ` par ${demande.traiteePar}`}
          {demande.motifRefus && ` · motif : ${demande.motifRefus}`}
        </p>
      )}

      <Modal
        ouvert={action === "valider"}
        onFermer={() => {
          if (!occupe) setAction(null);
        }}
        titre="Valider le paiement"
        icone="valider"
        actions={
          <>
            <Button
              variante="verre"
              taille="panel"
              disabled={occupe}
              onClick={() => setAction(null)}
            >
              Annuler
            </Button>
            <Button
              taille="panel"
              icone="valider"
              disabled={occupe}
              onClick={() => validation.enregistrer(demande.id, "Demande validée : codes générés.")}
            >
              Valider et générer les codes
            </Button>
          </>
        }
      >
        <p className="m-0 leading-relaxed">
          Confirmez que {demande.client} a payé {formaterDollars(demande.montant)} en jeu pour{" "}
          {demande.quantite} booster{demande.quantite > 1 ? "s" : ""} « {demande.typeNom} ». La
          recette est inscrite au registre et {demande.quantite} code
          {demande.quantite > 1 ? "s sont générés" : " est généré"}.
        </p>
        <MessageEtat etat={validation.etat} />
      </Modal>
      <Modal
        ouvert={action === "refuser"}
        onFermer={() => {
          if (!occupe) setAction(null);
        }}
        titre="Refuser la demande"
        actions={
          <>
            <Button
              variante="verre"
              taille="panel"
              disabled={occupe}
              onClick={() => setAction(null)}
            >
              Annuler
            </Button>
            <Button
              variante="danger"
              taille="panel"
              icone="fermer"
              disabled={occupe}
              onClick={() => refus.enregistrer(demande.id, "Demande refusée.")}
            >
              Refuser la demande
            </Button>
          </>
        }
      >
        <Field
          label="Motif (facultatif, interne)"
          maxLength={200}
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
        />
        <MessageEtat etat={refus.etat} />
      </Modal>
    </GlassCard>
  );
}

export function DemandesBoosters({
  demandes,
  peutAnnuler,
  vide,
}: {
  demandes: DemandeAffichee[];
  peutAnnuler: boolean;
  vide: string;
}) {
  if (demandes.length === 0)
    return (
      <GlassCard variante="admin" className="p-6 text-texte-doux">
        {vide}
      </GlassCard>
    );
  return (
    <div className="flex flex-col gap-4">
      {demandes.map((d) => (
        <FicheDemande key={d.id} demande={d} peutAnnuler={peutAnnuler} />
      ))}
    </div>
  );
}
