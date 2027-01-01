import type { LanguageCode } from "./languages.ts";

export interface TranslationCatalog {
  navHowItHelps: string;
  navBusinesses: string;
  navSignInGuide: string;
  navPlans: string;
  navHelp: string;
  logIn: string;
  getStarted: string;
  heroBadge: string;
  heroTitleStart: string;
  heroTitleHighlight: string;
  heroTitleEnd: string;
  heroSubtitle: string;
  createBusinessAccount: string;
  signInNow: string;
  switchPortal: string;
  signOut: string;
  signingOut: string;
  alerts: string;
  allowNotificationsTitle: string;
  allowNotificationsDesc: string;
  allowNotificationsBtn: string;
  notNow: string;
  signInHeading: string;
  signInSubheading: string;
  passwordSignIn: string;
  otpSignIn: string;
  emailOrMobile: string;
  passwordLabel: string;
  forgotPasswordLink: string;
  signInButton: string;
  signingInButton: string;
  sendOtpButton: string;
  verifyOtpSignInButton: string;
  newToLocalLoop: string;
  createAccountLink: string;
  createAccountHeading: string;
  createAccountSubheading: string;
  resetPasswordHeading: string;
  resetPasswordSubheading: string;
  thankYouShopping: string;
  printSaveBill: string;
  grandTotal: string;
  chooseLanguage: string;
  searchLanguage: string;
}

const EN: TranslationCatalog = {
  navHowItHelps: "How It Helps",
  navBusinesses: "Businesses",
  navSignInGuide: "Sign-In Guide",
  navPlans: "Plans",
  navHelp: "Help",
  logIn: "Log In",
  getStarted: "Get started",
  heroBadge: "Built for Indian Shops, Salons, Car Washes, Gyms & Traders",
  heroTitleStart: "Run Your Shop Smarter.",
  heroTitleHighlight: "Keep Every Customer",
  heroTitleEnd: "Coming Back.",
  heroSubtitle:
    "Stop losing money to forgotten expiry dates, manual stock registers, and one-time walk-ins. LocalLoop gives your business an owner profit dashboard, staff billing counter with your own UPI QR, and digital loyalty cards that turn walk-ins into lifelong regulars.",
  createBusinessAccount: "Create Business Account",
  signInNow: "Sign In Now",
  switchPortal: "Switch Portal / Role",
  signOut: "Sign out",
  signingOut: "Signing out...",
  alerts: "Alerts",
  allowNotificationsTitle: "Turn on LocalLoop Live Screen Popups",
  allowNotificationsDesc:
    "Get instant popups on your screen for digital receipts, shop offers, and order/appointment confirmations — just like Swiggy.",
  allowNotificationsBtn: "Allow Notifications",
  notNow: "Not now",
  signInHeading: "Sign in to your account",
  signInSubheading: "Use your email address or 10-digit mobile number.",
  passwordSignIn: "Password Sign In",
  otpSignIn: "SMS / WA / Email OTP",
  emailOrMobile: "Email address or mobile number",
  passwordLabel: "Password",
  forgotPasswordLink: "Forgot password?",
  signInButton: "Sign in to LocalLoop",
  signingInButton: "Signing in...",
  sendOtpButton: "Send OTP",
  verifyOtpSignInButton: "Verify OTP & Sign In",
  newToLocalLoop: "New to LocalLoop?",
  createAccountLink: "Create an account",
  createAccountHeading: "Create your LocalLoop account",
  createAccountSubheading:
    "Verify with mobile SMS, WhatsApp or email OTP, then choose Business (Owner or Staff) or Customer.",
  resetPasswordHeading: "Reset your password",
  resetPasswordSubheading:
    "Enter your registered email or 10-digit mobile number to receive a 6-digit code via Email, SMS, or WhatsApp.",
  thankYouShopping: "Thank You for Shopping With Us!",
  printSaveBill: "Print / Save PDF Bill",
  grandTotal: "Grand Total",
  chooseLanguage: "Language",
  searchLanguage: "Search any Indian language...",
};

const TE: Partial<TranslationCatalog> = {
  navHowItHelps: "ఎలా ఉపయోగపడుతుంది",
  navBusinesses: "వ్యాపారాలు",
  navSignInGuide: "సైన్-ఇన్ గైడ్",
  navPlans: "ప్లాన్‌లు",
  navHelp: "సహాయం",
  logIn: "లాగిన్",
  getStarted: "ప్రారంభించండి",
  heroBadge: "భారతీయ దుకాణాలు, సెలూన్లు, కార్ వాష్, జిమ్‌లు & వ్యాపారుల కోసం",
  heroTitleStart: "మీ షాపును స్మార్ట్‌గా నడపండి.",
  heroTitleHighlight: "ప్రతి కస్టమర్‌ని",
  heroTitleEnd: "మళ్ళీ వచ్చేలా చేయండి.",
  heroSubtitle:
    "ఎక్స్‌పైరీ తేదీలు మర్చిపోవడం, మాన్యువల్ ఖాతా పుస్తకాల వల్ల నష్టపోకండి. LocalLoop తో మీకు సొంత UPI QR బిల్లింగ్, స్టాక్ ట్రాకింగ్, మరియు కస్టమర్ లాయల్టీ కార్డులు అన్నీ ఒకే యాప్‌లో లభిస్తాయి.",
  createBusinessAccount: "బిజినెస్ అకౌంట్ తెరవండి",
  signInNow: "ఇప్పుడే సైన్ ఇన్ చేయండి",
  switchPortal: "పోర్టల్ / రోల్ మార్చండి",
  signOut: "సైన్ అవుట్",
  signingOut: "సైన్ అవుట్ అవుతోంది...",
  alerts: "అలర్ట్‌లు",
  allowNotificationsTitle: "LocalLoop లైవ్ స్క్రీన్ పాప్-అప్స్ ఆన్ చేయండి",
  allowNotificationsDesc:
    "డిజిటల్ రసీదులు, షాప్ ఆఫర్లు మరియు బుకింగ్ కన్ఫర్మేషన్‌ల కోసం Swiggy లాగా స్క్రీన్ పై తక్షణ పాప్-అప్ నోటిఫికేషన్‌లు పొందండి.",
  allowNotificationsBtn: "నోటిఫికేషన్‌లు అనుమతించండి",
  notNow: "ఇప్పుడు కాదు",
  signInHeading: "మీ అకౌంట్‌లోకి సైన్ ఇన్ చేయండి",
  signInSubheading: "మీ ఇమెయిల్ లేదా 10-అంకెల మొబైల్ నంబర్ ఉపయోగించండి.",
  passwordSignIn: "పాస్‌వర్డ్ సైన్ ఇన్",
  otpSignIn: "SMS / WhatsApp / Email OTP",
  emailOrMobile: "ఇమెయిల్ లేదా మొబైల్ నంబర్",
  passwordLabel: "పాస్‌వర్డ్",
  forgotPasswordLink: "పాస్‌వర్డ్ మర్చిపోయారా?",
  signInButton: "LocalLoop లోకి లాగిన్ అవ్వండి",
  signingInButton: "సైన్ ఇన్ అవుతోంది...",
  sendOtpButton: "OTP పంపండి",
  verifyOtpSignInButton: "OTP నిర్ధారించి లాగిన్ చేయండి",
  newToLocalLoop: "LocalLoop కి కొత్తవారా?",
  createAccountLink: "కొత్త అకౌంట్ సృష్టించండి",
  createAccountHeading: "మీ LocalLoop అకౌంట్ సృష్టించండి",
  resetPasswordHeading: "పాస్‌వర్డ్ రీసెట్ చేయండి",
  thankYouShopping: "మా వద్ద షాపింగ్ చేసినందుకు ధన్యవాదాలు!",
  printSaveBill: "బిల్ ప్రింట్ / PDF సేవ్",
  grandTotal: "మొత్తం బిల్లు",
  chooseLanguage: "భాష",
  searchLanguage: "భారతీయ భాషను వెతకండి...",
};

const HI: Partial<TranslationCatalog> = {
  navHowItHelps: "कैसे मदद करता है",
  navBusinesses: "व्यवसाय",
  navSignInGuide: "साइन-इन गाइड",
  navPlans: "प्लान्स",
  navHelp: "सहायता",
  logIn: "लॉग इन",
  getStarted: "शुरू करें",
  heroBadge: "भारतीय दुकानों, सैलून, कार वॉश, जिम और व्यापारियों के लिए",
  heroTitleStart: "अपनी दुकान स्मार्ट चलाएं।",
  heroTitleHighlight: "हर ग्राहक को",
  heroTitleEnd: "वापस लाएं।",
  heroSubtitle:
    "एक्सपायरी की तारीख भूलने और हाथ के रजिस्टर से होने वाले नुकसान को रोकें। LocalLoop आपके व्यापार को प्रॉफिट डैशबोर्ड, खुद का UPI QR बिलिंग और डिजिटल लॉयल्टी कार्ड देता है।",
  createBusinessAccount: "बिज़नेस अकाउंट बनाएं",
  signInNow: "अभी साइन इन करें",
  switchPortal: "पोर्टल / भूमिका बदलें",
  signOut: "साइन आउट",
  signingOut: "साइन आउट हो रहा है...",
  alerts: "अलर्ट",
  allowNotificationsTitle: "LocalLoop लाइव स्क्रीन पॉप-अप चालू करें",
  allowNotificationsDesc:
    "डिजिटल रसीद, दुकान के ऑफर और बुकिंग अपडेट के लिए Swiggy जैसा स्क्रीन पॉप-अप तुरंत पाएं।",
  allowNotificationsBtn: "नोटिफिकेशन चालू करें",
  notNow: "अभी नहीं",
  signInHeading: "अपने अकाउंट में साइन इन करें",
  signInSubheading: "अपना ईमेल या 10-अंकों का मोबाइल नंबर दर्ज करें।",
  passwordSignIn: "पासवर्ड साइन इन",
  otpSignIn: "SMS / WhatsApp / Email OTP",
  emailOrMobile: "ईमेल या मोबाइल नंबर",
  passwordLabel: "पासवर्ड",
  forgotPasswordLink: "पासवर्ड भूल गए?",
  signInButton: "LocalLoop में साइन इन करें",
  signingInButton: "साइन इन हो रहा है...",
  sendOtpButton: "OTP भेजें",
  verifyOtpSignInButton: "OTP सत्यापित करें और साइन इन करें",
  newToLocalLoop: "LocalLoop पर नए हैं?",
  createAccountLink: "नया अकाउंट बनाएं",
  createAccountHeading: "अपना LocalLoop अकाउंट बनाएं",
  resetPasswordHeading: "पासवर्ड रीसेट करें",
  thankYouShopping: "खरीदारी के लिए धन्यवाद!",
  printSaveBill: "बिल प्रिंट / PDF सेव करें",
  grandTotal: "कुल राशि",
  chooseLanguage: "भाषा",
  searchLanguage: "कोई भी भारतीय भाषा खोजें...",
};

const TA: Partial<TranslationCatalog> = {
  navHowItHelps: "எப்படி உதவுகிறது",
  navBusinesses: "வணிகங்கள்",
  navSignInGuide: "உள்நுழைவு வழிகாட்டி",
  navPlans: "திட்டங்கள்",
  navHelp: "உதவி",
  logIn: "உள்நுழைய",
  getStarted: "தொடங்குங்கள்",
  heroBadge: "இந்திய கடைகள், சலூன்கள், கார் வாஷ் & ஜிம்களுக்காக",
  heroTitleStart: "உங்கள் கடையை ஸ்மார்ட்டாக நடத்துங்கள்.",
  heroTitleHighlight: "ஒவ்வொரு வாடிக்கையாளரையும்",
  heroTitleEnd: "மீண்டும் வரவழையுங்கள்.",
  createBusinessAccount: "வணிக கணக்கைத் தொடங்கு",
  signInNow: "இப்போது உள்நுழையவும்",
  switchPortal: "போர்ட்டல் மாற்றவும்",
  signOut: "வெளியேறு",
  alerts: "அறிவிப்புகள்",
  allowNotificationsBtn: "அறிவிப்புகளை அனுமதி",
  notNow: "இப்போது இல்லை",
  signInHeading: "உங்கள் கணக்கில் உள்நுழையவும்",
  passwordSignIn: "கடவுச்சொல்",
  sendOtpButton: "OTP அனுப்பு",
  verifyOtpSignInButton: "OTP சரிபார்த்து உள்நுழையவும்",
  thankYouShopping: "வாங்கியதற்கு நன்றி!",
  printSaveBill: "பில் அச்சிடு / PDF சேமி",
  grandTotal: "மொத்த தொகை",
  chooseLanguage: "மொழி",
};

const ML: Partial<TranslationCatalog> = {
  navHowItHelps: "എങ്ങനെ സഹായിക്കുന്നു",
  navBusinesses: "ബിസിനസുകൾ",
  navSignInGuide: "സൈൻ-ഇൻ ഗൈഡ്",
  navPlans: "പ്ലാനുകൾ",
  navHelp: "സഹായം",
  logIn: "ലോഗിൻ",
  getStarted: "ആരംഭിക്കുക",
  heroBadge: "ഇന്ത്യൻ കടകൾ, സലൂണുകൾ, കാർ വാഷ് & ജിമ്മുകൾക്കായി",
  heroTitleStart: "നിങ്ങളുടെ കട സ്മാർട്ടായി നടത്തൂ.",
  heroTitleHighlight: "ഓരോ ഉപഭോക്താവിനെയും",
  heroTitleEnd: "വീണ്ടും തിരിച്ചെത്തിക്കൂ.",
  createBusinessAccount: "ബിസിനസ് അക്കൗണ്ട് തുടങ്ങുക",
  signInNow: "ഇപ്പോൾ സൈൻ ഇൻ ചെയ്യുക",
  switchPortal: "പോർട്ടൽ മാറ്റുക",
  signOut: "സൈൻ ഔട്ട്",
  alerts: "അലേർട്ടുകൾ",
  allowNotificationsBtn: "നോട്ടിഫിക്കേഷനുകൾ അനുവദിക്കുക",
  notNow: "ഇപ്പോൾ വേണ്ട",
  signInHeading: "നിങ്ങളുടെ അക്കൗണ്ടിൽ സൈൻ ഇൻ ചെയ്യുക",
  passwordSignIn: "പാസ്‌വേഡ് ലോഗിൻ",
  sendOtpButton: "OTP അയയ്ക്കുക",
  verifyOtpSignInButton: "OTP പരിശോധിച്ച് കയറുക",
  thankYouShopping: "ഷോപ്പിംഗ് നടത്തിയതിന് നന്ദി!",
  printSaveBill: "ബിൽ പ്രിന്റ് / PDF സേവ്",
  grandTotal: "ആകെ തുക",
  chooseLanguage: "ഭാഷ",
};

const KN: Partial<TranslationCatalog> = {
  navHowItHelps: "ಹೇಗೆ ಸಹಾಯ ಮಾಡುತ್ತದೆ",
  navBusinesses: "ವ್ಯಾಪಾರಗಳು",
  navPlans: "ಪ್ಲಾನ್‌ಗಳು",
  navHelp: "ಸಹಾಯ",
  logIn: "ಲಾಗಿನ್",
  getStarted: "ಪ್ರಾರಂಭಿಸಿ",
  heroTitleStart: "ನಿಮ್ಮ ಅಂಗಡಿಯನ್ನು ಸ್ಮಾರ್ಟ್ ಆಗಿ ನಡೆಸಿ.",
  heroTitleHighlight: "ಪ್ರತಿ ಗ್ರಾಹಕರನ್ನು",
  heroTitleEnd: "ಮರಳಿ ಕರೆತನ್ನಿ.",
  createBusinessAccount: "ಬ್ಯುಸಿನೆಸ್ ಖಾತೆ ತೆರೆಯಿರಿ",
  signInNow: "ಈಗ ಸೈನ್ ಇನ್ ಮಾಡಿ",
  switchPortal: "ಪೋರ್ಟಲ್ ಬದಲಿಸಿ",
  signOut: "ಸೈನ್ ಔಟ್",
  alerts: "ಎಚ್ಚರಿಕೆಗಳು",
  allowNotificationsBtn: "ಅಧಿಸೂಚನೆ ಅನುಮತಿಸಿ",
  signInHeading: "ನಿಮ್ಮ ಖಾತೆಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ",
  sendOtpButton: "OTP ಕಳುಹಿಸಿ",
  thankYouShopping: "ಖರೀದಿಸಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು!",
  printSaveBill: "ಬಿಲ್ ಪ್ರಿಂಟ್ / PDF ಸೇವ್",
  grandTotal: "ಒಟ್ಟು ಮೊತ್ತ",
  chooseLanguage: "ಭಾಷೆ",
};

const MR: Partial<TranslationCatalog> = {
  navHowItHelps: "कशी मदत होते",
  navBusinesses: "व्यवसाय",
  navPlans: "प्लॅन्स",
  navHelp: "मदत",
  logIn: "लॉग इन",
  getStarted: "सुरू करा",
  heroTitleStart: "तुमचे दुकान स्मार्ट चालवा.",
  heroTitleHighlight: "प्रत्येक ग्राहकाला",
  heroTitleEnd: "पुन्हा परत आणा.",
  createBusinessAccount: "बिझनेस खाते उघडा",
  signInNow: "आत्ता साइन इन करा",
  switchPortal: "पोर्टल बदला",
  signOut: "साइन आउट",
  alerts: "अलर्ट्स",
  allowNotificationsBtn: "नोटिफिकेशन सुरू करा",
  signInHeading: "तुमच्या खात्यात साइन इन करा",
  sendOtpButton: "OTP पाठवा",
  thankYouShopping: "खरेदी केल्याबद्दल धन्यवाद!",
  printSaveBill: "बिल प्रिंट / PDF सेव्ह",
  grandTotal: "एकूण रक्कम",
  chooseLanguage: "भाषा",
};

const BN: Partial<TranslationCatalog> = {
  navHowItHelps: "কিভাবে সাহায্য করে",
  navBusinesses: "ব্যবসা",
  navPlans: "প্ল্যান",
  navHelp: "সাহায্য",
  logIn: "লগ ইন",
  getStarted: "শুরু করুন",
  heroTitleStart: "আপনার দোকান স্মার্টভাবে চালান।",
  heroTitleHighlight: "প্রতিটি ক্রেতাকে",
  heroTitleEnd: "ফিরিয়ে আনুন।",
  createBusinessAccount: "বিজনেস অ্যাকাউন্ট খুলুন",
  signInNow: "এখনই সাইন ইন করুন",
  switchPortal: "পোর্টাল বদলান",
  signOut: "সাইন আউট",
  alerts: "অ্যালার্ট",
  allowNotificationsBtn: "নোটিফিকেশন চালু করুন",
  signInHeading: "আপনার অ্যাকাউন্টে সাইন ইন করুন",
  sendOtpButton: "OTP পাঠান",
  thankYouShopping: "কেনাকাটার জন্য ধন্যবাদ!",
  printSaveBill: "বিল প্রিন্ট / PDF সেভ",
  grandTotal: "মোট পরিমাণ",
  chooseLanguage: "ভাষা",
};

const GU: Partial<TranslationCatalog> = {
  navHowItHelps: "કેવી રીતે મદદ કરે છે",
  navBusinesses: "વ્યવસાય",
  navPlans: "પ્લાન્સ",
  navHelp: "મદદ",
  logIn: "લોગ ઇન",
  getStarted: "શરૂ કરો",
  heroTitleStart: "તમારી દુકાન સ્માર્ટ ચલાવો.",
  heroTitleHighlight: "દરેક ગ્રાહકને",
  heroTitleEnd: "પાછા લાવો.",
  createBusinessAccount: "બિઝનેસ એકાઉન્ટ બનાવો",
  signInNow: "હમણાં સાઇન ઇન કરો",
  switchPortal: "પોર્ટલ બદલો",
  signOut: "સાઇન આઉટ",
  alerts: "એલર્ટ",
  allowNotificationsBtn: "નોટિફિકેશન ચાલુ કરો",
  signInHeading: "તમારા એકાઉન્ટમાં સાઇન ઇન કરો",
  sendOtpButton: "OTP મોકલો",
  thankYouShopping: "ખરીદી કરવા બદલ આભાર!",
  printSaveBill: "બિલ પ્રિન્ટ / PDF સેવ",
  grandTotal: "કુલ રકમ",
  chooseLanguage: "ભાષા",
};

const PA: Partial<TranslationCatalog> = {
  navHowItHelps: "ਕਿਵੇਂ ਮਦਦ ਕਰਦਾ ਹੈ",
  navBusinesses: "ਕਾਰੋਬਾਰ",
  navPlans: "ਪਲਾਨ",
  navHelp: "ਮਦਦ",
  logIn: "ਲੌਗ ਇਨ",
  getStarted: "ਸ਼ੁਰੂ ਕਰੋ",
  heroTitleStart: "ਆਪਣੀ ਦੁਕਾਨ ਸਮਾਰਟ ਚਲਾਓ।",
  heroTitleHighlight: "ਹਰ ਗਾਹਕ ਨੂੰ",
  heroTitleEnd: "ਵਾਪਸ ਲਿਆਓ।",
  createBusinessAccount: "ਬਿਜ਼ਨਸ ਖਾਤਾ ਬਣਾਓ",
  signInNow: "ਹੁਣੇ ਸਾਈਨ ਇਨ ਕਰੋ",
  switchPortal: "ਪੋਰਟਲ ਬਦਲੋ",
  signOut: "ਸਾਈਨ ਆਊਟ",
  alerts: "ਅਲਰਟ",
  allowNotificationsBtn: "ਨੋਟੀਫਿਕੇਸ਼ਨ ਚਾਲੂ ਕਰੋ",
  signInHeading: "ਆਪਣੇ ਖਾਤੇ ਵਿੱਚ ਸਾਈਨ ਇਨ ਕਰੋ",
  sendOtpButton: "OTP ਭੇਜੋ",
  thankYouShopping: "ਖਰੀਦਦਾਰੀ ਲਈ ਧੰਨਵਾਦ!",
  printSaveBill: "ਬਿੱਲ ਪ੍ਰਿੰਟ / PDF ਸੇਵ",
  grandTotal: "ਕੁੱਲ ਰਕਮ",
  chooseLanguage: "ਭਾਸ਼ਾ",
};

const OR: Partial<TranslationCatalog> = {
  navHowItHelps: "କିପରି ସାହାଯ୍ୟ କରେ",
  navBusinesses: "ବ୍ୟବସାୟ",
  navPlans: "ପ୍ଲାନ୍",
  navHelp: "ସାହାଯ୍ୟ",
  logIn: "ଲଗ୍ ଇନ୍",
  getStarted: "ଆରମ୍ଭ କରନ୍ତୁ",
  heroTitleStart: "ଆପଣଙ୍କ ଦୋକାନ ସ୍ମାର୍ଟ ଭାବେ ଚଲାନ୍ତୁ।",
  heroTitleHighlight: "ପ୍ରତ୍ୟେକ ଗ୍ରାହକଙ୍କୁ",
  heroTitleEnd: "ଫେରାଇ ଆଣନ୍ତୁ।",
  createBusinessAccount: "ବିଜନେସ୍ ଆକାଉଣ୍ଟ ଖୋଲନ୍ତୁ",
  signInNow: "ଏବେ ସାଇନ୍ ଇନ୍ କରନ୍ତୁ",
  switchPortal: "ପୋର୍ଟାଲ୍ ବଦଳାନ୍ତୁ",
  signOut: "ସାଇନ୍ ଆଉଟ୍",
  alerts: "ଆଲର୍ଟ",
  thankYouShopping: "କିଣାକିଣି ପାଇଁ ଧନ୍ୟବାଦ!",
  grandTotal: "ମୋଟ ରାଶି",
  chooseLanguage: "ଭାଷା",
};

const UR: Partial<TranslationCatalog> = {
  navHowItHelps: "کیسے مدد کرتا ہے",
  navBusinesses: "کاروبار",
  navPlans: "پلانز",
  navHelp: "مدد",
  logIn: "لاگ ان",
  getStarted: "شروع کریں",
  heroTitleStart: "اپنی دکان اسمارٹ طریقے سے چلائیں۔",
  heroTitleHighlight: "ہر گاہک کو",
  heroTitleEnd: "واپس لائیں۔",
  createBusinessAccount: "بزنس اکاؤنٹ بنائیں",
  signInNow: "ابھی سائن ان کریں",
  switchPortal: "پورٹل تبدیل کریں",
  signOut: "سائن آؤٹ",
  alerts: "الرٹس",
  allowNotificationsBtn: "نوٹیفکیشنز آن کریں",
  signInHeading: "اپنے اکاؤنٹ میں سائن ان کریں",
  sendOtpButton: "OTP بھیجیں",
  thankYouShopping: "خریداری کا شکریہ!",
  printSaveBill: "بل پرنٹ / PDF محفوظ کریں",
  grandTotal: "کل رقم",
  chooseLanguage: "زبان",
};

const TRANSLATIONS: Record<string, Partial<TranslationCatalog>> = {
  en: EN,
  te: TE,
  hi: HI,
  ta: TA,
  ml: ML,
  kn: KN,
  mr: MR,
  bn: BN,
  gu: GU,
  pa: PA,
  or: OR,
  ur: UR,
  // Related/regional languages inherit Hindi/Bengali/Marathi fallback where helpful before English
  as: BN,
  ne: HI,
  mai: HI,
  doi: HI,
  kok: MR,
  brx: HI,
  sa: HI,
};

export const SIDEBAR_LABEL_TRANSLATIONS: Partial<
  Record<LanguageCode, Record<string, string>>
> = {
  te: {
    "Approvals & Businesses": "అనుమతులు & వ్యాపారాలు",
    "Custom Client Desk": "కస్టమ్ క్లయింట్ డెస్క్",
    "AI Admin Guide": "AI అడ్మిన్ గైడ్",
    "OTP & Messaging": "OTP & మెసేజింగ్",
    "Platform Analytics": "ప్లాట్‌ఫారమ్ అనలిటిక్స్",
    "Customer Monitoring": "కస్టమర్ మానిటరింగ్",
    "Subscriptions & Plans": "సబ్‌స్క్రిప్షన్లు & ప్లాన్లు",
    "Support & Audit Logs": "సపోర్ట్ & ఆడిట్ లాగ్స్",
    "Overview": "ఓవర్‌వ్యూ",
    "POS Billing": "POS బిల్లింగ్",
    "Inventory & Batches": "స్టాక్ & బ్యాచ్‌లు",
    "Inventory": "స్టాక్",
    "Variants & Stock": "రకాలు & స్టాక్",
    "Batches & Inventory": "బ్యాచ్‌లు & స్టాక్",
    "Stock & Ingredients": "స్టాక్ & పదార్థాలు",
    "Expiry Alert Centre": "ఎక్స్‌పైరీ అలర్ట్ కేంద్రం",
    "Expiry Alerts": "ఎక్స్‌పైరీ అలర్ట్‌లు",
    "Suppliers & Purchases": "సప్లయర్లు & కొనుగోళ్లు",
    "Purchases & Suppliers": "కొనుగోళ్లు & సప్లయర్లు",
    "Customer Bookings": "కస్టమర్ బుకింగ్స్",
    "Appointments & Services": "అపాయింట్‌మెంట్లు & సర్వీసులు",
    "Vehicles & Wash Log": "వాహనాలు & వాష్ లాగ్",
    "Rewards Card Rules": "రివార్డ్ కార్డ్ నియమాలు",
    "Loyalty & Coupons": "లాయల్టీ & కూపన్లు",
    "Loyalty & Birthday Offers": "లాయల్టీ & పుట్టినరోజు ఆఫర్లు",
    "Loyalty QR & Coupons": "లాయల్టీ QR & కూపన్లు",
    "Expenses & Profit": "ఖర్చులు & లాభం",
    "Expenses": "ఖర్చులు",
    "Customers CRM": "కస్టమర్లు CRM",
    "Campaigns & Offers": "క్యాంపెయిన్లు & ఆఫర్లు",
    "Offers & Campaigns": "ఆఫర్లు & క్యాంపెయిన్లు",
    "AI Assistant": "AI అసిస్టెంట్",
    "AI Business Assistant": "AI బిజినెస్ అసిస్టెంట్",
    "Subscription & Plan": "సబ్‌స్క్రిప్షన్ & ప్లాన్",
    "Business & Branches": "బిజినెస్ & బ్రాంచీలు",
    "Business Settings": "బిజినెస్ సెట్టింగ్స్",
    "Staff & Permissions": "స్టాఫ్ & అనుమతులు",
    "Trainers & Staff": "ట్రైనర్లు & స్టాఫ్",
    "Members & Attendance": "సభ్యులు & హాజరు",
    "Medicines & Compliance": "మందులు & నియంత్రణ",
    "Gym Memberships": "జిమ్ మెంబర్‌షిప్‌లు",
    "Pharmacy Controls": "ఫార్మసీ నియంత్రణలు",
    "Billing & Plans": "బిల్లింగ్ & ప్లాన్లు",
    "Home": "హోమ్",
    "My Loyalty QR": "నా లాయల్టీ QR",
    "Bookings & Orders": "బుకింగ్స్ & ఆర్డర్లు",
    "Offers & Receipts": "ఆఫర్లు & రసీదులు",
  },
  hi: {
    "Approvals & Businesses": "स्वीकृति और व्यवसाय",
    "Custom Client Desk": "कस्टम क्लाइंट डेस्क",
    "AI Admin Guide": "AI एडमिन गाइड",
    "OTP & Messaging": "OTP और मैसेजिंग",
    "Platform Analytics": "प्लेटफ़ॉर्म एनालिटिक्स",
    "Customer Monitoring": "ग्राहक निगरानी",
    "Subscriptions & Plans": "सब्सक्रिप्शन और प्लान",
    "Support & Audit Logs": "सपोर्ट और ऑडिट लॉग",
    "Overview": "ओवरव्यू",
    "POS Billing": "POS बिलिंग",
    "Inventory & Batches": "स्टॉक और बैच",
    "Inventory": "स्टॉक",
    "Variants & Stock": "वैरिएंट और स्टॉक",
    "Batches & Inventory": "बैच और स्टॉक",
    "Stock & Ingredients": "स्टॉक और सामग्री",
    "Expiry Alert Centre": "एक्सपायरी अलर्ट केंद्र",
    "Expiry Alerts": "एक्सपायरी अलर्ट",
    "Suppliers & Purchases": "सप्लायर और खरीद",
    "Purchases & Suppliers": "खरीद और सप्लायर",
    "Customer Bookings": "ग्राहक बुकिंग",
    "Appointments & Services": "अपॉइंटमेंट और सेवाएं",
    "Vehicles & Wash Log": "वाहन और वॉश लॉग",
    "Rewards Card Rules": "रिवॉर्ड कार्ड नियम",
    "Loyalty & Coupons": "लॉयल्टी और कूपन",
    "Loyalty & Birthday Offers": "लॉयल्टी और जन्मदिन ऑफर",
    "Loyalty QR & Coupons": "लॉयल्टी QR और कूपन",
    "Expenses & Profit": "खर्च और मुनाफा",
    "Expenses": "खर्च",
    "Customers CRM": "ग्राहक CRM",
    "Campaigns & Offers": "कैंपेन और ऑफर",
    "Offers & Campaigns": "ऑफर और कैंपेन",
    "AI Assistant": "AI असिस्टेंट",
    "AI Business Assistant": "AI बिज़नेस असिस्टेंट",
    "Subscription & Plan": "सब्सक्रिप्शन और प्लान",
    "Business & Branches": "बिज़नेस और शाखाएं",
    "Business Settings": "बिज़नेस सेटिंग्स",
    "Staff & Permissions": "स्टाफ और अनुमतियां",
    "Trainers & Staff": "ट्रेनर और स्टाफ",
    "Members & Attendance": "सदस्य और उपस्थिति",
    "Medicines & Compliance": "दवाइयां और नियम",
    "Gym Memberships": "जिम मेंबरशिप",
    "Pharmacy Controls": "फार्मेसी नियंत्रण",
    "Billing & Plans": "बिलिंग और प्लान",
    "Home": "होम",
    "My Loyalty QR": "मेरा लॉयल्टी QR",
    "Bookings & Orders": "बुकिंग और ऑर्डर",
    "Offers & Receipts": "ऑफर और रसीदें",
  },
  ta: {
    "Overview": "கண்ணோட்டம்",
    "POS Billing": "POS பில்லிங்",
    "Inventory & Batches": "சரக்கு & பேட்ச்கள்",
    "Inventory": "சரக்கு",
    "Variants & Stock": "வகைகள் & சரக்கு",
    "Expiry Alert Centre": "காலாவதி எச்சரிக்கை",
    "Suppliers & Purchases": "சப்ளையர் & கொள்முதல்",
    "Customer Bookings": "வாடிக்கையாளர் முன்பதிவு",
    "Appointments & Services": "நேர ஒதுக்கீடு & சேவைகள்",
    "Vehicles & Wash Log": "வாகனங்கள் & வாஷ் பதிவு",
    "Rewards Card Rules": "ரிவார்டு கார்டு விதிகள்",
    "Loyalty & Coupons": "லாயல்டி & கூப்பன்கள்",
    "Expenses & Profit": "செலவுகள் & லாபம்",
    "Customers CRM": "வாடிக்கையாளர் CRM",
    "Campaigns & Offers": "பிரச்சாரம் & சலுகைகள்",
    "Offers & Campaigns": "சலுகைகள்",
    "AI Assistant": "AI உதவியாளர்",
    "Subscription & Plan": "சந்தா & திட்டம்",
    "Business & Branches": "வணிகம் & கிளைகள்",
    "Staff & Permissions": "ஊழியர்கள் & அனுமதி",
    "Business Settings": "வணிக அமைப்புகள்",
  },
  ml: {
    "Overview": "അവലോകനം",
    "POS Billing": "POS ബില്ലിംഗ്",
    "Inventory & Batches": "സ്റ്റോക്ക് & ബാച്ചുകൾ",
    "Inventory": "സ്റ്റോക്ക്",
    "Vehicles & Wash Log": "വാഹനങ്ങളും വാഷ് ലോഗും",
    "Rewards Card Rules": "റിവാർഡ് കാർഡ് നിയമങ്ങൾ",
    "Expenses & Profit": "ചെലവുകളും ലാഭവും",
    "Customers CRM": "ഉപഭോക്താക്കൾ CRM",
    "Campaigns & Offers": "ക്യാമ്പെയ്നുകളും ഓഫറുകളും",
    "Offers & Campaigns": "ഓഫറുകൾ",
    "AI Assistant": "AI അസിസ്റ്റന്റ്",
    "Subscription & Plan": "സബ്സ്ക്രിപ്ഷൻ & പ്ലാൻ",
    "Business & Branches": "ബിസിനസ്സും ശാഖകളും",
    "Staff & Permissions": "സ്റ്റാഫ് & അനുമതികൾ",
    "Business Settings": "ബിസിനസ് ക്രമീകരണങ്ങൾ",
  },
  kn: {
    "Overview": "ಅವಲೋಕನ",
    "POS Billing": "POS ಬಿಲ್ಲಿಂಗ್",
    "Inventory & Batches": "ಸ್ಟಾಕ್ & ಬ್ಯಾಚ್‌ಗಳು",
    "Vehicles & Wash Log": "ವಾಹನಗಳು & ವಾಶ್ ಲಾಗ್",
    "Rewards Card Rules": "ರಿವಾರ್ಡ್ ಕಾರ್ಡ್ ನಿಯಮಗಳು",
    "Expenses & Profit": "ವೆಚ್ಚ & ಲಾಭ",
    "Customers CRM": "ಗ್ರಾಹಕರು CRM",
    "Campaigns & Offers": "ಪ್ರಚಾರ & ಆಫರ್‌ಗಳು",
    "Offers & Campaigns": "ಆಫರ್‌ಗಳು",
    "AI Assistant": "AI ಸಹಾಯಕ",
    "Subscription & Plan": "ಚಂದಾದಾರಿಕೆ & ಪ್ಲಾನ್",
    "Business & Branches": "ವ್ಯಾಪಾರ & ಶಾಖೆಗಳು",
    "Staff & Permissions": "ಸಿಬ್ಬಂದಿ & ಅನುಮತಿಗಳು",
    "Business Settings": "ಬ್ಯುಸಿನೆಸ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
  },
};

// Built-in instant phrases (0ms) for Dashboard KPIs, buttons, badges & statuses
export const COMMON_UI_PHRASES: Partial<
  Record<LanguageCode, Record<string, string>>
> = {
  te: {
    "Online": "ఆన్‌లైన్",
    "Offline": "ఆఫ్‌లైన్",
    "Approved": "ఆమోదించబడింది",
    "Pending": "పెండింగ్",
    "Business Owner": "బిజినెస్ ఓనర్",
    "Business Owner (Vendor)": "బిజినెస్ ఓనర్ (వెండర్)",
    "TODAY'S SALES": "నేటి అమ్మకాలు",
    "Today's Sales": "నేటి అమ్మకాలు",
    "MONTHLY SALES": "నెలవారీ అమ్మకాలు",
    "Monthly Sales": "నెలవారీ అమ్మకాలు",
    "YEARLY SALES / CUSTOMERS": "వార్షిక అమ్మకాలు / కస్టమర్లు",
    "Open POS": "POS తెరవండి",
    "+ Add Business": "+ కొత్త బిజినెస్",
    "Pay / View Billing": "పే / బిల్లింగ్ చూడండి",
    "Configure Business": "బిజినెస్ సెట్టింగ్స్",
    "Onboarding Checklist": "ఆన్‌బోర్డింగ్ చెక్‌లిస్ట్",
    "Complete your store setup before daily billing": "రోజువారీ బిల్లింగ్‌కు ముందు మీ షాప్ సెటప్ పూర్తి చేయండి",
    "Car Wash Workspace": "కార్ వాష్ వర్క్‌స్పేస్",
    "Vehicle Records, Wash History & Rewards": "వాహన వివరాలు, వాష్ హిస్టరీ & రివార్డులు",
    "Verified LocalLoop Business (Subscribed)": "ధృవీకరించబడిన LocalLoop బిజినెస్",
    "AI Help": "AI సహాయం",
    "Ask": "అడగండి",
    "0 total bills recorded": "మొత్తం 0 బిల్లులు నమోదయ్యాయి",
    "0 customers (0 returning)": "0 కస్టమర్లు (0 రెగ్యులర్)",
  },
  hi: {
    "Online": "ऑनलाइन",
    "Offline": "ऑफ़लाइन",
    "Approved": "स्वीकृत",
    "Pending": "लंबित",
    "Business Owner": "बिज़नेस ओनर",
    "Business Owner (Vendor)": "बिज़नेस ओनर (विक्रेता)",
    "TODAY'S SALES": "आज की बिक्री",
    "Today's Sales": "आज की बिक्री",
    "MONTHLY SALES": "मासिक बिक्री",
    "Monthly Sales": "मासिक बिक्री",
    "YEARLY SALES / CUSTOMERS": "वार्षिक बिक्री / ग्राहक",
    "Open POS": "POS खोलें",
    "+ Add Business": "+ नया बिज़नेस जोड़ें",
    "Pay / View Billing": "बिलिंग देखें / भुगतान करें",
    "Configure Business": "बिज़नेस सेटअप करें",
    "Onboarding Checklist": "सेटअप चेकलिस्ट",
    "Complete your store setup before daily billing": "दैनिक बिलिंग से पहले अपना स्टोर सेटअप पूरा करें",
    "Car Wash Workspace": "कार वॉश वर्कस्पेस",
    "Vehicle Records, Wash History & Rewards": "वाहन रिकॉर्ड, वॉश हिस्ट्री और रिवॉर्ड्स",
    "Verified LocalLoop Business (Subscribed)": "सत्यापित LocalLoop बिज़नेस",
    "AI Help": "AI मदद",
    "Ask": "पूछें",
  },
};

export function translateExactPhrase(
  lang: LanguageCode,
  text: string
): string | null {
  if (lang === "en") return text;
  return (
    COMMON_UI_PHRASES[lang]?.[text] ??
    SIDEBAR_LABEL_TRANSLATIONS[lang]?.[text] ??
    null
  );
}

export function getTranslation(
  lang: LanguageCode,
  key: keyof TranslationCatalog
): string {
  const dict = TRANSLATIONS[lang];
  return dict?.[key] ?? EN[key];
}

export function translateSidebarLabel(lang: LanguageCode, label: string): string {
  if (lang === "en") return label;
  const direct = SIDEBAR_LABEL_TRANSLATIONS[lang]?.[label];
  if (direct) return direct;
  // Fall back to Hindi for Devanagari regional languages if matched
  if (lang === "ne" || lang === "mai" || lang === "doi" || lang === "brx" || lang === "sa") {
    return SIDEBAR_LABEL_TRANSLATIONS.hi?.[label] ?? label;
  }
  return label;
}
