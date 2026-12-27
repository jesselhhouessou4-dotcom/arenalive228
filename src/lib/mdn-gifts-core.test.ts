import { describe, expect, it } from "vitest";
import {
  buildGiftMessage,
  formatPrice,
  formatWhatsAppDisplay,
  giftPhotoPathFromUrl,
  normalizeWhatsAppNumber,
  parsePrice,
  sortIdeas,
  validateGiftForm,
  validateGiftPhoto,
  whatsappLink,
} from "./mdn-gifts-core";

describe("numéro WhatsApp", () => {
  it("accepte plusieurs façons d'écrire le même numéro togolais", () => {
    expect(normalizeWhatsAppNumber("99 84 85 22")).toBe("22899848522");
    expect(normalizeWhatsAppNumber("+228 99 84 85 22")).toBe("22899848522");
    expect(normalizeWhatsAppNumber("00228 99848522")).toBe("22899848522");
    expect(normalizeWhatsAppNumber("228-99-84-85-22")).toBe("22899848522");
  });
  it("accepte un numéro étranger complet", () => {
    expect(normalizeWhatsAppNumber("+33 6 12 34 56 78")).toBe("33612345678");
  });
  it("refuse les numéros invalides", () => {
    expect(normalizeWhatsAppNumber("")).toBeNull();
    expect(normalizeWhatsAppNumber("12345")).toBeNull();
    expect(normalizeWhatsAppNumber("abc")).toBeNull();
    expect(normalizeWhatsAppNumber("+0228 99848522")).toBeNull();
  });
  it("affichage lisible", () => {
    expect(formatWhatsAppDisplay("22899848522")).toBe("+228 99 84 85 22");
    expect(formatWhatsAppDisplay("33612345678")).toBe("+33612345678");
  });
});

describe("prix", () => {
  it("espaces entre les milliers", () => {
    expect(formatPrice(1500)).toBe("1 500 FCFA");
    expect(formatPrice(500)).toBe("500 FCFA");
    expect(formatPrice(1250000)).toBe("1 250 000 FCFA");
    expect(formatPrice(null)).toBe("");
  });
  it("lecture du champ prix", () => {
    expect(parsePrice("1 500")).toBe(1500);
    expect(parsePrice("")).toBeNull();
  });
});

describe("message WhatsApp", () => {
  it("sans connexion : seulement l'idée choisie", () => {
    const m = buildGiftMessage({ title: " Bracelet en perles ", price_fcfa: 1500 });
    expect(m).toBe("Bonjour ! Je suis intéressé(e) par l’idée cadeau « Bracelet en perles » (1 500 FCFA) vue sur le Marché de Noël LeMAG LBS × Vioum.");
  });
  it("sans prix : aucun montant dans le message", () => {
    expect(buildGiftMessage({ title: "Surprise", price_fcfa: null })).not.toMatch(/FCFA/);
  });
  it("avec le nom et la classe de la personne connectée", () => {
    const m = buildGiftMessage({ title: "Bracelet", price_fcfa: 1500, participantName: "Aya K.", participantClass: "Bachelor 1 SI" });
    expect(m).toMatch(/Mon nom : Aya K\. — Bachelor 1 SI\.$/);
  });
  it("le lien WhatsApp encode le message", () => {
    const link = whatsappLink("22899848522", "Bonjour & merci\nà bientôt");
    expect(link).toBe("https://wa.me/22899848522?text=Bonjour%20%26%20merci%0A%C3%A0%20bient%C3%B4t");
  });
});

describe("formulaire d'une idée", () => {
  const ok = { title: "Bracelet", description: "Fait main", price: "1500", stand: "Artisans" };
  it("accepte un formulaire correct, avec ou sans prix", () => {
    expect(validateGiftForm(ok)).toBeNull();
    expect(validateGiftForm({ ...ok, price: "" })).toBeNull();
  });
  it("refuse les erreurs courantes", () => {
    expect(validateGiftForm({ ...ok, title: "a" })).not.toBeNull();
    expect(validateGiftForm({ ...ok, description: "x".repeat(301) })).not.toBeNull();
    expect(validateGiftForm({ ...ok, price: "12,5" })).not.toBeNull();
    expect(validateGiftForm({ ...ok, price: "-3" })).not.toBeNull();
  });
  it("photo : types et taille", () => {
    expect(validateGiftPhoto({ type: "image/jpeg", size: 1000 })).toBeNull();
    expect(validateGiftPhoto({ type: "image/gif", size: 1000 })).not.toBeNull();
    expect(validateGiftPhoto({ type: "image/png", size: 9 * 1024 * 1024 })).not.toBeNull();
  });
  it("chemin du fichier à partir de l'adresse publique", () => {
    expect(giftPhotoPathFromUrl("https://x.supabase.co/storage/v1/object/public/mdn-gifts/ideas/a%20b.jpg")).toBe("ideas/a b.jpg");
    expect(giftPhotoPathFromUrl("https://autre.site/a.jpg")).toBeNull();
    expect(giftPhotoPathFromUrl(null)).toBeNull();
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
