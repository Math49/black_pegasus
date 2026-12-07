"use client";

import { useMemo, useState } from "react";
import {
  actionAttribuerRarete,
  actionEnregistrerRarete,
  actionEnregistrerTypeBooster,
  actionOrdonnerRaretes,
  actionOrdonnerTypesBooster,
  actionSupprimerRarete,
  actionSupprimerTypeBooster,
} from "@/app/admin/(panel)/cards/boosters/actions";
import { formaterDollars } from "@/domaine/argent";
import {
  COULEURS,
  LIBELLES_INTENSITE,
  LIBELLES_MODE,
  POIDS_TOTAL,
  QUANTITE_MAX_PAR_DEFAUT,
  jetonCouleur,
  poidsEnPourcent,
  pourcentEnPoids,
  type Disponibilite,
  type IntensiteRarete,
  type ModeBooster,
} from "@/domaine/boosters";
import { correspondRecherche } from "@/domaine/cards";
import { SachetBooster } from "@/composants/boosters/SachetBooster";
import { Button, IconButton } from "@/composants/ui/Button";
import { Checkbox, Field, Select, TextArea } from "@/composants/ui/Field";
import { GlassCard } from "@/composants/ui/GlassCard";
import { Icon } from "@/composants/ui/Icon";
import { Modal } from "@/composants/ui/Modal";
import { Statut } from "@/composants/ui/Statut";
import { Switch } from "@/composants/ui/Switch";
import {
  MessageEtat,
  SectionParametres,
  useEnregistrement,
} from "@/composants/admin/parametres/Section";
import { cx } from "@/lib/classes";

export type RareteReglage = {
  id: string;
  nom: string;
  couleur: string;
  intensite: IntensiteRarete;
  cartes: number;
  utiliseeParUnType: boolean;
};

export type TypeReglage = {
  id: string;
  nom: string;
  description: string;
  prix: number;
  mode: ModeBooster;
  couleur: string;
  illustrationUrl: string | null;
  quantiteMaxParDemande: number;
  visible: boolean;
  chances: { rareteId: string; poids: number }[];
  disponibilite: Disponibilite;
};

export type CarteReglage = {
  id: string;
  nom: string;
  categorieNom: string;
  rareteId: string | null;
  rareteNom: string | null;
  stock: number;
  visible: boolean;
};

const OPTIONS_COULEURS = Object.entries(COULEURS).map(([valeur, c]) => ({
  valeur,
  libelle: c.libelle,
}));
const OPTIONS_INTENSITE = Object.entries(LIBELLES_INTENSITE).map(([valeur, libelle]) => ({
  valeur,
  libelle,
}));

/** Pastille de couleur (jeton) devant un nom de rareté. */
function Pastille({ couleur }: { couleur: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block size-3 flex-none rounded-full"
      style={{ background: jetonCouleur(couleur) }}
    />
  );
}

/** Nouvel ordre après un déplacement d'un cran vers le haut (-1) ou le bas (+1). */
function deplacer(ids: string[], i: number, sens: -1 | 1) {
  const j = i + sens;
  if (j < 0 || j >= ids.length) return ids;
  const suivant = [...ids];
  [suivant[i], suivant[j]] = [suivant[j], suivant[i]];
  return suivant;
}

// ── Raretés ─────────────────────────────────────────────────────────────────

function LigneRarete({
  rarete,
  position,
  total,
  onDeplacer,
  onCartes,
}: {
  rarete?: RareteReglage;
  position?: number;
  total?: number;
  onDeplacer?: (sens: -1 | 1) => void;
  onCartes?: () => void;
}) {
  const [nom, setNom] = useState(rarete?.nom ?? "");
  const [couleur, setCouleur] = useState(rarete?.couleur ?? "argent");
  const [intensite, setIntensite] = useState<IntensiteRarete>(rarete?.intensite ?? "SOBRE");
  const enregistrement = useEnregistrement(
    (d: { nom: string; couleur: string; intensite: string }) =>
      actionEnregistrerRarete(rarete?.id ?? null, d),
  );
  const suppression = useEnregistrement(actionSupprimerRarete);
  const libelle = rarete ? `de la rareté ${rarete.nom}` : "de la nouvelle rareté";
  const occupe = enregistrement.enCours || suppression.enCours;
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-controle border border-[var(--bp-trait-8)] p-4">
      <form
        aria-label={rarete ? `Rareté ${rarete.nom}` : "Nouvelle rareté"}
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrement.enregistrer({ nom, couleur, intensite });
          if (!rarete) setNom("");
        }}
      >
        <Field
          label={rarete ? "Nom" : "Nouvelle rareté"}
          aria-label={rarete ? `Nom ${libelle}` : "Nouvelle rareté"}
          required
          minLength={2}
          maxLength={40}
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          className="min-w-[180px] flex-1"
        />
        <Select
          label="Couleur"
          aria-label={`Couleur ${libelle}`}
          value={couleur}
          onChange={(e) => setCouleur(e.target.value)}
          options={OPTIONS_COULEURS}
          className="w-44"
        />
        <Select
          label="Intensité"
          aria-label={`Intensité ${libelle}`}
          value={intensite}
          onChange={(e) => setIntensite(e.target.value as IntensiteRarete)}
          options={OPTIONS_INTENSITE}
          className="w-44"
        />
        <Button type="submit" taille="panel" variante="verre" disabled={occupe}>
          {rarete ? "Enregistrer" : "Ajouter la rareté"}
        </Button>
        {rarete && onDeplacer && (
          <>
            <IconButton
              icone="chevronHaut"
              libelle={`Monter ${rarete.nom}`}
              disabled={occupe || position === 0}
              onClick={() => onDeplacer(-1)}
            />
            <IconButton
              icone="chevronBas"
              libelle={`Descendre ${rarete.nom}`}
              disabled={occupe || position === (total ?? 1) - 1}
              onClick={() => onDeplacer(1)}
            />
            <IconButton
              icone="corbeille"
              variante="danger"
              libelle={`Supprimer la rareté ${rarete.nom}`}
              disabled={occupe || rarete.cartes > 0 || rarete.utiliseeParUnType}
              onClick={() => suppression.enregistrer(rarete.id)}
            />
          </>
        )}
      </form>
      {rarete && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm text-texte-doux">
            <Pastille couleur={couleur} />
            {rarete.cartes} carte{rarete.cartes > 1 ? "s" : ""}
            {rarete.utiliseeParUnType && " · utilisée par un type de booster"}
          </span>
          <Button taille="panel-petit" variante="verre" icone="couches" onClick={onCartes}>
            Attribuer des cartes
          </Button>
        </div>
      )}
      <MessageEtat etat={enregistrement.etat ?? suppression.etat} />
    </div>
  );
}

/** Attribution groupée : cocher des cartes puis leur donner une rareté (ou aucune). */
function AttributionCartes({
  rarete,
  cartes,
  fermer,
}: {
  rarete: RareteReglage;
  cartes: CarteReglage[];
  fermer: () => void;
}) {
  const [q, setQ] = useState("");
  const [categorie, setCategorie] = useState("");
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const categories = useMemo(() => [...new Set(cartes.map((c) => c.categorieNom))], [cartes]);
  const affichees = cartes.filter(
    (c) => correspondRecherche(c.nom, q) && (!categorie || c.categorieNom === categorie),
  );
  const attribution = useEnregistrement(async (rareteId: string | null) => {
    const r = await actionAttribuerRarete([...selection], rareteId);
    if (r.ok) setSelection(new Set());
    return r;
  });
  const basculer = (id: string) => {
    const suivante = new Set(selection);
    if (suivante.has(id)) suivante.delete(id);
    else suivante.add(id);
    setSelection(suivante);
  };
  const toutesCochees = affichees.length > 0 && affichees.every((c) => selection.has(c.id));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field
          label="Rechercher une carte"
          type="search"
          icone="recherche"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-w-[200px] flex-1"
        />
        <Select
          label="Catégorie"
          value={categorie}
          onChange={(e) => setCategorie(e.target.value)}
          options={[
            { valeur: "", libelle: "Toutes" },
            ...categories.map((c) => ({ valeur: c, libelle: c })),
          ]}
          className="w-60"
        />
      </div>
      <Checkbox
        label={`Tout cocher (${affichees.length} carte${affichees.length > 1 ? "s" : ""} affichée${affichees.length > 1 ? "s" : ""})`}
        checked={toutesCochees}
        onChange={() => {
          const suivante = new Set(selection);
          for (const c of affichees) {
            if (toutesCochees) suivante.delete(c.id);
            else suivante.add(c.id);
          }
          setSelection(suivante);
        }}
      />
      <ul
        aria-label="Cartes"
        className="m-0 flex max-h-[46vh] list-none flex-col gap-1 overflow-y-auto rounded-controle border border-[var(--bp-trait-8)] p-2"
      >
        {affichees.map((c) => (
          <li key={c.id}>
            <Checkbox
              className="w-full"
              checked={selection.has(c.id)}
              onChange={() => basculer(c.id)}
              label={
                <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-bold">{c.nom}</span>
                  <span className="text-xs text-texte-doux">
                    {c.categorieNom} · {c.rareteNom ?? "sans rareté"} · stock {c.stock}
                    {!c.visible && " · masquée"}
                  </span>
                </span>
              }
            />
          </li>
        ))}
        {affichees.length === 0 && (
          <li className="p-3 text-sm text-texte-doux">Aucune carte ne correspond.</li>
        )}
      </ul>
      <MessageEtat etat={attribution.etat} />
      <div className="flex flex-wrap justify-end gap-3">
        <Button variante="verre" taille="panel" onClick={fermer} disabled={attribution.enCours}>
          Terminer
        </Button>
        <Button
          variante="verre"
          taille="panel"
          disabled={attribution.enCours || selection.size === 0}
          onClick={() =>
            attribution.enregistrer(null, `Rareté retirée de ${selection.size} carte(s).`)
          }
        >
          Retirer la rareté ({selection.size})
        </Button>
        <Button
          taille="panel"
          disabled={attribution.enCours || selection.size === 0}
          onClick={() =>
            attribution.enregistrer(
              rarete.id,
              `« ${rarete.nom} » attribuée à ${selection.size} carte(s).`,
            )
          }
        >
          Attribuer « {rarete.nom} » ({selection.size})
        </Button>
      </div>
    </div>
  );
}

// ── Types de booster ────────────────────────────────────────────────────────

function FormulaireType({
  type,
  raretes,
  eligibles,
  fermer,
}: {
  type: TypeReglage | null;
  raretes: RareteReglage[];
  eligibles: Record<ModeBooster, Record<string, number>>;
  fermer: () => void;
}) {
  const [nom, setNom] = useState(type?.nom ?? "");
  const [mode, setMode] = useState<ModeBooster>(type?.mode ?? "NORMAL");
  const [visible, setVisible] = useState(type?.visible ?? true);
  // Aperçu du visuel choisi, avant l'envoi.
  const [apercu, setApercu] = useState<string | null>(null);
  // Saisie des chances en pourcentage (texte), convertie en points de base à l'envoi.
  const [saisies, setSaisies] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      raretes.map((r) => {
        const poids = type?.chances.find((c) => c.rareteId === r.id)?.poids ?? 0;
        return [r.id, poids ? String(poids / 100).replace(".", ",") : ""];
      }),
    ),
  );
  const poids = raretes.map((r) => ({
    rareteId: r.id,
    poids: saisies[r.id]?.trim() ? pourcentEnPoids(saisies[r.id]) : 0,
  }));
  const invalides = poids.some((p) => p.poids === null);
  const total = poids.reduce((t, p) => t + (p.poids ?? 0), 0);
  const { enregistrer, enCours, etat } = useEnregistrement(async (d: FormData) => {
    const r = await actionEnregistrerTypeBooster(d);
    if (r.ok) fermer();
    return r;
  });
  return (
    <form
      aria-label={type ? `Modifier ${type.nom}` : "Ajouter un type de booster"}
      className="grid grid-cols-[minmax(0,1fr)_200px] gap-6 max-md:grid-cols-1"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        d.set("id", type?.id ?? "");
        d.set("mode", mode);
        d.set("visible", visible ? "1" : "0");
        d.set("chances", JSON.stringify(poids));
        enregistrer(d);
      }}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
          <Field
            label="Nom du booster"
            name="nom"
            required
            minLength={2}
            maxLength={60}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
          />
          <Field
            label="Prix ($)"
            name="prix"
            type="number"
            required
            min={1}
            max={10_000_000}
            step={1}
            defaultValue={type?.prix}
          />
          <Select
            label="Mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as ModeBooster)}
            options={Object.entries(LIBELLES_MODE).map(([valeur, libelle]) => ({
              valeur,
              libelle,
            }))}
          />
          <Field
            label="Quantité maximale par demande"
            name="quantiteMaxParDemande"
            type="number"
            required
            min={1}
            max={50}
            step={1}
            defaultValue={type?.quantiteMaxParDemande ?? QUANTITE_MAX_PAR_DEFAUT}
          />
          <Field
            label="Visuel du booster"
            name="illustration"
            type="file"
            required={!type?.illustrationUrl}
            accept="image/png,image/jpeg,image/webp"
            className="col-span-2 max-sm:col-span-1"
            aide={
              type?.illustrationUrl
                ? "Laisser vide pour garder le visuel actuel. Portrait 2:3 (ex. 1024 × 1536), PNG, JPG ou WEBP, 10 Mo maximum."
                : "Image du sachet, portrait 2:3 (ex. 1024 × 1536). PNG, JPG ou WEBP, 10 Mo maximum."
            }
            onChange={(e) => {
              const f = e.target.files?.[0];
              setApercu((avant) => {
                if (avant) URL.revokeObjectURL(avant);
                return f ? URL.createObjectURL(f) : null;
              });
            }}
          />
        </div>
        <TextArea
          label="Description publique"
          name="description"
          maxLength={400}
          rows={2}
          defaultValue={type?.description}
        />
        <Switch label="Visible sur le site" coche={visible} onChange={setVisible} />

        <fieldset className="m-0 flex flex-col gap-2 rounded-controle border border-[var(--bp-trait-10)] p-4">
          <legend className="px-1 libelle">Chances par rareté (interne)</legend>
          {raretes.length === 0 && (
            <p className="m-0 text-sm text-texte-doux">Créez d’abord des raretés.</p>
          )}
          {raretes.map((r) => {
            const nb = eligibles[mode][r.id] ?? 0;
            const p = poids.find((x) => x.rareteId === r.id)!.poids;
            return (
              <div
                key={r.id}
                className="grid grid-cols-[minmax(0,1fr)_120px] items-center gap-x-4 gap-y-1"
              >
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <Pastille couleur={r.couleur} />
                  <span className="font-bold">{r.nom}</span>
                  <span className="text-texte-doux">
                    · {nb} carte{nb > 1 ? "s" : ""} éligible{nb > 1 ? "s" : ""}
                  </span>
                </span>
                <Field
                  label="Chance (%)"
                  aria-label={`Chance de ${r.nom} (%)`}
                  inputMode="decimal"
                  placeholder="0"
                  value={saisies[r.id] ?? ""}
                  onChange={(e) => setSaisies({ ...saisies, [r.id]: e.target.value })}
                  erreur={p === null ? "Entre 0 et 100, deux décimales." : undefined}
                />
                {nb === 0 && (p ?? 0) > 0 && (
                  <p className="col-span-2 m-0 flex items-center gap-2 text-xs text-texte-doux">
                    <Icon nom="information" taille={14} className="text-argent-1" />
                    Aucune carte éligible : cette rareté sera ignorée au tirage (chances
                    renormalisées).
                  </p>
                )}
              </div>
            );
          })}
          <p
            role="status"
            className={cx(
              "m-0 flex items-center justify-between gap-3 border-t border-[var(--bp-trait-8)] pt-3 text-sm font-bold",
              total === POIDS_TOTAL && !invalides ? "text-texte" : "text-texte-doux",
            )}
          >
            <span>Total</span>
            <span className="chiffres">
              {poidsEnPourcent(total)}
              {total !== POIDS_TOTAL && " · doit faire 100 %"}
            </span>
          </p>
        </fieldset>
        <MessageEtat etat={etat} />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variante="verre" taille="panel" onClick={fermer} disabled={enCours}>
            Annuler
          </Button>
          <Button
            type="submit"
            taille="panel"
            disabled={enCours || invalides || total !== POIDS_TOTAL}
          >
            Enregistrer le booster
          </Button>
        </div>
      </div>
      <div className="flex flex-col gap-2 max-md:order-first max-md:mx-auto max-md:w-44">
        <span className="libelle">Aperçu</span>
        <SachetBooster
          nom={nom || "Nom du booster"}
          couleur={type?.couleur ?? (mode === "LEGENDAIRE" ? "or" : "violet")}
          mode={mode}
          illustrationUrl={apercu ?? type?.illustrationUrl}
        />
      </div>
    </form>
  );
}

export function ReglagesBoosters({
  raretes,
  types,
  cartes,
  eligibles,
  reserves,
}: {
  raretes: RareteReglage[];
  types: TypeReglage[];
  cartes: CarteReglage[];
  eligibles: Record<ModeBooster, Record<string, number>>;
  reserves: number;
}) {
  const [attribution, setAttribution] = useState<RareteReglage | null>(null);
  const [edition, setEdition] = useState<TypeReglage | null | undefined>(undefined);
  const [suppression, setSuppression] = useState<TypeReglage | null>(null);
  const ordreRaretes = useEnregistrement(actionOrdonnerRaretes);
  const ordreTypes = useEnregistrement(actionOrdonnerTypesBooster);
  const retrait = useEnregistrement(async (id: string) => {
    const r = await actionSupprimerTypeBooster(id);
    if (r.ok) setSuppression(null);
    return r;
  });
  const sansRarete = cartes.filter((c) => !c.rareteId).length;
  return (
    <>
      <SectionParametres
        id="raretes"
        titre="Raretés"
        description={
          <>
            Internes : jamais affichées sur le site. L’intensité règle la mise en scène de
            l’ouverture. {sansRarete} carte{sansRarete > 1 ? "s" : ""} sans rareté (hors boosters).
          </>
        }
      >
        {raretes.map((r, i) => (
          <LigneRarete
            key={`${r.id}-${r.nom}-${r.couleur}-${r.intensite}`}
            rarete={r}
            position={i}
            total={raretes.length}
            onDeplacer={(sens) =>
              ordreRaretes.enregistrer(
                deplacer(
                  raretes.map((x) => x.id),
                  i,
                  sens,
                ),
                "Ordre des raretés enregistré.",
              )
            }
            onCartes={() => setAttribution(r)}
          />
        ))}
        <LigneRarete key={`nouvelle-${raretes.length}`} />
        <MessageEtat etat={ordreRaretes.etat} />
      </SectionParametres>

      <GlassCard
        as="section"
        variante="admin"
        aria-labelledby="types-titre"
        className="flex flex-col gap-5 p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="types-titre" className="m-0 titre text-xl font-semibold">
              Types de booster
            </h2>
            <p className="m-0 text-sm text-texte-doux">
              {reserves} booster{reserves > 1 ? "s" : ""} normal{reserves > 1 ? "aux" : ""} validé
              {reserves > 1 ? "s" : ""} et non ouvert{reserves > 1 ? "s" : ""} réserve
              {reserves > 1 ? "nt" : ""} autant d’exemplaires.
            </p>
          </div>
          <Button
            taille="panel"
            icone="plus"
            disabled={raretes.length === 0}
            onClick={() => setEdition(null)}
          >
            Ajouter un type
          </Button>
        </div>
        {types.length === 0 && (
          <p className="m-0 text-texte-doux">Aucun type de booster pour le moment.</p>
        )}
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4 p-0">
          {types.map((t, i) => (
            <li
              key={t.id}
              aria-label={t.nom}
              className="flex min-w-0 gap-4 rounded-[16px] border border-[var(--bp-trait-8)] bg-[var(--bp-voile-3)] p-4"
            >
              <div className="w-24 flex-none">
                <SachetBooster
                  nom={t.nom}
                  couleur={t.couleur}
                  mode={t.mode}
                  illustrationUrl={t.illustrationUrl}
                  compact
                />
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <h3 className="m-0 titre text-lg leading-tight font-semibold">{t.nom}</h3>
                <span className="text-sm font-extrabold chiffres text-or-texte">
                  {formaterDollars(t.prix)}
                </span>
                <span className="text-xs text-texte-doux">{LIBELLES_MODE[t.mode]}</span>
                <span className="flex flex-wrap gap-1.5">
                  {!t.visible && <Statut ton="attenue">Masqué</Statut>}
                  {t.disponibilite.achetable ? (
                    <Statut ton="ok" point>
                      {t.disponibilite.restant === null
                        ? "Disponible"
                        : `${t.disponibilite.restant} disponible${t.disponibilite.restant > 1 ? "s" : ""}`}
                    </Statut>
                  ) : (
                    <Statut ton="attenue" icone="information">
                      Épuisé
                    </Statut>
                  )}
                </span>
                <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-texte-doux">
                  {t.chances.map((c) => {
                    const r = raretes.find((x) => x.id === c.rareteId);
                    return (
                      <li key={c.rareteId} className="flex items-center gap-2">
                        {r && <Pastille couleur={r.couleur} />}
                        {r?.nom ?? "?"} · {poidsEnPourcent(c.poids)}
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-auto flex flex-wrap gap-1">
                  <Button
                    taille="panel-petit"
                    variante="verre"
                    onClick={() => setEdition(t)}
                    aria-label={`Modifier ${t.nom}`}
                  >
                    Modifier
                  </Button>
                  <IconButton
                    icone="chevronHaut"
                    taille="tableau"
                    libelle={`Monter ${t.nom}`}
                    disabled={ordreTypes.enCours || i === 0}
                    onClick={() =>
                      ordreTypes.enregistrer(
                        deplacer(
                          types.map((x) => x.id),
                          i,
                          -1,
                        ),
                        "Ordre des boosters enregistré.",
                      )
                    }
                  />
                  <IconButton
                    icone="chevronBas"
                    taille="tableau"
                    libelle={`Descendre ${t.nom}`}
                    disabled={ordreTypes.enCours || i === types.length - 1}
                    onClick={() =>
                      ordreTypes.enregistrer(
                        deplacer(
                          types.map((x) => x.id),
                          i,
                          1,
                        ),
                        "Ordre des boosters enregistré.",
                      )
                    }
                  />
                  <IconButton
                    icone="corbeille"
                    taille="tableau"
                    variante="danger"
                    libelle={`Retirer ${t.nom}`}
                    onClick={() => {
                      retrait.effacer();
                      setSuppression(t);
                    }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
        <MessageEtat etat={ordreTypes.etat} />
      </GlassCard>

      <Modal
        ouvert={attribution !== null}
        onFermer={() => setAttribution(null)}
        titre={attribution ? `Attribuer « ${attribution.nom} »` : ""}
        largeur={760}
      >
        {attribution && (
          <AttributionCartes
            key={attribution.id}
            rarete={attribution}
            cartes={cartes}
            fermer={() => setAttribution(null)}
          />
        )}
      </Modal>
      <Modal
        ouvert={edition !== undefined}
        onFermer={() => setEdition(undefined)}
        titre={edition ? `Modifier ${edition.nom}` : "Ajouter un type de booster"}
        largeur={860}
      >
        {edition !== undefined && (
          <FormulaireType
            key={edition?.id ?? "nouveau"}
            type={edition}
            raretes={raretes}
            eligibles={eligibles}
            fermer={() => setEdition(undefined)}
          />
        )}
      </Modal>
      <Modal
        ouvert={suppression !== null}
        onFermer={() => {
          if (!retrait.enCours) setSuppression(null);
        }}
        titre="Retirer le booster"
        icone="alerte"
        actions={
          <>
            <Button
              variante="verre"
              taille="panel"
              disabled={retrait.enCours}
              onClick={() => setSuppression(null)}
            >
              Conserver
            </Button>
            <Button
              variante="danger"
              taille="panel"
              icone="corbeille"
              disabled={retrait.enCours}
              onClick={() => suppression && retrait.enregistrer(suppression.id)}
            >
              Retirer le booster
            </Button>
          </>
        }
      >
        <p className="m-0 leading-relaxed">
          « {suppression?.nom} » ne sera plus proposé sur le site. Les demandes et les codes déjà
          émis restent valables.
        </p>
        <MessageEtat etat={retrait.etat} />
      </Modal>
    </>
  );
}
