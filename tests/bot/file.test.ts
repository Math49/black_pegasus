import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MessageDiscord } from "@/domaine/discord";
import { creerBase } from "@/bot/base";
import { annoncerFinsEncheres } from "@/bot/encheres";
import { distribuer, envoyer, purger, type PorteDiscord } from "@/bot/file";
import {
  enregistrerServeur,
  retirerServeur,
  serveursBloques,
  synchroniserServeurs,
} from "@/bot/serveurs";

// Service bot : file d'envoi sur la base de développement, avec un faux Discord (phase D-3).
// Les lignes créées portent le préfixe « t-bot- » et sont retirées à la fin ; les réglages
// du bot sont restaurés.

const base = creerBase();
const STAFF = "900000000000000001";
const SALON_STAFF = "900000000000000002";
const SALON_TEST = "900000000000000003";
const A = "900000000000000010";
const B = "900000000000000020";
const C = "900000000000000030";
const BASE_URL = "https://bp.example";

let reglages: Awaited<ReturnType<typeof base.parametresDiscord.findUnique>> = null;
let etrangers: string[] = [];

type Appel = {
  action: "envoyer" | "modifier";
  guildId: string;
  salonId: string;
  messageId?: string;
  message: MessageDiscord;
};

function fauxDiscord(
  erreurs: Record<string, { code?: number; status?: number; message: string }> = {},
) {
  const appels: Appel[] = [];
  let n = 0;
  const porte: PorteDiscord = {
    async envoyer(guildId, salonId, message) {
      appels.push({ action: "envoyer", guildId, salonId, message });
      if (erreurs[salonId]) throw erreurs[salonId];
      return `msg-${++n}`;
    },
    async modifier(guildId, salonId, messageId, message) {
      appels.push({ action: "modifier", guildId, salonId, messageId, message });
    },
  };
  return { porte, appels };
}

async function nettoyer() {
  await base.evenementDiscord.deleteMany({ where: { cible: { startsWith: "t-bot-" } } });
  await base.evenementDiscord.deleteMany({
    where: { cible: { startsWith: "Test:" }, creeLe: { gte: new Date(Date.now() - 3600_000) } },
  });
  await base.serveurDiscord.deleteMany({ where: { guildId: { startsWith: "9000000000000000" } } });
}

/** Vide la file existante (données saisies à la main) pour isoler l'essai. */
async function evenementsEtrangers() {
  return base.evenementDiscord.findMany({
    where: { distribueLe: null, NOT: { cible: { startsWith: "t-bot-" } } },
    select: { id: true },
  });
}

beforeAll(async () => {
  reglages = await base.parametresDiscord.findUnique({ where: { id: 1 } });
  await nettoyer();
  // Les événements en attente d'autres origines sont marqués distribués pendant l'essai.
  etrangers = (await evenementsEtrangers()).map((e) => e.id);
  await base.evenementDiscord.updateMany({
    where: { id: { in: etrangers } },
    data: { distribueLe: new Date() },
  });
  await base.parametresDiscord.upsert({
    where: { id: 1 },
    create: { id: 1 },
    update: {},
  });
  await base.parametresDiscord.update({
    where: { id: 1 },
    data: {
      actif: true,
      serveurStaffId: STAFF,
      salonTestId: SALON_TEST,
      staff: { DEMANDE_BOOSTER: { actif: true, salonId: SALON_STAFF, roleId: "" } },
    },
  });
  const maintenant = new Date();
  for (const [guildId, bloque] of [
    [A, false],
    [B, true],
    [C, false],
  ] as const)
    await base.serveurDiscord.create({
      data: { guildId, nom: `Serveur ${guildId}`, ajouteLe: maintenant, bloque },
    });
  await base.abonnementServeur.createMany({
    data: [
      { guildId: A, type: "ENCHERE_OFFRE", salonId: `${A}1`, roleId: "900000000000000099" },
      { guildId: B, type: "ENCHERE_OFFRE", salonId: `${B}1` },
      { guildId: C, type: "ENCHERE_OFFRE", salonId: `${C}1` },
    ],
  });
});

afterAll(async () => {
  await nettoyer();
  await base.evenementDiscord.updateMany({
    where: { id: { in: etrangers } },
    data: { distribueLe: null },
  });
  if (reglages) {
    const { id, ...r } = reglages;
    await base.parametresDiscord.update({ where: { id }, data: { ...r, staff: r.staff ?? {} } });
  }
  await base.$disconnect();
});

beforeEach(async () => {
  await base.evenementDiscord.deleteMany({ where: { cible: { startsWith: "t-bot-" } } });
});

const evenement = (
  type: "DEMANDE_BOOSTER" | "ENCHERE_OFFRE" | "PROMOTION",
  cible: string,
  autre = {},
) =>
  base.evenementDiscord.create({
    data: {
      type,
      cible,
      donnees: {
        elements: [
          {
            carte: "Dragon",
            montant: "$1 000",
            prenom: "Ada",
            nom: "L",
            booster: "Éclat",
            quantite: "1",
            telephone: "555-0100",
            _lien: "/cards",
          },
        ],
      },
      ...autre,
    },
  });

const envoisDe = (evenementId: string) =>
  base.envoiDiscord.findMany({ where: { evenementId }, orderBy: { guildId: "asc" } });

describe("distribution", () => {
  it("staff : un envoi vers le salon réglé ; abonnés : serveurs actifs seulement", async () => {
    const staff = await evenement("DEMANDE_BOOSTER", "t-bot-demande");
    const offre = await evenement("ENCHERE_OFFRE", "t-bot-offre");
    expect(await distribuer(base)).toBe(2);
    expect((await envoisDe(staff.id)).map((e) => [e.guildId, e.salonId])).toEqual([
      [STAFF, SALON_STAFF],
    ]);
    // B est bloqué ; C reçoit.
    expect((await envoisDe(offre.id)).map((e) => e.guildId)).toEqual([A, C]);
    expect(
      (await base.evenementDiscord.findUniqueOrThrow({ where: { id: offre.id } })).distribueLe,
    ).not.toBeNull();
  });

  it("deux instances en parallèle ne distribuent qu'une fois", async () => {
    const e = await evenement("ENCHERE_OFFRE", "t-bot-parallele");
    await Promise.all([distribuer(base), distribuer(base), distribuer(base)]);
    expect(await envoisDe(e.id)).toHaveLength(2);
  });
});

describe("envoi", () => {
  it("envoie, met en pause un salon inaccessible et mentionne le rôle de l'abonnement", async () => {
    const e = await evenement("ENCHERE_OFFRE", "t-bot-envoi");
    await distribuer(base);
    const { porte, appels } = fauxDiscord({
      [`${C}1`]: { code: 50013, status: 403, message: "Missing Permissions" },
    });
    await envoyer(base, porte, BASE_URL);
    const envois = await envoisDe(e.id);
    expect(envois.map((x) => x.statut)).toEqual(["ENVOYE", "ABANDONNE"]);
    expect(envois[0]!.messageId).toMatch(/^msg-/);
    const versA = appels.find((a) => a.guildId === A)!;
    expect(versA.message.content).toBe("<@&900000000000000099>");
    expect(versA.message.allowed_mentions.roles).toEqual(["900000000000000099"]);
    expect(versA.message.components[0]!.components[0]!.url).toBe(`${BASE_URL}/cards`);
    const c = await base.abonnementServeur.findUniqueOrThrow({
      where: { guildId_type: { guildId: C, type: "ENCHERE_OFFRE" } },
    });
    expect(c.pause).toBe("Permission manquante dans le salon");
    // L'abonnement en pause ne reçoit plus rien.
    const suivant = await evenement("ENCHERE_OFFRE", "t-bot-apres-pause");
    await distribuer(base);
    expect((await envoisDe(suivant.id)).map((x) => x.guildId)).toEqual([A]);
    await base.abonnementServeur.update({
      where: { guildId_type: { guildId: C, type: "ENCHERE_OFFRE" } },
      data: { pause: null },
    });
  });

  it("erreur temporaire : nouvel essai différé", async () => {
    const e = await evenement("DEMANDE_BOOSTER", "t-bot-temporaire");
    await distribuer(base);
    const { porte } = fauxDiscord({
      [SALON_STAFF]: { status: 503, message: "Service Unavailable" },
    });
    const t0 = new Date();
    await envoyer(base, porte, BASE_URL, () => t0);
    const [envoi] = await envoisDe(e.id);
    expect(envoi).toMatchObject({ statut: "ECHEC", tentatives: 1 });
    expect(envoi!.prochainEssai.getTime()).toBe(t0.getTime() + 30_000);
    // Pas de nouvel essai avant l'échéance.
    const second = fauxDiscord();
    await envoyer(base, second.porte, BASE_URL, () => t0);
    expect(second.appels).toHaveLength(0);
    await envoyer(base, second.porte, BASE_URL, () => new Date(t0.getTime() + 31_000));
    expect((await envoisDe(e.id))[0]).toMatchObject({ statut: "ENVOYE", tentatives: 2 });
  });

  it("mise à jour : modifie le message d'origine avec le suivi", async () => {
    await evenement("DEMANDE_BOOSTER", "t-bot-maj");
    await distribuer(base);
    const premier = fauxDiscord();
    await envoyer(base, premier.porte, BASE_URL);
    const maj = await base.evenementDiscord.create({
      data: {
        type: "DEMANDE_BOOSTER",
        cible: "t-bot-maj",
        maj: true,
        donnees: { elements: [], suivi: "✅ Validée par Max" },
      },
    });
    await distribuer(base);
    const second = fauxDiscord();
    await envoyer(base, second.porte, BASE_URL);
    expect(second.appels).toHaveLength(1);
    expect(second.appels[0]).toMatchObject({
      action: "modifier",
      salonId: SALON_STAFF,
      messageId: "msg-1",
    });
    expect(second.appels[0]!.message.embeds[0]!.fields).toEqual([
      { name: "Suivi", value: "✅ Validée par Max" },
    ]);
    expect((await envoisDe(maj.id))[0]!.statut).toBe("ENVOYE");
  });

  it("mise à jour avant l'envoi d'origine : attend", async () => {
    await evenement("DEMANDE_BOOSTER", "t-bot-attente");
    await distribuer(base);
    const maj = await base.evenementDiscord.create({
      data: {
        type: "DEMANDE_BOOSTER",
        cible: "t-bot-attente",
        maj: true,
        donnees: { elements: [], suivi: "x" },
      },
    });
    await distribuer(base);
    expect(
      (await base.evenementDiscord.findUniqueOrThrow({ where: { id: maj.id } })).distribueLe,
    ).toBeNull();
    await envoyer(base, fauxDiscord().porte, BASE_URL);
    await distribuer(base);
    expect(await envoisDe(maj.id)).toHaveLength(1);
  });

  it("le serveur staff modifié depuis la mise en file : abandon", async () => {
    const e = await evenement("DEMANDE_BOOSTER", "t-bot-staff-change");
    await distribuer(base);
    await base.parametresDiscord.update({ where: { id: 1 }, data: { serveurStaffId: A } });
    const { appels, porte } = fauxDiscord();
    await envoyer(base, porte, BASE_URL);
    await base.parametresDiscord.update({ where: { id: 1 }, data: { serveurStaffId: STAFF } });
    expect(appels).toHaveLength(0);
    expect((await envoisDe(e.id))[0]).toMatchObject({ statut: "ABANDONNE" });
  });

  it("purge des événements anciens", async () => {
    const vieux = await evenement("PROMOTION", "t-bot-vieux", {
      creeLe: new Date(Date.now() - 100 * 24 * 3600_000),
    });
    await purger(base, 90);
    expect(await base.evenementDiscord.findUnique({ where: { id: vieux.id } })).toBeNull();
  });
});

describe("serveurs", () => {
  it("arrivée, retour après départ, blocage, synchronisation", async () => {
    const D = "900000000000000040";
    expect(await enregistrerServeur(base, { guildId: D, nom: "D", icone: null, membres: 5 })).toBe(
      "nouveau",
    );
    expect(await enregistrerServeur(base, { guildId: D, nom: "D2", icone: null, membres: 6 })).toBe(
      "connu",
    );
    await retirerServeur(base, D);
    expect(await enregistrerServeur(base, { guildId: D, nom: "D", icone: null, membres: 6 })).toBe(
      "nouveau",
    );
    expect(await enregistrerServeur(base, { guildId: B, nom: "B", icone: null, membres: 1 })).toBe(
      "bloque",
    );
    expect(await serveursBloques(base, [A, B, D])).toEqual([B]);
    const aQuitter = await synchroniserServeurs(base, [
      { guildId: B, nom: "B", icone: null, membres: 1 },
      { guildId: D, nom: "D", icone: null, membres: 6 },
    ]);
    expect(aQuitter).toEqual([B]);
    // A n'est plus présent : marqué retiré, il ne reçoit plus rien.
    expect(
      (await base.serveurDiscord.findUniqueOrThrow({ where: { guildId: A } })).retireLe,
    ).not.toBeNull();
    await base.serveurDiscord.update({ where: { guildId: A }, data: { retireLe: null } });
  });
});

describe("fins d'enchères", () => {
  it("annonce une seule fois une enchère échue, avec la meilleure offre", async () => {
    const carte = await base.carte.findFirstOrThrow({ where: { supprimeLe: null, visible: true } });
    const compte = await base.compte.findFirstOrThrow();
    const maintenant = new Date();
    const e = await base.enchere.create({
      data: {
        carteId: carte.id,
        montantDepart: 100,
        pasMinimum: 10,
        dureeHeures: 1,
        tempsAdditionnelMin: 0,
        debut: new Date(maintenant.getTime() - 3600_000),
        finPrevue: new Date(maintenant.getTime() - 60_000),
        creeParId: compte.id,
        offres: { create: [{ montant: 150, nom: "X", telephone: "555-0100", date: maintenant }] },
      },
    });
    try {
      await Promise.all([
        annoncerFinsEncheres(base, maintenant),
        annoncerFinsEncheres(base, maintenant),
      ]);
      const evts = await base.evenementDiscord.findMany({ where: { cible: `Enchere:${e.id}` } });
      expect(evts).toHaveLength(1);
      expect(evts[0]!.type).toBe("ENCHERE_TERMINEE");
      expect((evts[0]!.donnees as { elements: { montant: string }[] }).elements[0]!.montant).toBe(
        "$150",
      );
    } finally {
      await base.evenementDiscord.deleteMany({ where: { cible: `Enchere:${e.id}` } });
      await base.enchere.delete({ where: { id: e.id } });
    }
  });
});
