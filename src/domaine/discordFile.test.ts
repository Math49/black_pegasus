import { describe, expect, it } from "vitest";
import { lireReglagesStaff } from "./discord";
import {
  ATTENTE_ORIGINE_MS,
  deciderMaj,
  destinations,
  estCibleTest,
  finEnchereAAnnoncer,
  issueEnvoi,
  type ContexteDistribution,
} from "./discordFile";

const STAFF = "111111111111111111";
const SALON = "222222222222222222";
const TEST = "333333333333333333";

const ctx = (c: Partial<ContexteDistribution> = {}): ContexteDistribution => ({
  serveurStaffId: STAFF,
  salonTestId: TEST,
  staff: lireReglagesStaff({
    DEMANDE_BOOSTER: { actif: true, salonId: SALON, roleId: "444444444444444444" },
  }),
  abonnements: [],
  ...c,
});

const abonnement = (guildId: string, autre: object = {}) => ({
  guildId,
  salonId: `s${guildId}`,
  roleId: null,
  actif: true,
  pause: null,
  serveur: { bloque: false, retireLe: null },
  ...autre,
});

describe("destinations", () => {
  it("test : salon de test du serveur staff", () => {
    expect(estCibleTest("Test:PROMOTION")).toBe(true);
    expect(destinations("PROMOTION", "Test:PROMOTION", ctx())).toEqual([
      { guildId: STAFF, salonId: TEST, roleId: null },
    ]);
    expect(destinations("PROMOTION", "Test:PROMOTION", ctx({ salonTestId: null }))).toEqual([]);
  });

  it("staff : salon réglé du serveur staff, si actif", () => {
    expect(destinations("DEMANDE_BOOSTER", "DemandeBooster:1", ctx())).toEqual([
      { guildId: STAFF, salonId: SALON, roleId: "444444444444444444" },
    ]);
    expect(destinations("DEMANDE_LICENCE", "DemandeContact:1", ctx())).toEqual([]);
    expect(
      destinations("DEMANDE_BOOSTER", "DemandeBooster:1", ctx({ serveurStaffId: null })),
    ).toEqual([]);
    const sansRole = ctx({
      staff: lireReglagesStaff({ DEMANDE_BOOSTER: { actif: true, salonId: SALON, roleId: "" } }),
    });
    expect(destinations("DEMANDE_BOOSTER", "x", sansRole)[0]!.roleId).toBeNull();
  });

  it("abonnés : seulement les abonnements actifs de serveurs présents et non bloqués", () => {
    const d = destinations(
      "ENCHERE_OFFRE",
      "Enchere:1",
      ctx({
        abonnements: [
          abonnement("a", { roleId: "r" }),
          abonnement("b", { actif: false }),
          abonnement("c", { pause: "Salon introuvable" }),
          abonnement("d", { serveur: { bloque: true, retireLe: null } }),
          abonnement("e", { serveur: { bloque: false, retireLe: new Date() } }),
        ],
      }),
    );
    expect(d).toEqual([{ guildId: "a", salonId: "sa", roleId: "r" }]);
  });
});

describe("deciderMaj", () => {
  const origine = { guildId: STAFF, salonId: SALON, messageId: "m1", statut: "ENVOYE" as const };

  it("modifie le message envoyé", () => {
    expect(deciderMaj(origine, 0)).toEqual({
      action: "modifier",
      guildId: STAFF,
      salonId: SALON,
      messageId: "m1",
    });
  });

  it("attend un message encore en file, puis renonce", () => {
    const enFile = { ...origine, statut: "EN_ATTENTE" as const, messageId: null };
    expect(deciderMaj(enFile, 1000)).toEqual({ action: "attendre" });
    expect(deciderMaj({ ...enFile, statut: "ECHEC" }, 1000)).toEqual({ action: "attendre" });
    expect(deciderMaj(enFile, ATTENTE_ORIGINE_MS)).toEqual({ action: "ignorer" });
  });

  it("ignore sans origine ou origine abandonnée", () => {
    expect(deciderMaj(null, 0)).toEqual({ action: "ignorer" });
    expect(deciderMaj({ ...origine, statut: "ABANDONNE" }, 0)).toEqual({ action: "ignorer" });
  });
});

describe("issueEnvoi", () => {
  const maintenant = new Date("2026-12-08T12:00:00Z");
  const echec = (
    erreur: { code?: number | string; status?: number },
    tentatives = 1,
    abonnement = true,
  ) =>
    issueEnvoi({
      resultat: { erreur: { ...erreur, message: "boum" } },
      tentatives,
      maintenant,
      abonnement,
    });

  it("succès", () => {
    expect(
      issueEnvoi({ resultat: { messageId: "m" }, tentatives: 1, maintenant, abonnement: true }),
    ).toEqual({
      statut: "ENVOYE",
      messageId: "m",
    });
  });

  it("accès refusé : abandon et pause de l'abonnement (pas pour le staff)", () => {
    expect(echec({ code: 50013, status: 403 })).toEqual({
      statut: "ABANDONNE",
      erreur: "50013 : boum",
      pause: "Permission manquante dans le salon",
    });
    expect(echec({ code: 10003, status: 404 }, 1, false)).toMatchObject({ pause: null });
  });

  it("erreur définitive : abandon sans pause", () => {
    expect(echec({ code: 50035, status: 400 })).toEqual({
      statut: "ABANDONNE",
      erreur: "50035 : boum",
      pause: null,
    });
  });

  it("erreur temporaire : nouvel essai, puis abandon après 5 tentatives", () => {
    expect(echec({ status: 503 }, 2)).toEqual({
      statut: "ECHEC",
      erreur: "503 : boum",
      prochainEssai: new Date(maintenant.getTime() + 60_000),
    });
    expect(echec({}, 1)).toMatchObject({ statut: "ECHEC", erreur: "réseau : boum" });
    expect(echec({ status: 503 }, 5)).toMatchObject({ statut: "ABANDONNE", pause: null });
  });
});

it("fin d'enchère annoncée jusqu'à une heure de retard", () => {
  const fin = new Date("2026-12-08T12:00:00Z");
  expect(finEnchereAAnnoncer(fin, new Date("2026-12-08T12:59:00Z"))).toBe(true);
  expect(finEnchereAAnnoncer(fin, new Date("2026-12-08T13:01:00Z"))).toBe(false);
});
