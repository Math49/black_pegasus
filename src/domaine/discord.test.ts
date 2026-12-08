import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COULEURS } from "./boosters";
import {
  HEX_COULEURS,
  LIMITES,
  PERMISSIONS_BOT,
  TENTATIVES_MAX,
  TYPES,
  TYPES_ABONNES,
  TYPES_MESSAGE,
  TYPES_STAFF,
  TYPE_DE_GENRE,
  adresseAbsolue,
  classerErreur,
  construireMessage,
  couleurDiscord,
  couper,
  decouper,
  delaiNouvelEssaiMs,
  estTypeMessage,
  estTypeStaff,
  lienInvitation,
  lireReglagesStaff,
  motifPause,
  neutraliser,
  remplir,
  schemaAnnonce,
  schemaDonnees,
  schemaModele,
  schemaParametresDiscord,
  suiviContact,
  suiviDemandeBooster,
  suiviRemise,
  typeAvecImage,
  valeursBooster,
  valeursCarte,
  valeursDemandeBooster,
  valeursDemandeLicence,
  valeursEnchere,
  valeursOuvertureBooster,
  valeursPromotion,
  variablesDe,
  verifierAnnoncePrete,
  verifierModele,
  ESPACE_SANS_CHASSE,
  EXEMPLES,
  segmentsApercu,
  type Modele,
} from "./discord";

const BASE = "https://bp.example";
const ROLE = "123456789012345678";

const modele = (m: Partial<Modele> = {}): Modele => ({
  titre: "Nouvelle carte : {carte}",
  texte: "Prix {prix}",
  couleur: "violet",
  pied: "",
  libelleBouton: "Voir",
  avecImage: true,
  ...m,
});

describe("types de messages", () => {
  it("sépare staff et abonnés", () => {
    expect(TYPES).toHaveLength(10);
    expect(TYPES_STAFF).toEqual(["DEMANDE_BOOSTER", "OUVERTURE_BOOSTER", "DEMANDE_LICENCE"]);
    expect(TYPES_ABONNES).toHaveLength(7);
    expect(estTypeStaff("DEMANDE_LICENCE")).toBe(true);
    expect(estTypeStaff("PROMOTION")).toBe(false);
    expect(estTypeMessage("PROMOTION")).toBe(true);
    expect(estTypeMessage("AUTRE")).toBe(false);
    expect(typeAvecImage("DEMANDE_BOOSTER")).toBe(false);
    expect(typeAvecImage("NOUVELLES_CARTES")).toBe(true);
  });

  it("associe chaque genre d'annonce à un type abonné", () => {
    for (const t of Object.values(TYPE_DE_GENRE)) expect(TYPES_ABONNES).toContain(t);
  });
});

describe("gabarits", () => {
  it("liste et remplit les variables", () => {
    expect(variablesDe("{a} et {b_c} puis {a}")).toEqual(["a", "b_c"]);
    expect(remplir("{a}-{x}", { a: "1" })).toBe("1-");
  });

  it("refuse une variable inconnue du type", () => {
    expect(() => verifierModele("NOUVELLES_CARTES", modele())).not.toThrow();
    expect(() =>
      verifierModele("NOUVELLES_CARTES", modele({ pied: "{rarete} {telephone}" })),
    ).toThrow("{rarete}, {telephone}");
  });

  it("valide la forme d'un modèle", () => {
    expect(schemaModele.safeParse(modele()).success).toBe(true);
    expect(schemaModele.safeParse(modele({ couleur: "rouge" })).success).toBe(false);
    expect(schemaModele.safeParse(modele({ titre: " " })).success).toBe(false);
  });

  it("coupe les textes trop longs", () => {
    expect(couper("abc", 3)).toBe("abc");
    expect(couper("abcdef", 4)).toBe("abc…");
  });
});

describe("neutralisation", () => {
  it("échappe le markdown et désamorce les mentions", () => {
    expect(neutraliser("**gras** [lien](x)")).toBe("\\*\\*gras\\*\\* \\[lien\\]\\(x\\)");
    expect(neutraliser("@everyone")).toBe(`@${ESPACE_SANS_CHASSE}everyone`);
    expect(neutraliser("<@123>")).not.toContain("<@");
  });
});

describe("couleurs", () => {
  it("convertit les jetons en entiers", () => {
    expect(couleurDiscord("or")).toBe(0xe8c877);
    expect(couleurDiscord("inconnue")).toBe(0xe8c877);
    expect(couleurDiscord("violet")).toBe(0xb48cf0);
  });

  it("reste égal aux jetons des feuilles de style", () => {
    const css =
      readFileSync("docs/handoff/design/tokens.css", "utf8") +
      readFileSync("src/styles/tokens-complementaires.css", "utf8");
    const valeur = (nom: string): string => {
      const m = new RegExp(`${nom}:\\s*([^;]+);`).exec(css);
      const brute = m![1]!.trim();
      const ref = /^var\((--[\w-]+)\)$/.exec(brute);
      return ref ? valeur(ref[1]!) : brute;
    };
    for (const [cle, c] of Object.entries(COULEURS)) {
      const jeton = /var\((--[\w-]+)\)/.exec(c.jeton)![1]!;
      expect(valeur(jeton).toLowerCase()).toBe(
        HEX_COULEURS[cle as keyof typeof HEX_COULEURS].toLowerCase(),
      );
    }
  });
});

describe("adresses", () => {
  it("rend absolus les chemins du site", () => {
    expect(adresseAbsolue("/cards", `${BASE}/`)).toBe(`${BASE}/cards`);
    expect(adresseAbsolue("https://x.y/z", BASE)).toBe("https://x.y/z");
    expect(adresseAbsolue("javascript:alert(1)", BASE)).toBeUndefined();
    expect(adresseAbsolue(undefined, BASE)).toBeUndefined();
  });
});

describe("construireMessage", () => {
  const carte = valeursCarte({
    id: "c1",
    nom: "Dragon *doré*",
    categorie: "Mythes",
    prix: 28000,
    stock: 3,
    avecPhoto: true,
  });

  it("produit une fiche par élément, avec image, lien et bouton", () => {
    const m = construireMessage({
      type: "NOUVELLES_CARTES",
      modele: modele({ pied: "Black Pégasus Cards" }),
      donnees: { elements: [carte] },
      baseUrl: BASE,
      roleId: ROLE,
    });
    expect(m.content).toBe(`<@&${ROLE}>`);
    expect(m.allowed_mentions).toEqual({ parse: [], roles: [ROLE] });
    const f = m.embeds[0]!;
    expect(f.title).toBe("Nouvelle carte : Dragon \\*doré\\*");
    expect(f.description).toBe("Prix $28 000");
    expect(f.color).toBe(0xb48cf0);
    expect(f.image).toEqual({ url: `${BASE}/api/cartes/c1/photo` });
    const lienCarte = `${BASE}/cards?q=Dragon+*dor%C3%A9*#catalogue`;
    expect(f.url).toBe(lienCarte);
    expect(f.footer).toEqual({ text: "Black Pégasus Cards" });
    expect(m.components[0]!.components[0]).toEqual({
      type: 2,
      style: 5,
      label: "Voir",
      url: lienCarte,
    });
  });

  it("donne une adresse distincte à chaque fiche (Discord fusionne les adresses identiques)", () => {
    const autre = valeursCarte({
      ...carte,
      id: "c2",
      nom: "Kraken",
      categorie: "Mer",
      prix: 1,
      stock: 1,
      avecPhoto: false,
    });
    const homonyme = valeursCarte({
      id: "c3",
      nom: "Kraken",
      categorie: "Mer",
      prix: 2,
      stock: 1,
      avecPhoto: false,
    });
    const m = construireMessage({
      type: "NOUVELLES_CARTES",
      modele: modele({ libelleBouton: "Voir" }),
      donnees: { elements: [carte, autre, homonyme] },
      baseUrl: BASE,
    });
    const urls = m.embeds.map((f) => f.url);
    expect(new Set(urls).size).toBe(3);
    expect(urls[1]).toBe(`${BASE}/cards?q=Kraken#catalogue`);
    expect(urls[2]).toBe(`${BASE}/cards?q=Kraken&fiche=3#catalogue`);
    // Plusieurs cartes : le bouton mène au catalogue entier.
    expect(m.components[0]!.components[0]!.url).toBe(`${BASE}/cards`);

    const boosters = construireMessage({
      type: "NOUVEAUX_BOOSTERS",
      modele: modele({ libelleBouton: "Voir" }),
      donnees: {
        elements: ["A", "B"].map((nom) =>
          valeursBooster({ nom, description: "", prix: 10, illustration: null }),
        ),
      },
      baseUrl: BASE,
    });
    expect(boosters.embeds.map((f) => f.url)).toEqual([
      `${BASE}/cards/boosters`,
      `${BASE}/cards/boosters?fiche=2`,
    ]);
  });

  it("n'autorise aucune mention sans rôle valide, garde l'introduction", () => {
    const m = construireMessage({
      type: "NOUVELLES_CARTES",
      modele: modele({ libelleBouton: "", avecImage: false }),
      donnees: { intro: " Arrivage ! ", elements: [carte] },
      baseUrl: BASE,
      roleId: "pas-un-role",
    });
    expect(m.content).toBe("Arrivage !");
    expect(m.allowed_mentions.roles).toEqual([]);
    expect(m.components).toEqual([]);
    expect(m.embeds[0]!.image).toBeUndefined();
  });

  it("omet le contenu, le texte et le pied vides ; titre de secours", () => {
    const m = construireMessage({
      type: "DEMANDE_BOOSTER",
      modele: modele({ titre: "{inconnue}", texte: "", libelleBouton: "Ouvrir" }),
      donnees: { elements: [{}] },
      baseUrl: BASE,
    });
    expect(m.content).toBeUndefined();
    expect(m.embeds[0]).toEqual({ title: "—", color: 0xb48cf0 });
    expect(m.components).toEqual([]);
  });

  it("ajoute le suivi d'une mise à jour", () => {
    const m = construireMessage({
      type: "DEMANDE_BOOSTER",
      modele: modele({ titre: "Demande {booster}", texte: "{lien_panel}" }),
      donnees: {
        elements: [
          valeursDemandeBooster({
            id: "d",
            prenom: "Ana",
            nom: "Lee",
            telephone: "555-0100",
            typeNom: "Éclat",
            quantite: 2,
            montant: 10000,
          }),
        ],
        suivi: suiviDemandeBooster("VALIDEE", "Max", "BPB-2026-0001"),
      },
      baseUrl: BASE,
    });
    expect(m.embeds[0]!.description).toBe(`${BASE}/admin/cards/boosters`);
    expect(m.embeds[0]!.fields).toEqual([
      { name: "Suivi", value: "✅ Validée par Max · BPB-2026-0001" },
    ]);
  });

  it("limite à 10 fiches et 6 000 caractères au total", () => {
    const long = "x".repeat(3000);
    const m = construireMessage({
      type: "PROMOTION",
      modele: modele({ titre: "{titre}", texte: "{texte}" }),
      donnees: {
        elements: Array.from({ length: 12 }, () =>
          valeursPromotion({
            titre: "T",
            texte: long,
            image: null,
            lien: null,
            libelleBouton: null,
          }),
        ),
      },
      baseUrl: BASE,
    });
    expect(m.embeds).toHaveLength(LIMITES.fichesParMessage);
    const total = m.embeds.reduce((t, f) => t + f.title.length + (f.description?.length ?? 0), 0);
    expect(total).toBeLessThanOrEqual(LIMITES.totalFiche);
  });

  it("utilise le libellé de bouton propre à une promotion", () => {
    const m = construireMessage({
      type: "PROMOTION",
      modele: modele({ titre: "{titre}", texte: "{texte}", libelleBouton: "Modèle" }),
      donnees: {
        elements: [
          valeursPromotion({
            titre: "Soldes",
            texte: "**-20 %**",
            image: "annonces/a.webp",
            lien: "/cards",
            libelleBouton: "J'en profite",
          }),
        ],
      },
      baseUrl: BASE,
    });
    expect(m.embeds[0]!.description).toBe("**-20 %**");
    expect(m.embeds[0]!.image).toEqual({ url: `${BASE}/api/fichiers/annonces/a.webp` });
    expect(m.components[0]!.components[0]!.label).toBe("J'en profite");
  });
});

describe("valeurs des événements", () => {
  it("ouverture : carte, rareté et photo", () => {
    const e = valeursOuvertureBooster({
      numero: null,
      prenom: "A",
      nom: "B",
      typeNom: "Éclat",
      carteNom: "Dragon",
      rareteNom: "Rare",
      carteId: "c1",
    });
    expect(e).toMatchObject({
      numero: "",
      carte: "Dragon",
      rarete: "Rare",
      _image: "/api/cartes/c1/photo",
    });
    expect(
      valeursOuvertureBooster({
        ...e,
        numero: "BPB-1",
        typeNom: "",
        carteNom: "",
        rareteNom: "",
        prenom: "",
        nom: "",
        carteId: "c",
      }).numero,
    ).toBe("BPB-1");
  });

  it("licence : permis absent signalé", () => {
    const base = { nomRp: "Jo", telephone: "555-0100", message: "Bonjour", domaine: null };
    expect(valeursDemandeLicence({ ...base, permis: null }).permis).toBe("Aucun permis précisé");
    expect(valeursDemandeLicence({ ...base, permis: "Avion", domaine: "Air" })).toMatchObject({
      permis: "Avion",
      domaine: "Air",
    });
  });

  it("carte sans photo, booster avec ou sans visuel", () => {
    expect(
      valeursCarte({ id: "c", nom: "n", categorie: "c", prix: 1, stock: 0, avecPhoto: false }),
    ).not.toHaveProperty("_image");
    expect(
      valeursBooster({ nom: "B", description: "d", prix: 5, illustration: "photos/b.webp" })._image,
    ).toBe("/api/fichiers/photos/b.webp");
    expect(
      valeursBooster({ nom: "B", description: "d", prix: 5, illustration: null }),
    ).not.toHaveProperty("_image");
    expect(
      valeursPromotion({ titre: "t", texte: "x", image: null, lien: null, libelleBouton: null }),
    ).toEqual({
      titre: "t",
      texte: "x",
      _bouton: "",
    });
  });

  it("enchères : montants, fin horodatée et absence d'offre", () => {
    const fin = new Date("2026-12-08T20:00:00Z");
    const ouverte = valeursEnchere({
      id: "e1",
      carteId: "c1",
      carteNom: "Dragon",
      avecPhoto: true,
      montantDepart: 1000,
      pas: 100,
      fin,
    });
    expect(ouverte.fin).toBe(`<t:${fin.getTime() / 1000}:f> (<t:${fin.getTime() / 1000}:R>)`);
    expect(ouverte).toMatchObject({
      montant_depart: "$1 000",
      pas: "$100",
      lien: "/cards/encheres/e1",
    });
    expect(ouverte).not.toHaveProperty("montant");
    expect(
      valeursEnchere({ id: "e", carteId: "c", carteNom: "D", avecPhoto: false, montant: null })
        .montant,
    ).toBe("aucune offre");
    expect(
      valeursEnchere({ id: "e", carteId: "c", carteNom: "D", avecPhoto: false, montant: 2500 })
        .montant,
    ).toBe("$2 500");
  });

  it("suivis", () => {
    expect(suiviDemandeBooster("REFUSEE", "Max")).toBe("❌ Refusée par Max");
    expect(suiviDemandeBooster("VALIDEE", "Max")).toBe("✅ Validée par Max");
    expect(suiviRemise("Max")).toContain("remise");
    expect(suiviContact("Max")).toContain("Traitée");
  });
});

describe("découpage et données", () => {
  it("découpe par 10", () => {
    expect(decouper(Array.from({ length: 23 }, (_, i) => i)).map((p) => p.length)).toEqual([
      10, 10, 3,
    ]);
    expect(decouper([], 10)).toEqual([]);
  });

  it("valide les données d'un événement", () => {
    expect(schemaDonnees.safeParse({ elements: [{ a: "b" }] }).success).toBe(true);
    expect(schemaDonnees.safeParse({ elements: [{ a: 1 }] }).success).toBe(false);
  });
});

describe("réglages", () => {
  it("complète les réglages staff absents ou invalides", () => {
    const r = lireReglagesStaff({
      DEMANDE_BOOSTER: { actif: true, salonId: ROLE, roleId: "" },
      DEMANDE_LICENCE: "x",
    });
    expect(r.DEMANDE_BOOSTER.actif).toBe(true);
    expect(r.DEMANDE_LICENCE).toEqual({ actif: false, salonId: "", roleId: "" });
    expect(lireReglagesStaff(null).OUVERTURE_BOOSTER.actif).toBe(false);
  });

  it("exige un salon et le serveur staff pour un message actif", () => {
    const base = { actif: true, statutBot: "", serveurStaffId: ROLE, salonTestId: "" };
    const ok = { DEMANDE_BOOSTER: { actif: true, salonId: ROLE, roleId: "" } };
    expect(schemaParametresDiscord.safeParse({ ...base, staff: ok }).success).toBe(true);
    const sansSalon = schemaParametresDiscord.safeParse({
      ...base,
      staff: { DEMANDE_BOOSTER: { actif: true, salonId: "", roleId: "" } },
    });
    expect(sansSalon.error?.issues[0]?.message).toBe("Salon requis pour « Demande de boosters ».");
    const sansServeur = schemaParametresDiscord.safeParse({
      ...base,
      serveurStaffId: "",
      staff: ok,
    });
    expect(sansServeur.error?.issues[0]?.message).toContain("Serveur staff");
    expect(
      schemaParametresDiscord.safeParse({
        ...base,
        staff: { AUTRE: { actif: true, salonId: "", roleId: "" } },
      }).error?.issues[0]?.message,
    ).toContain("« AUTRE »");
    expect(
      schemaParametresDiscord.safeParse({ ...base, serveurStaffId: "12", staff: {} }).success,
    ).toBe(false);
  });
});

describe("invitation", () => {
  it("construit le lien avec les permissions minimales", () => {
    expect(PERMISSIONS_BOT).toBe(52224);
    const lien = lienInvitation(ROLE)!;
    expect(lien).toContain(`client_id=${ROLE}`);
    expect(lien).toContain("permissions=52224");
    expect(lien).toContain("scope=bot+applications.commands");
    expect(lienInvitation("")).toBeNull();
  });
});

describe("erreurs", () => {
  it("classe les erreurs Discord", () => {
    expect(classerErreur({ code: 50013, status: 403 })).toBe("ACCES");
    expect(classerErreur({ code: 10003, status: 404 })).toBe("ACCES");
    expect(classerErreur({ status: 429 })).toBe("TEMPORAIRE");
    expect(classerErreur({ status: 502 })).toBe("TEMPORAIRE");
    expect(classerErreur({ code: 50035, status: 400 })).toBe("DEFINITIVE");
    expect(classerErreur({ code: "ECONNRESET" })).toBe("TEMPORAIRE");
    expect(motifPause(50013)).toBe("Permission manquante dans le salon");
    expect(motifPause(1)).toBe("Salon inaccessible");
    expect(motifPause(undefined)).toBe("Salon inaccessible");
  });

  it("espace les nouvelles tentatives", () => {
    expect(TENTATIVES_MAX).toBe(5);
    expect(delaiNouvelEssaiMs(0)).toBe(30_000);
    expect(delaiNouvelEssaiMs(1)).toBe(30_000);
    expect(delaiNouvelEssaiMs(3)).toBe(120_000);
    expect(delaiNouvelEssaiMs(20)).toBe(30 * 60_000);
  });
});

describe("annonces", () => {
  const base = {
    genre: "CARTES" as const,
    titre: "",
    texte: "",
    lien: "",
    libelleBouton: "",
    carteIds: ["c1"],
    typeBoosterIds: [],
  };

  it("valide la saisie", () => {
    expect(schemaAnnonce.safeParse(base).success).toBe(true);
    expect(schemaAnnonce.safeParse({ ...base, genre: "PROMOTION" }).success).toBe(false);
    expect(schemaAnnonce.safeParse({ ...base, libelleBouton: "Voir" }).success).toBe(false);
    expect(schemaAnnonce.safeParse({ ...base, lien: "javascript:x" }).success).toBe(false);
    expect(
      schemaAnnonce.safeParse({ ...base, lien: "/cards", libelleBouton: "Voir" }).success,
    ).toBe(true);
    expect(
      schemaAnnonce.safeParse({ ...base, genre: "PROMOTION", titre: "T", texte: "x".repeat(4097) })
        .success,
    ).toBe(false);
    expect(schemaAnnonce.safeParse({ ...base, texte: "x".repeat(1990) }).success).toBe(false);
    expect(
      schemaAnnonce.safeParse({ ...base, genre: "PROMOTION", titre: "T", texte: "x".repeat(3000) })
        .success,
    ).toBe(true);
  });

  it("exige un contenu avant l'envoi", () => {
    expect(() => verifierAnnoncePrete(base)).not.toThrow();
    expect(() => verifierAnnoncePrete({ ...base, carteIds: [] })).toThrow("au moins un");
    expect(() => verifierAnnoncePrete({ ...base, genre: "BOOSTERS" })).toThrow("au moins un");
    expect(() => verifierAnnoncePrete({ ...base, genre: "PROMOTION" })).toThrow("Titre requis");
    expect(() => verifierAnnoncePrete({ ...base, genre: "PROMOTION", titre: "T" })).not.toThrow();
  });
});

it("chaque type déclare au moins une variable", () => {
  for (const t of TYPES) expect(TYPES_MESSAGE[t].variables.length).toBeGreaterThan(0);
});

describe("exemples et aperçu", () => {
  it("fournit un exemple conforme à chaque modèle de départ", () => {
    for (const t of TYPES) {
      const m = construireMessage({
        type: t,
        modele: modele({ titre: "{carte}", texte: "", libelleBouton: "" }),
        donnees: { elements: [EXEMPLES[t]] },
        baseUrl: BASE,
      });
      expect(m.embeds).toHaveLength(1);
    }
  });

  it("découpe le markdown en segments", () => {
    expect(segmentsApercu(`a **b** *c* \\*d\\* @${ESPACE_SANS_CHASSE}e`)).toEqual([
      { texte: "a " },
      { texte: "b", gras: true },
      { texte: " " },
      { texte: "c", italique: true },
      { texte: " *d* @e" },
    ]);
    const [date, , relatif] = segmentsApercu("<t:1765569600:f> (<t:1765569600:R>)", "UTC");
    expect(date).toEqual({ texte: "12 décembre 2025 à 20:00", date: true });
    expect(relatif).toEqual({ texte: "dans quelques jours", date: true });
    expect(segmentsApercu("**\\*x\\***")).toEqual([{ texte: "*x*", gras: true }]);
    expect(segmentsApercu("")).toEqual([]);
  });
});
