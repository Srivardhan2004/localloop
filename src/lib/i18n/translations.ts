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
    "Purchases & Suppliers": "కొనుగోళ్లు & సప్లయర్లు",
    "Expenses": "ఖర్చులు",
    "Expiry Alerts": "ఎక్స్‌పైరీ అలర్ట్‌లు",
    "Customers CRM": "కస్టమర్లు CRM",
    "Loyalty QR & Coupons": "లాయల్టీ QR & కూపన్లు",
    "Offers & Campaigns": "ఆఫర్లు & క్యాంపెయిన్లు",
    "Staff & Permissions": "స్టాఫ్ & అనుమతులు",
    "Services & Bookings": "సర్వీసులు & బుకింగ్స్",
    "Gym Memberships": "జిమ్ మెంబర్‌షిప్‌లు",
    "Pharmacy Controls": "ఫార్మసీ నియంత్రణలు",
    "Business Settings": "బిజినెస్ సెట్టింగ్స్",
    "Billing & Plans": "బిల్లింగ్ & ప్లాన్లు",
    "AI Business Assistant": "AI బిజినెస్ అసిస్టెంట్",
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
    "Purchases & Suppliers": "खरीद और सप्लायर",
    "Expenses": "खर्च",
    "Expiry Alerts": "एक्सपायरी अलर्ट",
    "Customers CRM": "ग्राहक CRM",
    "Loyalty QR & Coupons": "लॉयल्टी QR और कूपन",
    "Offers & Campaigns": "ऑफर और कैंपेन",
    "Staff & Permissions": "स्टाफ और अनुमतियां",
    "Services & Bookings": "सेवाएं और बुकिंग",
    "Gym Memberships": "जिम मेंबरशिप",
    "Pharmacy Controls": "फार्मेसी नियंत्रण",
    "Business Settings": "बिज़नेस सेटिंग्स",
    "Billing & Plans": "बिलिंग और प्लान",
    "AI Business Assistant": "AI बिज़नेस असिस्टेंट",
    "Home": "होम",
    "My Loyalty QR": "मेरा लॉयल्टी QR",
    "Bookings & Orders": "बुकिंग और ऑर्डर",
    "Offers & Receipts": "ऑफर और रसीदें",
  },
  ta: {
    "Overview": "கண்ணோட்டம்",
    "POS Billing": "POS பில்லிங்",
    "Inventory & Batches": "சரக்கு & பேட்ச்கள்",
    "Customers CRM": "வாடிக்கையாளர் CRM",
    "Offers & Campaigns": "சலுகைகள்",
    "Staff & Permissions": "ஊழியர்கள் & அனுமதி",
    "Business Settings": "வணிக அமைப்புகள்",
  },
  ml: {
    "Overview": "അവലോകനം",
    "POS Billing": "POS ബില്ലിംഗ്",
    "Inventory & Batches": "സ്റ്റോക്ക് & ബാച്ചുകൾ",
    "Customers CRM": "ഉപഭോക്താക്കൾ CRM",
    "Offers & Campaigns": "ഓഫറുകൾ",
    "Staff & Permissions": "സ്റ്റാഫ് & അനുമതികൾ",
    "Business Settings": "ബിസിനസ് ക്രമീകരണങ്ങൾ",
  },
  kn: {
    "Overview": "ಅವಲೋಕನ",
    "POS Billing": "POS ಬಿಲ್ಲಿಂಗ್",
    "Inventory & Batches": "ಸ್ಟಾಕ್ & ಬ್ಯಾಚ್‌ಗಳು",
    "Customers CRM": "ಗ್ರಾಹಕರು CRM",
    "Offers & Campaigns": "ಆಫರ್‌ಗಳು",
    "Staff & Permissions": "ಸಿಬ್ಬಂದಿ & ಅನುಮತಿಗಳು",
    "Business Settings": "ಬ್ಯುಸಿನೆಸ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳು",
  },
};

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
