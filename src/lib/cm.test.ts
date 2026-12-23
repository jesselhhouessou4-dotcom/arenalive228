import { describe, expect, it } from "vitest";
import {
  adminActions,
  computeOutcome,
  filterQuestions,
  formatTimer,
  importableItems,
  markDuplicates,
  minoritySide,
  moveItem,
  myCamp,
  normalizeTag,
  paginate,
  parseImport,
  percentages,
  remainingSeconds,
  splitCsvLine,
  unanimeMessage,
  validateQuestion,
  type CmTag,
} from "./cm";

describe("pourcentages et camps", () => {
  it("somme toujours 100 et gère 0 vote", () => {
    expect(percentages(7, 3)).toEqual({ a: 70, b: 30 });
    expect(percentages(1, 2)).toEqual({ a: 33, b: 67 });
    expect(percentages(1, 1)).toEqual({ a: 50, b: 50 });
    expect(percentages(5, 0)).toEqual({ a: 100, b: 0 });
    expect(percentages(0, 0)).toEqual({ a: 0, b: 0 });
  });
  it("minorité et camp du joueur", () => {
    expect(minoritySide("a")).toBe("b");
    expect(minoritySide("b")).toBe("a");
    expect(minoritySide("egalite")).toBeNull();
    expect(minoritySide("unanime")).toBeNull();
    expect(myCamp("a", "a")).toBe("majorite");
    expect(myCamp("b", "a")).toBe("minorite");
    expect(myCamp("a", "egalite")).toBe("egalite");
    expect(myCamp("a", "unanime")).toBe("unanime");
    expect(myCamp(null, "a")).toBeNull();
  });
});

describe("verdict (même règle que la base)", () => {
  it("la minorité doit passer strictement devant", () => {
    expect(computeOutcome("a", 2, 3)).toBe("inverse");
    expect(computeOutcome("b", 3, 2)).toBe("inverse");
    expect(computeOutcome("a", 3, 2)).toBe("tient");
    expect(computeOutcome("a", 2, 2)).toBe("egalite_finale");
  });
  it("unanimité et égalité de départ", () => {
    expect(computeOutcome("unanime", 0, 0)).toBe("unanime");
    expect(computeOutcome("egalite", 3, 1)).toBe("egalite_depart");
  });
  it("message d'unanimité toujours défini", () => {
    for (let i = 0; i < 6; i++) expect(unanimeMessage(i).length).toBeGreaterThan(5);
  });
});

describe("minuteur de débat", () => {
  it("compte à rebours en secondes, jamais négatif", () => {
    const now = new Date("2026-12-23T20:00:00Z");
    expect(remainingSeconds("2026-12-23T20:01:00Z", now)).toBe(60);
    expect(remainingSeconds("2026-12-23T20:00:00.400Z", now)).toBe(1);
    expect(remainingSeconds("2026-12-23T19:59:00Z", now)).toBe(0);
    expect(remainingSeconds(null, now)).toBeNull();
    expect(formatTimer(75)).toBe("1:15");
    expect(formatTimer(9)).toBe("0:09");
  });
});

describe("boutons de l'animateur selon l'étape", () => {
  it("suit l'ordre imposé par la base", () => {
    expect(adminActions("attente")).toEqual(["next"]);
    expect(adminActions("vote1")).toEqual(["close_vote"]);
    expect(adminActions("revele1")).toEqual(["start_debate", "start_vote2"]);
    expect(adminActions("defense")).toEqual(["start_vote2"]);
    expect(adminActions("vote2")).toEqual(["close_vote"]);
    expect(adminActions("verdict")).toEqual(["next"]);
    expect(adminActions("aucune")).toEqual([]);
  });
});

describe("validation d'une question", () => {
  const ok = {
    title: "Tu préfères voler ou être invisible ?",
    option_a: "Voler",
    option_b: "Être invisible",
    tag: "tout_public",
  };
  it("accepte une question valide", () => expect(validateQuestion(ok)).toBeNull());
  it("refuse les longueurs et catégories invalides", () => {
    expect(validateQuestion({ ...ok, title: "abc" })).toMatch(/Intitulé/);
    expect(validateQuestion({ ...ok, option_a: "" })).toMatch(/Option A/);
    expect(validateQuestion({ ...ok, option_b: "x".repeat(201) })).toMatch(/Option B/);
    expect(validateQuestion({ ...ok, tag: "zzz" })).toMatch(/Catégorie/);
    expect(validateQuestion({ ...ok, image_url: "http://x.com/a.png" })).toMatch(/image/);
    expect(validateQuestion({ ...ok, image_url: "https://x.com/a.png" })).toBeNull();
  });
  it("normalise les catégories", () => {
    expect(normalizeTag("18+")).toBe("18plus");
    expect(normalizeTag("Tout public")).toBe("tout_public");
    expect(normalizeTag("")).toBe("tout_public");
    expect(normalizeTag("???")).toBeNull();
  });
});

describe("import en masse", () => {
  it("texte : une question par ligne avec |", () => {
    const r = parseImport(
      "Tu préfères le thé ou le café ? | Le thé | Le café\nTu préfères la mer ou la montagne ? | Mer | Montagne | 18+\nligne cassée",
    );
    expect(r.format).toBe("texte");
    expect(r.lines[0]!.item).toMatchObject({ option_a: "Le thé", tag: "tout_public" });
    expect(r.lines[1]!.item!.tag).toBe("18plus");
    expect(r.lines[2]!.error).toMatch(/Format attendu/);
  });
  it("CSV avec en-tête, guillemets et point-virgule", () => {
    const r = parseImport(
      'intitulé;option a;option_b;catégorie\n"Tu préfères A; ou B ?";"Choix, un";Choix deux;18plus',
    );
    expect(r.format).toBe("csv");
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]!.item).toMatchObject({
      title: "Tu préfères A; ou B ?",
      option_a: "Choix, un",
      option_b: "Choix deux",
      tag: "18plus",
    });
  });
  it("CSV séparé par des virgules", () => {
    const r = parseImport("title,option_a,option_b\nTu préfères le feu ou l'eau ?,Feu,Eau");
    expect(r.lines[0]!.item!.option_b).toBe("Eau");
  });
  it("JSON : liste ou objet {questions}", () => {
    const r = parseImport(
      '[{"title":"Tu préfères nager ou courir ?","option_a":"Nager","option_b":"Courir","tag":"18+"},{"title":"x"}]',
    );
    expect(r.format).toBe("json");
    expect(r.lines[0]!.item!.tag).toBe("18plus");
    expect(r.lines[1]!.error).toBeTruthy();
    expect(
      parseImport('{"questions":[{"title":"Tu préfères A ou B ?","option_a":"A","option_b":"B"}]}')
        .lines[0]!.item,
    ).toBeTruthy();
  });
  it("JSON invalide et texte vide ne plantent pas", () => {
    expect(parseImport("[oups").lines[0]!.error).toBe("JSON invalide.");
    expect(parseImport("   ").format).toBe("vide");
  });
  it("détecte les doublons (banque et fichier) sans tenir compte de la casse", () => {
    const parsed = parseImport(
      "Tu préfères le thé ou le café ? | A | B\ntu préfères le THÉ ou le café ? | C | D\nUne autre question valide ? | A | B",
    ).lines;
    const marked = markDuplicates(parsed, ["Une AUTRE question valide ?"]);
    expect(marked.map((l) => !!l.duplicate)).toEqual([false, true, true]);
    expect(importableItems(marked)).toHaveLength(1);
  });
  it("découpe CSV avec guillemets doublés", () => {
    expect(splitCsvLine('a,"b ""c"" d",e', ",")).toEqual(["a", 'b "c" d', "e"]);
  });
});

describe("liste de 100+ questions : recherche, filtres, pagination", () => {
  const list = Array.from({ length: 130 }, (_, i) => ({
    id: `q${i}`,
    title: i % 10 === 0 ? `Dilemme spécial numéro ${i} ?` : `Question générique ${i} ?`,
    option_a: "Oui",
    option_b: "Non",
    tag: (i % 5 === 0 ? "18plus" : "tout_public") as CmTag,
  }));
  const played = new Set(["q0", "q1", "q2"]);
  const all = { search: "", tag: "tous" as const, status: "toutes" as const };
  it("recherche sans accents ni casse", () => {
    expect(filterQuestions(list, { ...all, search: "SPECIAL" }, played)).toHaveLength(13);
  });
  it("filtre par catégorie et statut", () => {
    expect(filterQuestions(list, { ...all, tag: "18plus" }, played)).toHaveLength(26);
    expect(filterQuestions(list, { ...all, status: "jouee" }, played).map((q) => q.id)).toEqual([
      "q0",
      "q1",
      "q2",
    ]);
    expect(filterQuestions(list, { ...all, status: "a_jouer" }, played)).toHaveLength(127);
  });
  it("pagination par 25, page bornée", () => {
    expect(paginate(list, 1).items).toHaveLength(25);
    expect(paginate(list, 6)).toMatchObject({ page: 6, pages: 6, total: 130 });
    expect(paginate(list, 6).items).toHaveLength(5);
    expect(paginate(list, 99).page).toBe(6);
    expect(paginate([], 3)).toMatchObject({ page: 1, pages: 1, items: [] });
  });
  it("réorganisation", () => {
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 0, 5)).toEqual(["a", "b", "c"]);
  });
});

describe("classement", () => {
  it("rang avec ex æquo et tri par points puis pseudo", async () => {
    const { rankScores } = await import("./cm");
    const r = rankScores([
      { pseudo: "Cleo", points: 1, defenses: 0, conversions: 1 },
      { pseudo: "Ana", points: 3, defenses: 1, conversions: 0 },
      { pseudo: "Bob", points: 1, defenses: 0, conversions: 1 },
      { pseudo: "Dan", points: 0, defenses: 0, conversions: 0 },
    ]);
    expect(r.map((x) => [x.pseudo, x.rank])).toEqual([
      ["Ana", 1],
      ["Bob", 2],
      ["Cleo", 2],
      ["Dan", 4],
    ]);
    expect(rankScores([])).toEqual([]);
  });
});
