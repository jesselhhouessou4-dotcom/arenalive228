import { describe, expect, it } from "vitest";
import {
  buildGiftMessage,
  categoriesOf,
  filterIdeas,
  formatPrice,
  formatPriceRange,
  formatWhatsAppDisplay,
  giftPhotoPathFromUrl,
  groupByCategory,
  ideaKey,
  normalizeWhatsAppNumber,
  parseGiftList,
  parsePrice,
  sortIdeas,
  tabsFor,
  validateGiftForm,
  validateGiftPhoto,
  whatsappLink,
  NO_FILTER,
  type GiftIdea,
} from "./mdn-gifts-core";

const idea = (o: Partial<GiftIdea>): GiftIdea => ({
  id: "x", title: "Idée", description: "", price_fcfa: null, price_min: null, price_max: null, price_approx: false,
  audience: "mixte", category: null, kind: "idee", is_favorite: false, stand: null, photo_url: null, visible: true,
  sort_order: 0, created_at: "2026-12-01T00:00:00Z", ...o,
});

describe("numéro WhatsApp", () => {
  it("accepte plusieurs façons d'écrire le même numéro togolais", () => {
    expect(normalizeWhatsAppNumber("99 84 85 22")).toBe("22899848522");
    expect(normalizeWhatsAppNumber("+228 99 84 85 22")).toBe("22899848522");
    expect(normalizeWhatsAppNumber("00228 99848522")).toBe("22899848522");
    expect(normalizeWhatsAppNumber("228-99-84-85-22")).toBe("22899848522");
  });
  it("accepte un numéro étranger, refuse les numéros invalides", () => {
    expect(normalizeWhatsAppNumber("+33 6 12 34 56 78")).toBe("33612345678");
    expect(normalizeWhatsAppNumber("")).toBeNull();
    expect(normalizeWhatsAppNumber("12345")).toBeNull();
    expect(normalizeWhatsAppNumber("abc")).toBeNull();
  });
  it("affichage lisible", () => {
    expect(formatWhatsAppDisplay("22899848522")).toBe("+228 99 84 85 22");
  });
});

describe("prix et fourchettes", () => {
  it("espaces entre les milliers", () => {
    expect(formatPrice(1500)).toBe("1 500 FCFA");
    expect(formatPrice(null)).toBe("");
  });
  it("fourchette, prix unique, environ, dès, jusqu'à", () => {
    expect(formatPriceRange(500, 5000)).toBe("500 à 5 000 FCFA");
    expect(formatPriceRange(1500, 1500)).toBe("1 500 FCFA");
    expect(formatPriceRange(4500, 4500, true)).toBe("environ 4 500 FCFA");
    expect(formatPriceRange(500, null)).toBe("dès 500 FCFA");
    expect(formatPriceRange(null, 5000)).toBe("jusqu’à 5 000 FCFA");
    expect(formatPriceRange(null, null)).toBe("");
  });
  it("lecture du champ prix", () => {
    expect(parsePrice("1 500")).toBe(1500);
    expect(parsePrice("")).toBeNull();
  });
});

describe("message WhatsApp", () => {
  it("avec une fourchette de prix, sans connexion", () => {
    const m = buildGiftMessage({ title: " Bracelet fantaisie ", price_min: 500, price_max: 5000 });
    expect(m).toBe("Bonjour ! Je suis intéressé(e) par l’idée cadeau « Bracelet fantaisie » (500 à 5 000 FCFA) vue sur le Marché de Noël BeLBS × Vioum.");
  });
  it("sans prix : aucun montant", () => {
    expect(buildGiftMessage({ title: "Surprise" })).not.toMatch(/FCFA/);
  });
  it("avec le nom et la classe de la personne connectée", () => {
    const m = buildGiftMessage({ title: "Bracelet", price_min: 1500, price_max: 1500, participantName: "Aya K.", participantClass: "Bachelor 1 SI" });
    expect(m).toMatch(/Mon nom : Aya K\. — Bachelor 1 SI\.$/);
  });
  it("le lien WhatsApp encode le message", () => {
    expect(whatsappLink("22899848522", "Bonjour & merci\nà bientôt")).toBe("https://wa.me/22899848522?text=Bonjour%20%26%20merci%0A%C3%A0%20bient%C3%B4t");
  });
});

describe("formulaire d'une idée", () => {
  const ok = { title: "Bracelet", description: "Fait main", priceMin: "500", priceMax: "5000", stand: "Artisans", category: "Bijoux" };
  it("accepte un formulaire correct, avec ou sans prix", () => {
    expect(validateGiftForm(ok)).toBeNull();
    expect(validateGiftForm({ ...ok, priceMin: "", priceMax: "" })).toBeNull();
  });
  it("refuse les erreurs courantes", () => {
    expect(validateGiftForm({ ...ok, title: "a" })).not.toBeNull();
    expect(validateGiftForm({ ...ok, priceMin: "6000" })).toMatch(/minimum/);
    expect(validateGiftForm({ ...ok, priceMax: "12,5" })).not.toBeNull();
    expect(validateGiftForm({ ...ok, category: "x".repeat(61) })).not.toBeNull();
  });
  it("photo et chemin de fichier", () => {
    expect(validateGiftPhoto({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validateGiftPhoto({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(giftPhotoPathFromUrl("https://x.supabase.co/storage/v1/object/public/mdn-gifts/ideas/a%20b.jpg")).toBe("ideas/a b.jpg");
    expect(giftPhotoPathFromUrl("https://autre.site/a.jpg")).toBeNull();
  });
  it("tri : ordre choisi, puis le plus récent d'abord", () => {
    const list = [
      { sort_order: 2, created_at: "2026-12-01T00:00:00Z", id: "c" },
      { sort_order: 1, created_at: "2026-12-01T00:00:00Z", id: "a" },
      { sort_order: 1, created_at: "2026-12-05T00:00:00Z", id: "b" },
    ];
    expect(sortIdeas(list).map((x) => x.id)).toEqual(["b", "a", "c"]);
  });
});

describe("se retrouver : onglets, catégories, budget, recherche", () => {
  const list = [
    idea({ id: "1", title: "Bracelet fantaisie", audience: "femme", category: "Bijoux et accessoires", price_min: 500, price_max: 5000, is_favorite: true }),
    idea({ id: "2", title: "Gloss à lèvres", audience: "femme", category: "Beauté et soins", price_min: 500, price_max: 5000 }),
    idea({ id: "3", title: "Portefeuille", audience: "homme", category: "Mode", price_min: 1500, price_max: 5000 }),
    idea({ id: "4", title: "Coffret chocolat", audience: "mixte", price_min: 2000, price_max: 5000 }),
    idea({ id: "5", title: "Mug + chocolat", audience: "mixte", kind: "combinaison", price_min: 4500, price_max: 4500, price_approx: true }),
    idea({ id: "6", title: "Surprise sans prix", audience: "femme", category: "Mode" }),
  ];
  const ids = (l: GiftIdea[]) => l.map((i) => i.id);
  it("onglets : chacun montre le bon public ; les combinaisons sont à part", () => {
    expect(ids(filterIdeas(list, { ...NO_FILTER, tab: "femme" }))).toEqual(["1", "2", "6"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, tab: "homme" }))).toEqual(["3"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, tab: "mixte" }))).toEqual(["4"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, tab: "combinaison" }))).toEqual(["5"]);
    expect(filterIdeas(list, NO_FILTER)).toHaveLength(6);
  });
  it("budget : on garde ce qu'on peut payer, et les idées sans prix", () => {
    expect(ids(filterIdeas(list, { ...NO_FILTER, maxBudget: 1000 }))).toEqual(["1", "2", "6"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, maxBudget: 2000 }))).toEqual(["1", "2", "3", "4", "6"]);
  });
  it("catégorie, coups de cœur et recherche (sans accents)", () => {
    expect(ids(filterIdeas(list, { ...NO_FILTER, tab: "femme", category: "Mode" }))).toEqual(["6"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, onlyFavorites: true }))).toEqual(["1"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, query: "BEAUTE" }))).toEqual(["2"]);
    expect(ids(filterIdeas(list, { ...NO_FILTER, query: "chocolat" }))).toEqual(["4", "5"]);
  });
  it("catégories, groupes et onglets affichés", () => {
    expect(categoriesOf(list)).toEqual(["Bijoux et accessoires", "Beauté et soins", "Mode"]);
    expect(groupByCategory(list.filter((i) => i.audience === "femme")).map((g) => g.category)).toEqual(["Bijoux et accessoires", "Beauté et soins", "Mode"]);
    expect(tabsFor(list).map((t) => `${t.tab}:${t.count}`)).toEqual(["femme:3", "homme:1", "mixte:1", "combinaison:1"]);
    expect(tabsFor(list.filter((i) => i.audience === "homme")).map((t) => t.tab)).toEqual(["homme"]);
  });
});

describe("importer une liste collée", () => {
  const sample = `GUIDE D'IDÉES CADEAUX

Pour homme et femme • Budget de 0 à 5 000 FCFA

1. Idées de cadeaux pour femme

Bijoux et accessoires

-   Bracelet fantaisie — 500 à 5 000 FCFA ⭐
-   Collier délicat — 500 à 5 000 FCFA

Beauté et soins
- Gloss à lèvres — 500 à 5 000 FCFA

2. Idées de cadeaux pour homme

Mode
• Portefeuille – 1 500 à 5 000 FCFA

3. Cadeaux mixtes (homme et femme)

-   Porte-clés — 500 à 2 000 FCFA
-   Diffuseur de parfum — environ 4 500 FCFA

4. Combinaisons de cadeaux à moins de 5 000 FCFA

  -----------------------------------
  Composition                         Budget indicatif
  -----------------------------------
  Bracelet + petite carte             3 000 FCFA

5. Nos suggestions préférées

-   Pour une femme : un joli bracelet.`;
  const r = parseGiftList(sample);
  it("reconnaît publics, catégories, prix et coups de cœur", () => {
    expect(r.items.map((i) => `${i.audience}|${i.category}|${i.title}|${i.price_min}-${i.price_max}`)).toEqual([
      "femme|Bijoux et accessoires|Bracelet fantaisie|500-5000",
      "femme|Bijoux et accessoires|Collier délicat|500-5000",
      "femme|Beauté et soins|Gloss à lèvres|500-5000",
      "homme|Mode|Portefeuille|1500-5000",
      "mixte|null|Porte-clés|500-2000",
      "mixte|null|Diffuseur de parfum|4500-4500",
      "mixte|null|Bracelet + petite carte|3000-3000",
    ]);
    expect(r.items[0].is_favorite).toBe(true);
    expect(r.items[1].is_favorite).toBe(false);
  });
  it("« environ » et budget indicatif des combinaisons", () => {
    expect(r.items[5].price_approx).toBe(true);
    const combo = r.items[6];
    expect(combo.kind).toBe("combinaison");
    expect(combo.price_approx).toBe(true);
  });
  it("ignore l'introduction et la section des suggestions, sans rien inventer", () => {
    expect(r.items.some((i) => /guide|budget de/i.test(i.title))).toBe(false);
    expect(r.items.some((i) => /joli bracelet/i.test(i.title))).toBe(false);
    expect(r.warnings).toEqual([]);
  });
  it("sans titres de sections : tout va au public par défaut", () => {
    const r2 = parseGiftList("Écharpe — 2 000 FCFA\nBonnet — 1 500 à 3 000 FCFA", "homme");
    expect(r2.items.map((i) => i.audience)).toEqual(["homme", "homme"]);
    expect(r2.items[1].price_min).toBe(1500);
  });
  it("signale les lignes non comprises", () => {
    const r3 = parseGiftList("Cadeaux pour femme\nBijoux\nCeci est une longue phrase qui explique quelque chose.\nCollier — 500 FCFA");
    expect(r3.items).toHaveLength(1);
    expect(r3.warnings).toHaveLength(1);
  });
  it("clé d'identité pour éviter les doublons", () => {
    expect(ideaKey({ title: " Bracelet  fantaisie", audience: "femme", category: "Bijoux", kind: "idee" })).toBe(
      ideaKey({ title: "bracelet fantaisie", audience: "femme", category: "bijoux", kind: "idee" }),
    );
  });
});
