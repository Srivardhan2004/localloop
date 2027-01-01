export const LANGUAGE_STORAGE_KEY = "localloop_lang_v1";
export const LANGUAGE_EVENT = "localloop-language-change";

export const INDIAN_LANGUAGES = [
  {
    code: "en",
    englishName: "English",
    nativeName: "English",
    shortLabel: "EN",
    popular: true,
    rtl: false,
  },
  {
    code: "te",
    englishName: "Telugu",
    nativeName: "తెలుగు",
    shortLabel: "తె",
    popular: true,
    rtl: false,
  },
  {
    code: "hi",
    englishName: "Hindi",
    nativeName: "हिन्दी",
    shortLabel: "हि",
    popular: true,
    rtl: false,
  },
  {
    code: "ta",
    englishName: "Tamil",
    nativeName: "தமிழ்",
    shortLabel: "த",
    popular: true,
    rtl: false,
  },
  {
    code: "ml",
    englishName: "Malayalam",
    nativeName: "മലയാളം",
    shortLabel: "മ",
    popular: true,
    rtl: false,
  },
  {
    code: "kn",
    englishName: "Kannada",
    nativeName: "ಕನ್ನಡ",
    shortLabel: "ಕ",
    popular: true,
    rtl: false,
  },
  {
    code: "mr",
    englishName: "Marathi",
    nativeName: "मराठी",
    shortLabel: "म",
    popular: true,
    rtl: false,
  },
  {
    code: "bn",
    englishName: "Bengali",
    nativeName: "বাংলা",
    shortLabel: "বা",
    popular: true,
    rtl: false,
  },
  {
    code: "gu",
    englishName: "Gujarati",
    nativeName: "ગુજરાતી",
    shortLabel: "ગુ",
    popular: true,
    rtl: false,
  },
  {
    code: "pa",
    englishName: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    shortLabel: "ਪੰ",
    popular: true,
    rtl: false,
  },
  {
    code: "or",
    englishName: "Odia",
    nativeName: "ଓଡ଼ିଆ",
    shortLabel: "ଓ",
    popular: true,
    rtl: false,
  },
  {
    code: "ur",
    englishName: "Urdu",
    nativeName: "اردو",
    shortLabel: "ار",
    popular: true,
    rtl: true,
  },
  {
    code: "as",
    englishName: "Assamese",
    nativeName: "অসমীয়া",
    shortLabel: "অ",
    popular: false,
    rtl: false,
  },
  {
    code: "ne",
    englishName: "Nepali",
    nativeName: "नेपाली",
    shortLabel: "ने",
    popular: false,
    rtl: false,
  },
  {
    code: "kok",
    englishName: "Konkani",
    nativeName: "कोंकणी",
    shortLabel: "कों",
    popular: false,
    rtl: false,
  },
  {
    code: "mai",
    englishName: "Maithili",
    nativeName: "मैथिली",
    shortLabel: "मै",
    popular: false,
    rtl: false,
  },
  {
    code: "doi",
    englishName: "Dogri",
    nativeName: "डोगरी",
    shortLabel: "डो",
    popular: false,
    rtl: false,
  },
  {
    code: "mni",
    englishName: "Manipuri (Meitei)",
    nativeName: "মৈতৈলোন্",
    shortLabel: "মৈ",
    popular: false,
    rtl: false,
  },
  {
    code: "brx",
    englishName: "Bodo",
    nativeName: "बड़ो",
    shortLabel: "ब",
    popular: false,
    rtl: false,
  },
  {
    code: "sat",
    englishName: "Santali",
    nativeName: "ᱥᱟᱱᱛᱟᱲᱤ",
    shortLabel: "ᱥ",
    popular: false,
    rtl: false,
  },
  {
    code: "ks",
    englishName: "Kashmiri",
    nativeName: "कॉशुर / کٲشُر",
    shortLabel: "कॉ",
    popular: false,
    rtl: false,
  },
  {
    code: "sd",
    englishName: "Sindhi",
    nativeName: "سنڌي / सिन्धी",
    shortLabel: "सि",
    popular: false,
    rtl: false,
  },
  {
    code: "sa",
    englishName: "Sanskrit",
    nativeName: "संस्कृतम्",
    shortLabel: "सं",
    popular: false,
    rtl: false,
  },
] as const;

export type LanguageCode = (typeof INDIAN_LANGUAGES)[number]["code"];

const VALID_CODES = new Set<string>(INDIAN_LANGUAGES.map((l) => l.code));

export function isValidLanguageCode(code: string | null | undefined): code is LanguageCode {
  return Boolean(code && VALID_CODES.has(code));
}

export function getLanguageMeta(code: LanguageCode) {
  return (
    INDIAN_LANGUAGES.find((l) => l.code === code) ?? INDIAN_LANGUAGES[0]
  );
}
