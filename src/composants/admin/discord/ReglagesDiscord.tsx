"use client";

import { useState } from "react";
import {
  actionEnregistrerModele,
  actionEnregistrerParametresDiscord,
  actionEnvoyerTest,
} from "@/app/admin/(panel)/discord/actions";
import { COULEURS } from "@/domaine/boosters";
import {
  EXEMPLES,
  TYPES,
  TYPES_MESSAGE,
  TYPES_STAFF,
  construireMessage,
  typeAvecImage,
  type Modele,
  type ReglagesStaff,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import { Button } from "@/composants/ui/Button";
import { Checkbox, Field, Select, TextArea, type OptionSelect } from "@/composants/ui/Field";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Statut } from "@/composants/ui/Statut";
import { Switch } from "@/composants/ui/Switch";
import {
  MessageEtat,
  SectionParametres,
  useEnregistrement,
} from "@/composants/admin/parametres/Section";
import { ApercuDiscord } from "./ApercuDiscord";

export type ParametresDiscordEcran = {
  actif: boolean;
  statutBot: string;
  serveurStaffId: string;
  salonTestId: string;
  staff: ReglagesStaff;
};

export type EtatBotEcran = {
  enLigne: boolean;
  vuLe: string | null;
  nom: string | null;
};

export type FileEcran = {
  evenementsEnAttente: number;
  EN_ATTENTE?: number;
  ECHEC?: number;
  ENVOYE?: number;
  ABANDONNE?: number;
};

type OptionDiscord = { id: string; nom: string };

const OPTIONS_COULEURS: OptionSelect[] = Object.entries(COULEURS).map(([valeur, c]) => ({
  valeur,
  libelle: c.libelle,
}));

/** Salon ou rôle : liste lue sur Discord si possible, identifiant à saisir sinon. */
function ChoixDiscord({
  label,
  valeur,
  onChange,
  options,
  facultatif,
  aide,
}: {
  label: string;
  valeur: string;
  onChange: (v: string) => void;
  options: OptionDiscord[] | null;
  facultatif?: boolean;
  aide?: string;
}) {
  if (options) {
    const liste: OptionSelect[] = [
      { valeur: "", libelle: facultatif ? "Aucun" : "Choisir…" },
      ...options.map((o) => ({ valeur: o.id, libelle: o.nom })),
    ];
    // Identifiant enregistré absent de la liste (salon supprimé) : affiché tel quel.
    if (valeur && !options.some((o) => o.id === valeur))
      liste.push({ valeur, libelle: `${valeur} (introuvable)` });
    return (
      <Select
        label={label}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        options={liste}
        aide={aide}
        className="min-w-[200px] flex-1"
      />
    );
  }
  return (
    <Field
      label={label}
      value={valeur}
      inputMode="numeric"
      pattern="\d{17,20}"
      placeholder={facultatif ? "Facultatif" : "Identifiant"}
      onChange={(e) => onChange(e.target.value.trim())}
      aide={aide ?? "Identifiant Discord (mode développeur : clic droit › Copier l’identifiant)."}
      className="min-w-[200px] flex-1"
    />
  );
}

function EtatBot({ etat, file }: { etat: EtatBotEcran; file: FileEcran }) {
  const vu = etat.vuLe ? new Date(etat.vuLe).toLocaleString("fr-FR") : null;
  return (
    <GlassCard
      as="section"
      variante="admin"
      aria-labelledby="etat-bot-titre"
      className="flex flex-col gap-4 rounded-[24px] px-7 py-[26px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="etat-bot-titre" className="m-0 titre text-lg font-semibold">
          État du bot
        </h2>
        {etat.enLigne ? (
          <Statut ton="ok" point>
            En ligne{etat.nom ? ` · ${etat.nom}` : ""}
          </Statut>
        ) : (
          <Statut ton="alerte">{vu ? `Hors ligne depuis le ${vu}` : "Jamais connecté"}</Statut>
        )}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {(
          [
            ["À distribuer", file.evenementsEnAttente],
            ["En attente d’envoi", (file.EN_ATTENTE ?? 0) + (file.ECHEC ?? 0)],
            ["Envoyés (7 jours)", file.ENVOYE ?? 0],
            ["Abandonnés (7 jours)", file.ABANDONNE ?? 0],
          ] as const
        ).map(([libelle, n]) => (
          <div key={libelle} className="flex flex-col gap-1">
            <dt className="text-xs text-texte-attenue">{libelle}</dt>
            <dd className="m-0 text-lg font-semibold text-texte">{n}</dd>
          </div>
        ))}
      </dl>
    </GlassCard>
  );
}

function SectionGenerale({
  parametres,
  salons,
  roles,
}: {
  parametres: ParametresDiscordEcran;
  salons: OptionDiscord[] | null;
  roles: OptionDiscord[] | null;
}) {
  const [p, setP] = useState(parametres);
  const enregistrement = useEnregistrement(actionEnregistrerParametresDiscord);
  const majStaff = (t: (typeof TYPES_STAFF)[number], champ: Partial<ReglagesStaff[typeof t]>) =>
    setP({ ...p, staff: { ...p.staff, [t]: { ...p.staff[t], ...champ } } });
  return (
    <SectionParametres
      id="discord-general"
      titre="Bot et serveur staff"
      description="Activation générale, statut affiché par le bot et salons du serveur Black Pégasus qui reçoivent les messages à traiter."
      onEnregistrer={() => enregistrement.enregistrer(p, "Réglages du bot enregistrés.")}
      enCours={enregistrement.enCours}
      etat={enregistrement.etat}
    >
      <Switch
        label="Bot activé (sinon aucun message n’est mis en file et le bouton « S’abonner » est masqué)"
        coche={p.actif}
        onChange={(actif) => setP({ ...p, actif })}
      />
      <Field
        label="Statut affiché par le bot"
        value={p.statutBot}
        maxLength={128}
        placeholder="Regarde les nouveaux boosters"
        onChange={(e) => setP({ ...p, statutBot: e.target.value })}
      />
      <div className="flex flex-wrap gap-3">
        <Field
          label="Identifiant du serveur staff"
          value={p.serveurStaffId}
          inputMode="numeric"
          pattern="\d{17,20}"
          onChange={(e) => setP({ ...p, serveurStaffId: e.target.value.trim() })}
          aide="Le bot doit être présent sur ce serveur. Les messages staff ne partent jamais ailleurs."
          className="min-w-[200px] flex-1"
        />
        <ChoixDiscord
          label="Salon de test"
          valeur={p.salonTestId}
          onChange={(salonTestId) => setP({ ...p, salonTestId })}
          options={salons}
          facultatif
          aide="Reçoit les messages de test envoyés depuis les modèles."
        />
      </div>
      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold text-texte">Messages staff</legend>
        {TYPES_STAFF.map((t) => (
          <div
            key={t}
            className="flex flex-wrap items-end gap-3 rounded-controle border border-[var(--bp-trait-8)] p-4"
          >
            <Switch
              label={TYPES_MESSAGE[t].libelle}
              coche={p.staff[t].actif}
              onChange={(actif) => majStaff(t, { actif })}
              className="min-w-[220px]"
            />
            <ChoixDiscord
              label={`Salon · ${TYPES_MESSAGE[t].libelle}`}
              valeur={p.staff[t].salonId}
              onChange={(salonId) => majStaff(t, { salonId })}
              options={salons}
            />
            <ChoixDiscord
              label={`Rôle à mentionner · ${TYPES_MESSAGE[t].libelle}`}
              valeur={p.staff[t].roleId}
              onChange={(roleId) => majStaff(t, { roleId })}
              options={roles}
              facultatif
            />
          </div>
        ))}
      </fieldset>
    </SectionParametres>
  );
}

function SectionModeles({
  modeles,
  nomBot,
  fuseau,
  baseUrl,
  testPossible,
}: {
  modeles: { type: TypeMessageDiscord; existe: boolean; modele: Modele }[];
  nomBot: string;
  fuseau: string;
  baseUrl: string;
  testPossible: boolean;
}) {
  const [type, setType] = useState<TypeMessageDiscord>(TYPES[0]!);
  const initial = modeles.find((m) => m.type === type)!;
  return (
    <SectionParametres
      id="discord-modeles"
      titre="Modèles de messages"
      description="Un modèle par type de message, identique pour tous les serveurs. Les variables entre accolades sont remplacées à l’envoi."
    >
      <Select
        label="Type de message"
        value={type}
        onChange={(e) => setType(e.target.value as TypeMessageDiscord)}
        options={TYPES.map((t) => ({
          valeur: t,
          libelle: `${TYPES_MESSAGE[t].libelle} · ${TYPES_MESSAGE[t].destinataires === "STAFF" ? "staff" : "abonnés"}`,
        }))}
        className="max-w-md"
      />
      <EditeurModele
        key={type}
        type={type}
        existe={initial.existe}
        initial={initial.modele}
        nomBot={nomBot}
        fuseau={fuseau}
        baseUrl={baseUrl}
        testPossible={testPossible}
      />
    </SectionParametres>
  );
}

function EditeurModele({
  type,
  existe,
  initial,
  nomBot,
  fuseau,
  baseUrl,
  testPossible,
}: {
  type: TypeMessageDiscord;
  existe: boolean;
  initial: Modele;
  nomBot: string;
  fuseau: string;
  baseUrl: string;
  testPossible: boolean;
}) {
  const [m, setM] = useState(initial);
  const [champ, setChamp] = useState<"titre" | "texte" | "pied" | "libelleBouton">("texte");
  const enregistrement = useEnregistrement((d: Modele) => actionEnregistrerModele(type, d));
  const test = useEnregistrement(actionEnvoyerTest);
  const def = TYPES_MESSAGE[type];
  const message = construireMessage({
    type,
    modele: m,
    donnees: { elements: [EXEMPLES[type]] },
    baseUrl,
  });
  const inserer = (cle: string) => setM({ ...m, [champ]: `${m[champ]}{${cle}}` });
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form
        aria-label={`Modèle · ${def.libelle}`}
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrement.enregistrer(m, "Modèle enregistré.");
        }}
      >
        <p className="m-0 text-[13px] text-texte-attenue">
          {def.declenchement}.
          {!existe && " Ce modèle n’existe pas encore : enregistrez-le pour activer ce message."}
        </p>
        <Field
          label="Titre"
          required
          maxLength={256}
          value={m.titre}
          onFocus={() => setChamp("titre")}
          onChange={(e) => setM({ ...m, titre: e.target.value })}
        />
        <TextArea
          label="Texte"
          rows={6}
          maxLength={4096}
          value={m.texte}
          onFocus={() => setChamp("texte")}
          onChange={(e) => setM({ ...m, texte: e.target.value })}
          aide="Markdown Discord : **gras**, *italique*, retours à la ligne."
        />
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-texte-doux">
            Variables (insérées dans le champ « {libelleChamp(champ)} ») :
          </span>
          <div className="flex flex-wrap gap-2">
            {def.variables.map((v) => (
              <Button
                key={v.cle}
                taille="panel-petit"
                variante="verre"
                aria-label={`Insérer la variable ${v.libelle}`}
                onClick={() => inserer(v.cle)}
              >
                {`{${v.cle}}`}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Field
            label="Pied"
            maxLength={2048}
            value={m.pied}
            onFocus={() => setChamp("pied")}
            onChange={(e) => setM({ ...m, pied: e.target.value })}
            className="min-w-[200px] flex-1"
          />
          <Field
            label="Libellé du bouton"
            maxLength={80}
            value={m.libelleBouton}
            onFocus={() => setChamp("libelleBouton")}
            onChange={(e) => setM({ ...m, libelleBouton: e.target.value })}
            aide={
              type === "PROMOTION"
                ? "Les promotions ont leur propre bouton."
                : "Vide : pas de bouton."
            }
            className="min-w-[200px] flex-1"
          />
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <Select
            label="Couleur"
            value={m.couleur}
            onChange={(e) => setM({ ...m, couleur: e.target.value })}
            options={OPTIONS_COULEURS}
            className="w-48"
          />
          {typeAvecImage(type) && (
            <Checkbox
              label="Afficher l’image"
              checked={m.avecImage}
              onChange={(e) => setM({ ...m, avecImage: e.target.checked })}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--bp-trait-8)] pt-4">
          <MessageEtat etat={enregistrement.etat ?? test.etat} />
          <Button
            taille="panel"
            variante="verre"
            icone="envoyer"
            disabled={!existe || !testPossible || test.enCours}
            onClick={() => test.enregistrer(type, "Message de test mis en file.")}
          >
            Envoyer un test
          </Button>
          <Button type="submit" taille="panel" icone="valider" disabled={enregistrement.enCours}>
            Enregistrer le modèle
          </Button>
        </div>
      </form>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-texte-doux">Aperçu avec un exemple</span>
        <ApercuDiscord message={message} couleur={m.couleur} nomBot={nomBot} fuseau={fuseau} />
      </div>
    </div>
  );
}

const libelleChamp = (c: string) =>
  ({ titre: "Titre", texte: "Texte", pied: "Pied", libelleBouton: "Libellé du bouton" })[c] ?? c;

export function ReglagesDiscord({
  parametres,
  etat,
  file,
  modeles,
  salons,
  roles,
  fuseau,
  baseUrl,
}: {
  parametres: ParametresDiscordEcran;
  etat: EtatBotEcran;
  file: FileEcran;
  modeles: { type: TypeMessageDiscord; existe: boolean; modele: Modele }[];
  salons: OptionDiscord[] | null;
  roles: OptionDiscord[] | null;
  fuseau: string;
  baseUrl: string;
}) {
  return (
    <div className="flex flex-col gap-5">
      <EtatBot etat={etat} file={file} />
      <SectionGenerale parametres={parametres} salons={salons} roles={roles} />
      <SectionModeles
        modeles={modeles}
        nomBot={etat.nom ?? "Black Pégasus"}
        fuseau={fuseau}
        baseUrl={baseUrl}
        testPossible={!!parametres.serveurStaffId && !!parametres.salonTestId}
      />
    </div>
  );
}
