import { describe, expect, it } from "vitest";
import { budgetLabel, buildRounds, loginErrorMessage, nextSchoolDay, parseRoster, randomJoinCode, shareMessage } from "./santa-core";

describe("parseRoster", () => {
  it("retire numéros, puces, espaces et lignes vides", () => {
    const r = parseRoster("1. Kossi  AMEGAH\n2) Ama Dossou\n- Yao Mensah,\n\n  •  Afi   Koffi \n12 Komi Agbé");
    expect(r.names).toEqual(["Kossi AMEGAH", "Ama Dossou", "Yao Mensah", "Afi Koffi", "Komi Agbé"]);
  });
  it("signale les doublons (sans tenir compte de la casse) et ignore les lignes inutiles", () => {
    const r = parseRoster("Ama Dossou\nAMA DOSSOU\n7\nx\nKofi");
    expect(r.names).toEqual(["Ama Dossou", "Kofi"]);
    expect(r.duplicates).toEqual(["AMA DOSSOU"]);
    expect(r.ignored).toBe(2);
  });
  it("accepte aussi les colonnes d'un tableur (tabulation)", () => {
    expect(parseRoster("1\tAMEGAH\tKossi").names).toEqual(["AMEGAH Kossi"]);
  });
});

describe("calendrier", () => {
  it("le jour de remise saute le week-end (vendredi → lundi)", () => {
    expect(nextSchoolDay("2026-12-04")).toBe("2026-12-07"); // vendredi → lundi
    expect(nextSchoolDay("2026-12-02")).toBe("2026-12-03"); // mercredi → jeudi
    expect(nextSchoolDay("2026-12-07")).toBe("2026-12-08"); // lundi → mardi
  });
  it("génère lundi/mercredi/vendredi du 2 au 18 décembre 2026 + Noël", () => {
    const r = buildRounds({ start: "2026-12-02", end: "2026-12-18", weekdays: [1, 3, 5], time: "17:00", budget: 500, noel: { date: "2026-12-25", opensOn: "2026-12-18", time: "17:00" } });
    const weekly = r.filter((x) => x.kind === "semaine");
    expect(weekly.map((x) => x.opens_at.slice(0, 10))).toEqual(["2026-12-02", "2026-12-04", "2026-12-07", "2026-12-09", "2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18"]);
    expect(weekly.every((x) => x.budget_fcfa === 500)).toBe(true);
    expect(weekly[1]!.gift_on).toBe("2026-12-07");
    expect(weekly[0]!.label).toBe("Tirage du mercredi 2 décembre");
    expect(weekly[0]!.opens_at).toBe("2026-12-02T17:00:00+00:00");
    const noel = r[r.length - 1];
    expect(noel).toMatchObject({ kind: "noel", gift_on: "2026-12-25", budget_fcfa: null });
    expect(r).toHaveLength(9);
  });
  it("rien si les dates sont incohérentes", () => {
    expect(buildRounds({ start: "2026-12-10", end: "2026-12-01", weekdays: [1], time: "17:00", budget: 500 })).toEqual([]);
  });
});

describe("textes", () => {
  it("budget", () => {
    expect(budgetLabel(null)).toBe("Budget libre");
    expect(budgetLabel(500)).toMatch(/^500\sF max$/);
  });
  it("code de classe : 8 caractères hexadécimaux majuscules", () => {
    expect(randomJoinCode()).toMatch(/^[0-9A-F]{8}$/);
  });
  it("message WhatsApp : contient le lien et le code", () => {
    const m = shareMessage("L2 Info", "ABCD1234", "https://site.app");
    expect(m).toContain("https://site.app/santa");
    expect(m).toContain("ABCD1234");
    expect(m).toContain("L2 Info");
  });
  it("messages de connexion", () => {
    expect(loginErrorMessage({ ok: false, error: "pin", remaining: 2 })).toContain("2 essais");
    expect(loginErrorMessage({ ok: false, error: "pin", remaining: 1 })).toContain("1 essai.");
    expect(loginErrorMessage({ ok: false, error: "verrouille" })).toContain("Trop d'essais");
  });
});
