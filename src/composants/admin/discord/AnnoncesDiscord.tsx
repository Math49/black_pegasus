"use client";

import { useMemo, useState } from "react";
import {
  actionEnregistrerAnnonce,
  actionEnvoyerAnnonce,
  actionSupprimerAnnonce,
  actionTesterAnnonce,
} from "@/app/admin/(panel)/discord/actions";
import { formaterDollars } from "@/domaine/argent";
import { correspondRecherche } from "@/domaine/cards";
import {
  LIBELLES_GENRE,
  TYPE_DE_GENRE,
  construireMessage,
  decouper,
  valeursBooster,
  valeursCarte,
  valeursPromotion,
  type GenreAnnonce,
  type Modele,
  type TypeMessageDiscord,
} from "@/domaine/discord";
import { Button, IconButton } from "@/composants/ui/Button";
import { Checkbox, Field, Select, TextArea } from "@/composants/ui/Field";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Modal } from "@/composants/ui/Modal";
import { Seg } from "@/composants/ui/Seg";
import { Statut } from "@/composants/ui/Statut";
import { MessageEtat, useEnregistrement } from "@/composants/admin/parametres/Section";
import { ApercuDiscord } from "./ApercuDiscord";

export type CarteAnnonce = {
  id: string;
  nom: string;
  prix: number;
  stock: number;
  avecPhoto: boolean;
  categorie: string;
  annonceeLe: string | null;
};

export type BoosterAnnonce = {
  id: string;
  nom: string;
  description: string;
  prix: number;
  illustration: string | null;
  annonceLe: string | null;
};

export type AnnonceEcran = {
  id: string;
  genre: GenreAnnonce;
  statut: "BROUILLON" | "ENVOYEE";
  titre: string;
  texte: string;
  imageUrl: string | null;
  image: string | null;
  lien: string;
  libelleBouton: string;
  carteIds: string[];
  typeBoosterIds: string[];
  creeLe: string;
  creePar: string;
  envoyeeLe: string | null;
  envoyeePar: string | null;
  envois: { total: number; envoyes: number; echecs: number };
};

type Props = {
  actif: boolean;
  peutEnvoyer: boolean;
  testPossible: boolean;
  abonnes: Partial<Record<TypeMessageDiscord, number>>;
  modeles: Partial<Record<TypeMessageDiscord, Modele>>;
  cartes: CarteAnnonce[];
  boosters: BoosterAnnonce[];
  annonces: AnnonceEcran[];
  nomBot: string;
  fuseau: string;
  baseUrl: string;
};

const date = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });

const GENRES = Object.keys(LIBELLES_GENRE) as GenreAnnonce[];

const vide = (genre: GenreAnnonce): AnnonceEcran => ({
  id: "",
  genre,
  statut: "BROUILLON",
  titre: "",
  texte: "",
  imageUrl: null,
  image: null,
  lien: "",
  libelleBouton: "",
  carteIds: [],
  typeBoosterIds: [],
  creeLe: "",
  creePar: "",
  envoyeeLe: null,
  envoyeePar: null,
  envois: { total: 0, envoyes: 0, echecs: 0 },
});

/** Liste à cocher (cartes ou boosters), avec recherche. */
function Selection<T extends { id: string; nom: string }>({
  libelle,
  elements,
  choisis,
  onChange,
  detail,
  filtres,
}: {
  libelle: string;
  elements: T[];
  choisis: string[];
  onChange: (ids: string[]) => void;
  detail: (e: T) => string;
  filtres?: { valeur: string; libelle: string; garde: (e: T) => boolean }[];
}) {
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(filtres?.[0]?.valeur ?? "");
  const garde = filtres?.find((f) => f.valeur === filtre)?.garde ?? (() => true);
  const affiches = elements.filter((e) => correspondRecherche(e.nom, q) && garde(e));
  const ensemble = new Set(choisis);
  const basculer = (id: string) =>
    onChange(ensemble.has(id) ? choisis.filter((x) => x !== id) : [...choisis, id]);
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="mb-2 text-sm font-semibold text-texte">
        {libelle} · {choisis.length} sélectionné{choisis.length > 1 ? "s" : ""}
      </legend>
      <div className="flex flex-wrap items-end gap-3">
        <Field
          label="Rechercher"
          icone="recherche"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-w-[180px] flex-1"
        />
        {filtres && (
          <Select
            label="Afficher"
            value={filtre}
            onChange={(e) => setFiltre(e.target.value)}
            options={filtres.map((f) => ({ valeur: f.valeur, libelle: f.libelle }))}
            className="w-56"
          />
        )}
        <Button
          taille="panel-petit"
          variante="verre"
          onClick={() => onChange([...new Set([...choisis, ...affiches.map((e) => e.id)])])}
        >
          Tout cocher
        </Button>
        <Button taille="panel-petit" variante="verre" onClick={() => onChange([])}>
          Aucun
        </Button>
      </div>
      <div className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-controle border border-[var(--bp-trait-8)] p-2">
        {affiches.length === 0 && (
          <p className="m-0 p-2 text-[13px] text-texte-attenue">Aucun élément.</p>
        )}
        {affiches.map((e) => (
          <Checkbox
            key={e.id}
            checked={ensemble.has(e.id)}
            onChange={() => basculer(e.id)}
            className="min-h-11 rounded-[8px] px-2 hover:bg-[var(--bp-voile-4)]"
            label={
              <span className="flex flex-col">
                <span className="text-sm text-texte">{e.nom}</span>
                <span className="text-xs text-texte-attenue">{detail(e)}</span>
              </span>
            }
          />
        ))}
      </div>
    </fieldset>
  );
}

function Editeur({
  initial,
  props,
  fermer,
  surEnregistre,
}: {
  initial: AnnonceEcran;
  props: Props;
  fermer: () => void;
  surEnregistre: (id: string) => void;
}) {
  const [a, setA] = useState(initial);
  const [image, setImage] = useState<File | null>(null);
  const [retirerImage, setRetirerImage] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const enregistrement = useEnregistrement(async (f: FormData) => {
    const r = await actionEnregistrerAnnonce(f);
    if (r.ok) {
      const cle = r.donnees.image;
      setA((x) => ({
        ...x,
        id: r.donnees.id,
        image: cle,
        imageUrl: cle ? `/api/fichiers/${cle}` : null,
      }));
      setImage(null);
      setRetirerImage(false);
      surEnregistre(r.donnees.id);
    }
    return r;
  });
  const test = useEnregistrement(actionTesterAnnonce);
  const envoi = useEnregistrement(async (id: string) => {
    const r = await actionEnvoyerAnnonce(id);
    if (r.ok) fermer();
    return r;
  });
  const type = TYPE_DE_GENRE[a.genre];
  const modele = props.modeles[type];
  const promo = a.genre === "PROMOTION";
  const occupe = enregistrement.enCours || test.enCours || envoi.enCours;

  const messages = useMemo(() => {
    if (!modele) return [];
    const elements = promo
      ? [
          {
            ...valeursPromotion({
              titre: a.titre,
              texte: a.texte,
              image: null,
              lien: a.lien || null,
              libelleBouton: a.libelleBouton || null,
            }),
            // Image enregistrée seulement : une image choisie apparaît après l'enregistrement.
            ...(a.imageUrl && !retirerImage && !image ? { _image: a.imageUrl } : {}),
          },
        ]
      : a.genre === "BOOSTERS"
        ? props.boosters.filter((b) => a.typeBoosterIds.includes(b.id)).map(valeursBooster)
        : props.cartes.filter((c) => a.carteIds.includes(c.id)).map((c) => valeursCarte({ ...c }));
    return decouper(elements).map((paquet, i) =>
      construireMessage({
        type,
        modele,
        donnees: { ...(i === 0 && !promo && a.texte ? { intro: a.texte } : {}), elements: paquet },
        baseUrl: props.baseUrl,
      }),
    );
  }, [a, modele, promo, props.baseUrl, props.boosters, props.cartes, type, image, retirerImage]);

  const formulaire = () => {
    const f = new FormData();
    if (a.id) f.set("id", a.id);
    f.set("genre", a.genre);
    f.set("titre", a.titre);
    f.set("texte", a.texte);
    f.set("lien", a.lien);
    f.set("libelleBouton", a.libelleBouton);
    f.set("carteIds", JSON.stringify(a.genre === "BOOSTERS" || promo ? [] : a.carteIds));
    f.set("typeBoosterIds", JSON.stringify(a.genre === "BOOSTERS" ? a.typeBoosterIds : []));
    if (image) f.set("image", image);
    if (retirerImage) f.set("retirerImage", "1");
    return f;
  };
  const abonnes = props.abonnes[type] ?? 0;

  return (
    <GlassCard
      as="section"
      variante="admin"
      aria-labelledby="editeur-annonce-titre"
      className="flex flex-col gap-5 rounded-[24px] px-7 py-[26px]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="editeur-annonce-titre" className="m-0 titre text-lg font-semibold">
          {a.id ? "Brouillon" : "Nouvelle annonce"} · {LIBELLES_GENRE[a.genre]}
        </h2>
        <IconButton icone="fermer" libelle="Fermer l’éditeur" onClick={fermer} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          aria-label="Contenu de l’annonce"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            enregistrement.enregistrer(formulaire(), "Brouillon enregistré.");
          }}
        >
          {!a.id && (
            <Seg
              libelle="Type d’annonce"
              valeur={a.genre}
              onChange={(g) => setA({ ...a, genre: g as GenreAnnonce })}
              options={GENRES.map((g) => ({ valeur: g, libelle: LIBELLES_GENRE[g] }))}
            />
          )}
          {promo && (
            <Field
              label="Titre"
              required
              maxLength={256}
              value={a.titre}
              onChange={(e) => setA({ ...a, titre: e.target.value })}
            />
          )}
          <TextArea
            label={promo ? "Texte" : "Introduction (facultative)"}
            rows={promo ? 6 : 3}
            maxLength={promo ? 4096 : 1970}
            value={a.texte}
            onChange={(e) => setA({ ...a, texte: e.target.value })}
            aide="Markdown Discord : **gras**, *italique*."
          />
          {promo && (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <Field
                  label="Image (facultative)"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    setImage(e.target.files?.[0] ?? null);
                    setRetirerImage(false);
                  }}
                  className="min-w-[220px] flex-1"
                />
                {(a.imageUrl || image) && !retirerImage && (
                  <Button
                    taille="panel-petit"
                    variante="verre"
                    icone="corbeille"
                    onClick={() => {
                      setImage(null);
                      setRetirerImage(true);
                    }}
                  >
                    Retirer l’image
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <Field
                  label="Lien (facultatif)"
                  placeholder="/cards/boosters ou https://…"
                  maxLength={512}
                  value={a.lien}
                  onChange={(e) => setA({ ...a, lien: e.target.value })}
                  className="min-w-[200px] flex-1"
                />
                <Field
                  label="Libellé du bouton"
                  maxLength={80}
                  value={a.libelleBouton}
                  onChange={(e) => setA({ ...a, libelleBouton: e.target.value })}
                  className="min-w-[200px] flex-1"
                />
              </div>
            </>
          )}
          {(a.genre === "CARTES" || a.genre === "RETOUR_STOCK") && (
            <Selection
              libelle="Cartes"
              elements={props.cartes}
              choisis={a.carteIds}
              onChange={(carteIds) => setA({ ...a, carteIds })}
              detail={(c) =>
                `${c.categorie} · ${formaterDollars(c.prix)} · ${c.stock} en stock${c.annonceeLe ? ` · annoncée le ${date(c.annonceeLe)}` : ""}`
              }
              filtres={
                a.genre === "CARTES"
                  ? [
                      {
                        valeur: "nouvelles",
                        libelle: "Jamais annoncées",
                        garde: (c) => !c.annonceeLe,
                      },
                      { valeur: "toutes", libelle: "Toutes les cartes", garde: () => true },
                    ]
                  : [
                      { valeur: "stock", libelle: "En stock", garde: (c) => c.stock > 0 },
                      { valeur: "toutes", libelle: "Toutes les cartes", garde: () => true },
                    ]
              }
            />
          )}
          {a.genre === "BOOSTERS" && (
            <Selection
              libelle="Boosters"
              elements={props.boosters}
              choisis={a.typeBoosterIds}
              onChange={(typeBoosterIds) => setA({ ...a, typeBoosterIds })}
              detail={(b) =>
                `${formaterDollars(b.prix)}${b.annonceLe ? ` · annoncé le ${date(b.annonceLe)}` : " · jamais annoncé"}`
              }
            />
          )}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--bp-trait-8)] pt-4">
            <MessageEtat etat={enregistrement.etat ?? test.etat ?? envoi.etat} />
            <Button type="submit" taille="panel" variante="verre" icone="valider" disabled={occupe}>
              Enregistrer le brouillon
            </Button>
            <Button
              taille="panel"
              variante="verre"
              icone="envoyer"
              disabled={!a.id || !props.testPossible || occupe}
              onClick={() => test.enregistrer(a.id, "Test mis en file pour le salon de test.")}
            >
              Envoyer un test
            </Button>
            {props.peutEnvoyer && (
              <Button
                taille="panel"
                icone="envoyer"
                disabled={!a.id || !props.actif || occupe}
                onClick={() => setConfirmer(true)}
              >
                Envoyer à {abonnes} serveur{abonnes > 1 ? "s" : ""}
              </Button>
            )}
          </div>
          {!a.id && (
            <p className="m-0 text-right text-xs text-texte-attenue">
              Enregistrez le brouillon pour le tester ou l’envoyer.
            </p>
          )}
        </form>
        <div className="flex flex-col gap-3">
          <span className="text-[13px] text-texte-doux">
            Aperçu{messages.length > 1 ? ` · ${messages.length} messages` : ""}
          </span>
          {!modele && (
            <p className="m-0 text-[13px] text-texte-attenue">
              Modèle « {LIBELLES_GENRE[a.genre]} » absent : créez-le dans Réglages.
            </p>
          )}
          {modele && messages.length === 0 && (
            <p className="m-0 text-[13px] text-texte-attenue">Sélectionnez des éléments.</p>
          )}
          {modele &&
            messages.map((m, i) => (
              <ApercuDiscord
                key={i}
                message={m}
                couleur={modele.couleur}
                nomBot={props.nomBot}
                fuseau={props.fuseau}
              />
            ))}
        </div>
      </div>
      <Modal
        ouvert={confirmer}
        onFermer={() => setConfirmer(false)}
        titre="Envoyer l’annonce ?"
        icone="envoyer"
        actions={
          <>
            <Button taille="panel" variante="verre" onClick={() => setConfirmer(false)}>
              Annuler
            </Button>
            <Button
              taille="panel"
              icone="envoyer"
              disabled={envoi.enCours}
              onClick={() => {
                setConfirmer(false);
                envoi.enregistrer(a.id, "Annonce envoyée.");
              }}
            >
              Envoyer
            </Button>
          </>
        }
      >
        <p className="m-0 text-sm text-texte-doux">
          {messages.length} message{messages.length > 1 ? "s" : ""} pour {abonnes} serveur
          {abonnes > 1 ? "s" : ""} abonné{abonnes > 1 ? "s" : ""} aux « {LIBELLES_GENRE[a.genre]} ».
          Une annonce envoyée ne se modifie plus. Enregistrez d’abord vos dernières modifications.
        </p>
      </Modal>
    </GlassCard>
  );
}

function LigneAnnonce({
  a,
  onModifier,
  onSupprime,
}: {
  a: AnnonceEcran;
  onModifier: () => void;
  onSupprime: () => void;
}) {
  const suppression = useEnregistrement(async (id: string) => {
    const r = await actionSupprimerAnnonce(id);
    if (r.ok) onSupprime();
    return r;
  });
  const resume =
    a.genre === "PROMOTION"
      ? a.titre
      : a.genre === "BOOSTERS"
        ? `${a.typeBoosterIds.length} booster${a.typeBoosterIds.length > 1 ? "s" : ""}`
        : `${a.carteIds.length} carte${a.carteIds.length > 1 ? "s" : ""}`;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-controle border border-[var(--bp-trait-8)] p-4">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-sm font-semibold text-texte">
          {LIBELLES_GENRE[a.genre]} · {resume}
        </span>
        <span className="text-xs text-texte-attenue">
          {a.statut === "ENVOYEE" && a.envoyeeLe
            ? `Envoyée le ${date(a.envoyeeLe)} par ${a.envoyeePar}`
            : `Brouillon de ${a.creePar}, le ${date(a.creeLe)}`}
        </span>
        <MessageEtat etat={suppression.etat} />
      </div>
      {a.statut === "ENVOYEE" ? (
        <span className="flex flex-wrap items-center gap-2">
          <Statut ton="ok" point>
            {a.envois.envoyes} / {a.envois.total} envoyé{a.envois.envoyes > 1 ? "s" : ""}
          </Statut>
          {a.envois.echecs > 0 && (
            <Statut ton="alerte">
              {a.envois.echecs} échec{a.envois.echecs > 1 ? "s" : ""}
            </Statut>
          )}
        </span>
      ) : (
        <span className="flex items-center gap-2">
          <Button taille="panel-petit" variante="verre" icone="crayon" onClick={onModifier}>
            Modifier
          </Button>
          <IconButton
            icone="corbeille"
            variante="danger"
            libelle={`Supprimer le brouillon ${resume}`}
            disabled={suppression.enCours}
            onClick={() => suppression.enregistrer(a.id, "Brouillon supprimé.")}
          />
        </span>
      )}
    </li>
  );
}

export function AnnoncesDiscord(props: Props) {
  const [edition, setEdition] = useState<AnnonceEcran | null>(null);
  // Brouillon ouvert dans l'éditeur : l'éditeur se ferme s'il est supprimé.
  const [idEdite, setIdEdite] = useState("");
  const ouvrir = (a: AnnonceEcran | null) => {
    setEdition(a);
    setIdEdite(a?.id ?? "");
  };
  const brouillons = props.annonces.filter((a) => a.statut === "BROUILLON");
  const envoyees = props.annonces.filter((a) => a.statut === "ENVOYEE");
  return (
    <div className="flex flex-col gap-5">
      {!props.actif && (
        <GlassCard variante="admin" className="px-7 py-4">
          <p role="status" className="m-0 text-sm text-texte-doux">
            Le bot est désactivé : les brouillons se préparent, l’envoi attend son activation
            (Discord › Réglages).
          </p>
        </GlassCard>
      )}
      {edition ? (
        <Editeur
          key={edition.id || edition.genre}
          initial={edition}
          props={props}
          fermer={() => ouvrir(null)}
          surEnregistre={setIdEdite}
        />
      ) : (
        <GlassCard
          as="section"
          variante="admin"
          aria-labelledby="nouvelle-annonce-titre"
          className="flex flex-wrap items-center justify-between gap-4 rounded-[24px] px-7 py-[22px]"
        >
          <div className="flex flex-col gap-1">
            <h2 id="nouvelle-annonce-titre" className="m-0 titre text-lg font-semibold">
              Annoncer sur les serveurs abonnés
            </h2>
            <p className="m-0 text-[13px] text-texte-attenue">
              Nouvelles cartes, retours en stock, nouveaux boosters ou promotion.
            </p>
          </div>
          <Button taille="panel" icone="plus" onClick={() => ouvrir(vide("CARTES"))}>
            Nouvelle annonce
          </Button>
        </GlassCard>
      )}
      {[
        { titre: "Brouillons", liste: brouillons, vide: "Aucun brouillon." },
        { titre: "Annonces envoyées", liste: envoyees, vide: "Aucune annonce envoyée." },
      ].map((bloc) => (
        <GlassCard
          key={bloc.titre}
          as="section"
          variante="admin"
          aria-label={bloc.titre}
          className="flex flex-col gap-4 rounded-[24px] px-7 py-[26px]"
        >
          <h2 className="m-0 titre text-lg font-semibold">{bloc.titre}</h2>
          {bloc.liste.length === 0 ? (
            <p className="m-0 text-[13px] text-texte-attenue">{bloc.vide}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {bloc.liste.map((a) => (
                <LigneAnnonce
                  key={a.id}
                  a={a}
                  onModifier={() => ouvrir(a)}
                  onSupprime={() => {
                    if (a.id === idEdite) ouvrir(null);
                  }}
                />
              ))}
            </ul>
          )}
        </GlassCard>
      ))}
    </div>
  );
}
