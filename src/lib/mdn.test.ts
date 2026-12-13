import { describe, expect, it } from "vitest";
import {
  adminHintStates,
  canRunDraw,
  clockOffsetMs,
  completeParticipants,
  countdownTo,
  descriptionContainsName,
  findNameInDescription,
  fitWithin,
  formatCountdown,
  formatLomeLong,
  fromLomeInput,
  isSingleCycle,
  isValidPin,
  loginErrorMessage,
  mdnPhase,
  normalizeText,
  photoPathFor,
  playerHintStates,
  progressSegments,
  toLomeInput,
  validateHintsUpdate,
  validateRegistration,
  whoFindsWhom,
} from "./mdn";

const CLOSES = "2026-12-16T22:00:00Z";
const settings = (
  over: Partial<{
    registration_opens_at: string;
    registration_closes_at: string;
    draw_done_at: string | null;
  }> = {},
) => ({
  registration_opens_at: "2026-12-13T00:00:00Z",
  registration_closes_at: CLOSES,
  draw_done_at: null,
  ...over,
});

describe("phase des inscriptions", () => {
  it("ouvert entre l'ouverture et la clôture", () => {
    expect(mdnPhase(settings(), new Date("2026-12-13T22:10:00Z"))).toBe("ouvert");
    expect(mdnPhase(settings(), new Date("2026-12-16T21:59:59Z"))).toBe("ouvert");
  });
  it("fermé à 22h00 pile et après la clôture", () => {
    expect(mdnPhase(settings(), new Date("2026-12-16T22:00:00Z"))).toBe("ferme");
    expect(mdnPhase(settings(), new Date("2026-12-17T08:00:00Z"))).toBe("ferme");
  });
  it("fermé avant l'ouverture", () => {
    expect(mdnPhase(settings(), new Date("2026-12-12T23:59:59Z"))).toBe("ferme");
  });
  it("tirage fait l'emporte sur tout, même si la clôture n'est pas passée", () => {
    expect(
      mdnPhase(
        settings({ draw_done_at: "2026-12-14T10:00:00Z" }),
        new Date("2026-12-14T11:00:00Z"),
      ),
    ).toBe("tirage_fait");
  });
});

describe("compte à rebours", () => {
  it("décompose jours, heures, minutes, secondes", () => {
    const c = countdownTo(CLOSES, new Date("2026-12-13T22:10:00Z")); // 2 j 23 h 50 min
    expect(c).toMatchObject({ done: false, days: 2, hours: 23, minutes: 50, seconds: 0 });
    expect(formatCountdown(c)).toBe("2 j 23 h 50 min 00 s");
  });
  it("sans jour quand il n'en reste plus", () => {
    const c = countdownTo(CLOSES, new Date("2026-12-16T20:56:51Z"));
    expect(formatCountdown(c)).toBe("01 h 03 min 09 s");
  });
  it("terminé à l'heure pile et après", () => {
    expect(countdownTo(CLOSES, new Date(CLOSES)).done).toBe(true);
    expect(formatCountdown(countdownTo(CLOSES, new Date("2026-12-17T00:00:00Z")))).toBe("Terminé");
  });
  it("tient compte de l'écart entre l'horloge du serveur et celle de l'appareil", () => {
    const device = new Date("2026-12-13T22:00:00Z");
    expect(clockOffsetMs("2026-12-13T22:05:00Z", device)).toBe(5 * 60 * 1000);
    expect(clockOffsetMs("pas une date", device)).toBe(0);
  });
});

describe("le nom ne doit pas apparaître dans la description", () => {
  it("détecte un mot du nom, sans casse", () => {
    expect(findNameInDescription("Kofi Mensah", "Je m'appelle KOFI et je joue au foot")).toBe(
      "kofi",
    );
    expect(
      descriptionContainsName("Kofi Mensah", "Fan de basket, ma famille s'appelle Mensah"),
    ).toBe(true);
  });
  it("ignore les accents des deux côtés", () => {
    expect(descriptionContainsName("Zoé Élodie", "Mon prénom est zoe, j'adore dessiner")).toBe(
      true,
    );
    expect(descriptionContainsName("Zoe Elodie", "Je suis ÉLODIE, fan de dessin animé")).toBe(true);
    expect(descriptionContainsName("Chloé Lœuil", "Ma famille: loeuil depuis toujours")).toBe(true);
  });
  it("ignore les mots de moins de 3 lettres", () => {
    expect(descriptionContainsName("Li Ma", "Je suis li et ma passion est la danse")).toBe(false);
    expect(descriptionContainsName("Yao Le Roux", "Je suis le plus grand de la classe")).toBe(
      false,
    );
  });
  it("compare des mots entiers (pas des morceaux de mots)", () => {
    expect(descriptionContainsName("Ana Lopez", "J'adore les bananes et la musique")).toBe(false);
    expect(descriptionContainsName("Ana Lopez", "J'adore les bananes, dit ana")).toBe(true);
  });
  it("coupe sur la ponctuation, les tirets et les apostrophes", () => {
    expect(
      descriptionContainsName("Jean-Paul Kossi", "Surnommé jean-pierre, toujours souriant"),
    ).toBe(true);
    expect(descriptionContainsName("Ama Kodjo", "On m'appelle l'ama.")).toBe(true);
  });
  it("accepte une description qui ne contient pas le nom", () => {
    expect(
      descriptionContainsName("Kofi Mensah", "Je joue de la guitare et je cours tous les matins"),
    ).toBe(false);
  });
  it("normalise œ, æ, ß", () => {
    expect(normalizeText("Œuvre ÆON Straße")).toBe("oeuvre aeon strasse");
  });
});

describe("validation du formulaire", () => {
  const ok = {
    full_name: "Kofi Mensah",
    class_name: "3e A",
    description: "Je joue de la guitare et je cours",
    pin: "1234",
    consent: true,
    hasPhoto: true,
  };
  it("accepte un formulaire complet", () => expect(validateRegistration(ok)).toBeNull());
  it("code personnel : 4 à 6 chiffres", () => {
    expect(isValidPin("1234")).toBe(true);
    expect(isValidPin("123456")).toBe(true);
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("1234567")).toBe(false);
    expect(isValidPin("12a4")).toBe(false);
    expect(validateRegistration({ ...ok, pin: "12" })).toMatch(/4 à 6 chiffres/);
  });
  it("longueurs du nom, de la classe et de la description", () => {
    expect(validateRegistration({ ...ok, full_name: "K" })).toMatch(/nom complet/);
    expect(validateRegistration({ ...ok, class_name: "x" })).toMatch(/classe/);
    expect(validateRegistration({ ...ok, description: "trop bref" })).toMatch(/description/);
    expect(validateRegistration({ ...ok, description: "a".repeat(201) })).toMatch(/description/);
  });
  it("refuse le nom dans la description", () => {
    expect(validateRegistration({ ...ok, description: "Moi c'est Kofi, j'aime le foot" })).toMatch(
      /contient ton nom/,
    );
  });
  it("photo et consentement obligatoires", () => {
    expect(validateRegistration({ ...ok, hasPhoto: false })).toMatch(/photo/);
    expect(validateRegistration({ ...ok, consent: false })).toMatch(/accepter/);
  });
  it("modification des indices", () => {
    expect(
      validateHintsUpdate("Kofi Mensah", "3e B", "Je joue de la basket tous les jours"),
    ).toBeNull();
    expect(validateHintsUpdate("Kofi Mensah", "3e B", "Je suis mensah, fan de basket")).toMatch(
      /contient ton nom/,
    );
  });
});

describe("connexion", () => {
  it("messages d'erreur", () => {
    expect(loginErrorMessage({ ok: false, error: "pin", remaining: 4 })).toBe(
      "Code incorrect. Il te reste 4 essais.",
    );
    expect(loginErrorMessage({ ok: false, error: "pin", remaining: 1 })).toBe(
      "Code incorrect. Il te reste 1 essai.",
    );
    expect(loginErrorMessage({ ok: false, error: "pin", remaining: 0 })).toMatch(/15 minutes/);
    expect(
      loginErrorMessage(
        { ok: false, error: "verrouille", until: "2026-12-13T22:15:00Z" },
        new Date("2026-12-13T22:10:30Z"),
      ),
    ).toBe("Trop d'essais. Réessaie dans 5 minutes.");
  });
});

describe("indices", () => {
  it("cartes admin : débloqué, prêt, verrouillé (dans l'ordre 1, 2, 3)", () => {
    expect(adminHintStates(0, false)).toEqual(["verrouille", "verrouille", "verrouille"]);
    expect(adminHintStates(0, true)).toEqual(["pret", "verrouille", "verrouille"]);
    expect(adminHintStates(1, true)).toEqual(["debloque", "pret", "verrouille"]);
    expect(adminHintStates(2, true)).toEqual(["debloque", "debloque", "pret"]);
    expect(adminHintStates(3, true)).toEqual(["debloque", "debloque", "debloque"]);
  });
  it("cartes joueur et barre de progression", () => {
    expect(playerHintStates(2)).toEqual(["debloque", "debloque", "verrouille"]);
    expect(progressSegments(0)).toEqual([false, false, false]);
    expect(progressSegments(2)).toEqual([true, true, false]);
  });
});

describe("tirage", () => {
  const p = (id: string, photo: string | null) => ({
    id,
    full_name: `Nom ${id}`,
    class_name: "3e A",
    photo_path: photo,
  });
  it("seuls les inscrits avec photo comptent ; 3 minimum ; une seule fois", () => {
    const list = [p("a", "x"), p("b", null), p("c", "y"), p("d", "z")];
    expect(completeParticipants(list).map((x) => x.id)).toEqual(["a", "c", "d"]);
    expect(canRunDraw(2, false)).toBe(false);
    expect(canRunDraw(3, false)).toBe(true);
    expect(canRunDraw(10, true)).toBe(false);
  });
  it("reconnaît un cycle unique", () => {
    expect(
      isSingleCycle([
        { giver_id: "a", receiver_id: "b" },
        { giver_id: "b", receiver_id: "c" },
        { giver_id: "c", receiver_id: "a" },
      ]),
    ).toBe(true);
  });
  it("refuse soi-même, doublons et cycles multiples", () => {
    expect(
      isSingleCycle([
        { giver_id: "a", receiver_id: "a" },
        { giver_id: "b", receiver_id: "c" },
        { giver_id: "c", receiver_id: "b" },
      ]),
    ).toBe(false);
    expect(
      isSingleCycle([
        { giver_id: "a", receiver_id: "b" },
        { giver_id: "b", receiver_id: "a" },
        { giver_id: "c", receiver_id: "d" },
        { giver_id: "d", receiver_id: "c" },
      ]),
    ).toBe(false);
    expect(
      isSingleCycle([
        { giver_id: "a", receiver_id: "c" },
        { giver_id: "b", receiver_id: "c" },
        { giver_id: "c", receiver_id: "a" },
      ]),
    ).toBe(false);
  });
  it("tableau « qui doit retrouver qui »", () => {
    const rows = whoFindsWhom(
      [p("b", "x"), p("a", "y")],
      [
        { giver_id: "b", receiver_id: "a" },
        { giver_id: "a", receiver_id: "b" },
      ],
    );
    expect(rows.map((r) => `${r.giver.id}>${r.receiver.id}`)).toEqual(["a>b", "b>a"]);
  });
});

describe("photo", () => {
  it("réduit à 900 px au plus, sans agrandir", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 900, height: 675 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 675, height: 900 });
    expect(fitWithin(600, 400)).toEqual({ width: 600, height: 400 });
    expect(fitWithin(0, 0)).toEqual({ width: 0, height: 0 });
  });
  it("chemin de stockage", () => expect(photoPathFor("abc")).toBe("participants/abc.jpg"));
});

describe("heure de Lomé", () => {
  it("affiche la clôture en toutes lettres", () => {
    expect(formatLomeLong(CLOSES)).toBe("mercredi 16 décembre à 22 h 00");
  });
  it("champ datetime-local ↔ ISO (UTC+0)", () => {
    expect(toLomeInput(CLOSES)).toBe("2026-12-16T22:00");
    expect(fromLomeInput("2026-12-16T22:00")).toBe("2026-12-16T22:00:00.000Z");
    expect(fromLomeInput("")).toBeNull();
    expect(fromLomeInput("n'importe quoi")).toBeNull();
  });
});
