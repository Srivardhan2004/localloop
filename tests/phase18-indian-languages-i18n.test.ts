import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getLanguageMeta,
  INDIAN_LANGUAGES,
  isValidLanguageCode,
} from "../src/lib/i18n/languages.ts";
import {
  getTranslation,
  translateExactPhrase,
  translateSidebarLabel,
} from "../src/lib/i18n/translations.ts";

describe("Phase 18: Multi-Language Indian Support (23 Languages)", () => {
  it("includes English plus all 22 official scheduled Indian languages", () => {
    assert.equal(INDIAN_LANGUAGES.length, 23);
    for (const required of [
      "en",
      "te",
      "hi",
      "ta",
      "ml",
      "kn",
      "mr",
      "bn",
      "gu",
      "pa",
      "or",
      "ur",
      "as",
      "ne",
      "kok",
      "mai",
      "doi",
      "mni",
      "brx",
      "sat",
      "ks",
      "sd",
      "sa",
    ] as const) {
      assert.equal(isValidLanguageCode(required), true);
      const meta = getLanguageMeta(required);
      assert.ok(meta.nativeName.length > 0);
      assert.ok(meta.englishName.length > 0);
    }
    assert.equal(isValidLanguageCode("unknown-lang"), false);
  });

  it("translates core UI keys across Telugu, Hindi, Tamil, Malayalam, Kannada & more", () => {
    assert.equal(getTranslation("te", "logIn"), "లాగిన్");
    assert.equal(getTranslation("hi", "logIn"), "लॉग इन");
    assert.equal(getTranslation("ta", "logIn"), "உள்நுழைய");
    assert.equal(getTranslation("ml", "logIn"), "ലോഗിൻ");
    assert.equal(getTranslation("kn", "logIn"), "ಲಾಗಿನ್");

    // Fallback check guarantees no undefined strings even for languages using partial coverage
    for (const lang of INDIAN_LANGUAGES) {
      assert.ok(getTranslation(lang.code, "heroTitleStart").length > 0);
      assert.ok(getTranslation(lang.code, "signInButton").length > 0);
    }
  });

  it("translates dashboard sidebar labels and KPI phrases cleanly", () => {
    assert.equal(translateSidebarLabel("te", "POS Billing"), "POS బిల్లింగ్");
    assert.equal(translateSidebarLabel("te", "Vehicles & Wash Log"), "వాహనాలు & వాష్ లాగ్");
    assert.equal(translateSidebarLabel("te", "Rewards Card Rules"), "రివార్డ్ కార్డ్ నియమాలు");
    assert.equal(translateSidebarLabel("te", "Campaigns & Offers"), "క్యాంపెయిన్లు & ఆఫర్లు");
    assert.equal(translateSidebarLabel("te", "Expenses & Profit"), "ఖర్చులు & లాభం");
    assert.equal(translateSidebarLabel("hi", "POS Billing"), "POS बिलिंग");
    assert.equal(translateSidebarLabel("hi", "Vehicles & Wash Log"), "वाहन और वॉश लॉग");
    assert.equal(translateSidebarLabel("ta", "POS Billing"), "POS பில்லிங்");
    assert.equal(translateSidebarLabel("ml", "POS Billing"), "POS ബില്ലിംഗ്");
    assert.equal(translateSidebarLabel("en", "POS Billing"), "POS Billing");
    assert.equal(translateExactPhrase("te", "TODAY'S SALES"), "నేటి అమ్మకాలు");
    assert.equal(translateExactPhrase("te", "Open POS"), "POS తెరవండి");
  });
});
