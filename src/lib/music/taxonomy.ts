import type { DecadeSlug, GenreSlug, LanguageSlug, PartyMoodSlug } from "@/types/music";

export interface DecadeMeta {
  slug: DecadeSlug;
  label: string;
  shortLabel: string;
  startYear: number;
  endYear: number;
  tagline: string;
  gradient: string;
  searchSeeds: string[];
}

export interface LanguageMeta {
  slug: LanguageSlug;
  name: string;
  nativeName: string;
  regionLabel: string;
  regionGroup: "india" | "world";
  countryCode: string;
  gradient: string;
  searchSeeds: string[];
}

export interface GenreMeta {
  slug: GenreSlug;
  name: string;
  description: string;
  accent: string;
  searchSeeds: string[];
}

export interface PartyMoodMeta {
  slug: PartyMoodSlug;
  name: string;
  emoji: string;
  description: string;
  energy: string;
  gradient: string;
  defaultHookMode: boolean;
  searchSeeds: string[];
}

export const DECADES: DecadeMeta[] = [
  {
    slug: "1930-1959",
    label: "1930 – 1959",
    shortLabel: "Golden Cinema Dawn",
    startYear: 1930,
    endYear: 1959,
    tagline: "K.L. Saigal, Pankaj Mullick, Mukesh, early Lata & Rafi, Frank Sinatra & rock 'n' roll",
    gradient: "from-stone-600/80 via-amber-800/70 to-zinc-900/90",
    searchSeeds: ["kl saigal", "awaara mukesh", "pyaasa geeta dutt", "frank sinatra nat king cole"],
  },
  {
    slug: "1960-1969",
    label: "1960 – 1969",
    shortLabel: "60s Classic Cinema",
    startYear: 1960,
    endYear: 1969,
    tagline: "Mohammed Rafi, Asha Bhosle, Shammi Kapoor era, R.D. Burman & The Beatles",
    gradient: "from-amber-700/80 via-yellow-700/70 to-stone-900/90",
    searchSeeds: ["mohammed rafi 1960s hits", "asha bhosle op nayyar", "shammi kapoor classic songs", "the beatles 1960s"],
  },
  {
    slug: "1970-1979",
    label: "1970 – 1979",
    shortLabel: "70s Legends & Disco",
    startYear: 1970,
    endYear: 1979,
    tagline: "Kishore Kumar, R.D. Burman, Ilaiyaraaja, Laxmikant-Pyarelal, ABBA & Queen",
    gradient: "from-orange-600/80 via-red-700/70 to-zinc-900/90",
    searchSeeds: ["kishore kumar rd burman 70s", "lata mangeshkar 70s", "ilaiyaraaja 70s hits", "queen abba bee gees 70s"],
  },
  {
    slug: "1980-1989",
    label: "1980 – 1989",
    shortLabel: "80s Retro & Synth",
    startYear: 1980,
    endYear: 1989,
    tagline: "Bappi Lahiri disco, S.P. Balasubrahmanyam, Jagjit Singh, Ilaiyaraaja & 80s pop",
    gradient: "from-pink-700/80 via-rose-700/70 to-purple-950/90",
    searchSeeds: ["bappi lahiri 80s disco", "sp balasubrahmanyam ilaiyaraaja 80s", "jagjit singh ghazals", "michael jackson madonna 80s"],
  },
  {
    slug: "1990-1999",
    label: "1990 – 1999",
    shortLabel: "90s Nostalgia",
    startYear: 1990,
    endYear: 1999,
    tagline: "Golden Bollywood cassettes, A.R. Rahman, Indipop, grunge & 90s R&B",
    gradient: "from-rose-600/80 via-fuchsia-700/70 to-indigo-900/90",
    searchSeeds: ["90s bollywood hits", "kumar sanu alka yagnik 90s", "ar rahman 90s", "90s pop rock hits"],
  },
  {
    slug: "2000-2009",
    label: "2000 – 2009",
    shortLabel: "2000s Hits",
    startYear: 2000,
    endYear: 2009,
    tagline: "Iconic club bangers, Emraan Hashmi era, Punjabi & Y2K pop",
    gradient: "from-amber-500/80 via-orange-600/70 to-rose-900/90",
    searchSeeds: ["2000s bollywood party", "kk shaan sonu nigam 2000s", "atif aslam 2000s", "2000s hip hop pop"],
  },
  {
    slug: "2010-2019",
    label: "2010 – 2019",
    shortLabel: "2010s Favorites",
    startYear: 2010,
    endYear: 2019,
    tagline: "EDM festivals, Arijit ballads, Honey Singh & Peak Bollywood",
    gradient: "from-cyan-500/80 via-blue-600/70 to-purple-900/90",
    searchSeeds: ["arijit singh hits", "badshah yo yo honey singh", "pritam 2010s", "avicii calvin harris edm"],
  },
  {
    slug: "2020-2026",
    label: "2020 – 2026",
    shortLabel: "2020–2026 Hits",
    startYear: 2020,
    endYear: 2026,
    tagline: "Viral Punjabi wave, Afro-pop, Desi Hip-Hop & fresh cinema releases",
    gradient: "from-violet-600/80 via-purple-600/70 to-fuchsia-900/90",
    searchSeeds: ["diljit dosanjh karan aujla", "anirudh ravichander hits", "new bollywood 2025", "the weeknd dua lipa 2024"],
  },
];

export const LANGUAGES: LanguageMeta[] = [
  // Indian States & Regional Cinema Languages (deep multi-era seeds from 1950s to 2026)
  {
    slug: "hindi",
    name: "Hindi",
    nativeName: "हिन्दी",
    regionLabel: "Pan-India / North",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-pink-500 to-purple-600",
    searchSeeds: [
      "arijit singh", "pritam bollywood", "kishore kumar",
      "kumar sanu", "shreya ghoshal", "mohammed rafi",
      "sonu nigam", "vishal shekhar", "atif aslam",
      "sachin jigar", "mithoon", "rd burman",
    ],
  },
  {
    slug: "punjabi",
    name: "Punjabi",
    nativeName: "ਪੰਜਾਬੀ",
    regionLabel: "Punjab / Chandigarh",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-amber-500 to-red-600",
    searchSeeds: [
      "diljit dosanjh", "karan aujla", "sidhu moose wala",
      "ap dhillon", "shubh punjabi", "ammy virk",
      "guru randhawa", "satinder sartaaj", "gurdas maan",
      "b praak", "harrdy sandhu", "jassie gill",
    ],
  },
  {
    slug: "tamil",
    name: "Tamil",
    nativeName: "தமிழ்",
    regionLabel: "Tamil Nadu / Puducherry",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-emerald-500 to-teal-700",
    searchSeeds: [
      "anirudh ravichander tamil", "ar rahman tamil", "ilaiyaraaja tamil",
      "yuvan shankar raja", "harris jayaraj", "gv prakash kumar",
      "santhosh narayanan", "sp balasubrahmanyam tamil", "karthik tamil",
    ],
  },
  {
    slug: "telugu",
    name: "Telugu",
    nativeName: "తెలుగు",
    regionLabel: "Andhra Pradesh / Telangana",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-orange-500 to-pink-600",
    searchSeeds: [
      "devi sri prasad telugu", "thaman s telugu", "mm keeravaani",
      "sid sriram telugu", "anirudh telugu", "mickey j meyer",
      "mani sharma", "ilaiyaraaja telugu", "ghantasala telugu",
    ],
  },
  {
    slug: "malayalam",
    name: "Malayalam",
    nativeName: "മലയാളം",
    regionLabel: "Kerala / Lakshadweep",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-teal-500 to-cyan-700",
    searchSeeds: [
      "sushin shyam", "vineeth sreenivasan", "kj yesudas malayalam",
      "gopi sundar malayalam", "shaan rahman", "vidyasagar malayalam",
      "hesham abdul wahab", "ks chithra malayalam", "johnson master",
    ],
  },
  {
    slug: "kannada",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    regionLabel: "Karnataka",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-yellow-500 to-orange-600",
    searchSeeds: [
      "ravi basrur", "arjun janya", "vijay prakash kannada",
      "puneeth rajkumar", "rajesh krishnan kannada", "charan raj kannada",
      "mano murthy", "hamsalekha", "dr rajkumar kannada",
    ],
  },
  {
    slug: "bengali",
    name: "Bengali",
    nativeName: "বাংলা",
    regionLabel: "West Bengal / Tripura",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-rose-500 to-violet-700",
    searchSeeds: [
      "anupam roy", "nachiketa chakraborty", "hemanta mukherjee",
      "fossils bengali", "manna dey bengali", "anjan dutt",
      "rupam islam", "shreya ghoshal bengali", "rabindra sangeet",
    ],
  },
  {
    slug: "marathi",
    name: "Marathi",
    nativeName: "मराठी",
    regionLabel: "Maharashtra",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-orange-600 to-amber-700",
    searchSeeds: [
      "sanju rathod gulabi sadi", "sairat zingaat", "avadhoot gupte",
      "ajay gogavale marathi", "swapnil bandodkar", "adarsh shinde",
      "vaishali samant", "bela shende", "katyar kaljat ghusali",
      "natarang ajay atul", "saleel kulkarni", "sudhir phadke",
      "nick shinde marathi", "ved marathi ajay atul", "shankar mahadevan marathi",
    ],
  },
  {
    slug: "gujarati",
    name: "Gujarati",
    nativeName: "ગુજરાતી",
    regionLabel: "Gujarat",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-fuchsia-500 to-amber-600",
    searchSeeds: [
      "jigardan gadhvi", "kirtidan gadhvi", "aditya gadhvi",
      "kinjal dave", "geeta rabari", "osman mir",
      "sachin jigar gujarati", "parthiv gohil gujarati", "praful dave",
    ],
  },
  {
    slug: "bhojpuri",
    name: "Bhojpuri",
    nativeName: "भोजपुरी",
    regionLabel: "Bihar / Eastern UP",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-red-500 to-rose-700",
    searchSeeds: [
      "pawan singh bhojpuri", "khesari lal yadav", "ritesh pandey bhojpuri",
      "neelkamal singh", "shilpi raj", "manoj tiwari bhojpuri",
      "dinesh lal yadav", "arvind akela kallu", "sharda sinha bhojpuri",
    ],
  },
  {
    slug: "haryanvi",
    name: "Haryanvi",
    nativeName: "हरियाणवी",
    regionLabel: "Haryana / NCR",
    regionGroup: "india",
    countryCode: "in",
    gradient: "from-lime-600 to-emerald-700",
    searchSeeds: [
      "sapna choudhary", "renuka panwar", "masoom sharma",
      "dhanda nyoliwala", "khasA aala chahar", "gulzaar chhaniwala",
      "pranjal dahiya", "raju punjabi", "amit saini rohtakiya",
    ],
  },
  { slug: "rajasthani", name: "Rajasthani", nativeName: "राजस्थानी", regionLabel: "Rajasthan", regionGroup: "india", countryCode: "in", gradient: "from-amber-600 to-rose-600", searchSeeds: ["mame khan", "swaroop khan", "seema mishra rajasthani", "ilA arun rajasthani", "kutle khan", "rapperiya baalam"] },
  { slug: "odia", name: "Odia", nativeName: "ଓଡ଼ିଆ", regionLabel: "Odisha", regionGroup: "india", countryCode: "in", gradient: "from-cyan-600 to-blue-700", searchSeeds: ["humane sagar", "aseema panda", "mantu chhuria", "ira mohanty", "akshaya mohanty", "kuldeep pattanaik"] },
  { slug: "assamese", name: "Assamese", nativeName: "অসমীয়া", regionLabel: "Assam / Northeast", regionGroup: "india", countryCode: "in", gradient: "from-green-600 to-teal-700", searchSeeds: ["zubeen garg", "papon assamese", "bhupen hazarika", "shankuraj konwar", "bishrut saikia", "khagen mahanta"] },
  { slug: "kashmiri", name: "Kashmiri", nativeName: "کٲشُر", regionLabel: "Jammu & Kashmir", regionGroup: "india", countryCode: "in", gradient: "from-sky-500 to-indigo-700", searchSeeds: ["ali saffudin", "kailash mehra kashmiri", "rokh posh kashmiri", "raj begum kashmiri", "waheed jeelani", "yawar abdal"] },
  { slug: "konkani", name: "Konkani", nativeName: "कोंकणी", regionLabel: "Goa / Konkan Coast", regionGroup: "india", countryCode: "in", gradient: "from-teal-500 to-blue-600", searchSeeds: ["lorna konkani", "remo fernandes konkani", "hema sardesai konkani", "chris perry konkani", "ulhas buyao"] },
  { slug: "manipuri", name: "Manipuri", nativeName: "মৈতৈলোন্", regionLabel: "Manipur / Northeast", regionGroup: "india", countryCode: "in", gradient: "from-indigo-500 to-purple-700", searchSeeds: ["tapta manipuri", "manipuri folk", "lai haraoba manipuri", "imphal talkies"] },
  { slug: "nepali", name: "Nepali", nativeName: "नेपाली", regionLabel: "Sikkim / Darjeeling / Nepal", regionGroup: "india", countryCode: "in", gradient: "from-rose-600 to-red-700", searchSeeds: ["sajjan raj vaidya", "bipul chettri", "narayan gopal", "adrian pradhan", "albatross nepal", "swoopna suman"] },
  { slug: "urdu", name: "Urdu", nativeName: "اردو", regionLabel: "Ghazal / Sufi / Classical", regionGroup: "india", countryCode: "in", gradient: "from-purple-600 to-slate-800", searchSeeds: ["nusrat fateh ali khan", "mehdi hassan", "jagjit singh ghazal", "ghulam ali", "farida khanum", "abida parveen"] },
  { slug: "tulu", name: "Tulu", nativeName: "ತುಳು", regionLabel: "Coastal Karnataka / Tulunadu", regionGroup: "india", countryCode: "in", gradient: "from-emerald-600 to-cyan-700", searchSeeds: ["manikanth kadri tulu", "tulu movie", "chaali polilu tulu"] },
  { slug: "maithili", name: "Maithili", nativeName: "मैथिली", regionLabel: "Mithila / Bihar", regionGroup: "india", countryCode: "in", gradient: "from-amber-500 to-pink-600", searchSeeds: ["maithili thakur", "vidyapati maithili", "sharda sinha maithili"] },
  { slug: "sanskrit", name: "Sanskrit", nativeName: "संस्कृतम्", regionLabel: "Classical & Chants", regionGroup: "india", countryCode: "in", gradient: "from-yellow-600 to-amber-800", searchSeeds: ["pandit jasraj sanskrit", "shankar mahadevan sanskrit", "uma mohan sanskrit"] },

  // Global / World Languages
  { slug: "english", name: "English", nativeName: "English", regionLabel: "USA / UK / Global", regionGroup: "world", countryCode: "us", gradient: "from-blue-500 to-indigo-700", searchSeeds: ["the weeknd", "dua lipa", "bruno mars", "taylor swift", "billie eilish", "coldplay", "eminem", "michael jackson", "queen"] },
  { slug: "spanish", name: "Spanish", nativeName: "Español", regionLabel: "Spain & Latin America", regionGroup: "world", countryCode: "es", gradient: "from-red-500 to-amber-600", searchSeeds: ["bad bunny", "karol g", "shakira", "j balvin", "rosalia", "luis fonsi"] },
  { slug: "korean", name: "Korean", nativeName: "한국어", regionLabel: "South Korea (K-Pop)", regionGroup: "world", countryCode: "kr", gradient: "from-pink-500 to-indigo-600", searchSeeds: ["bts", "blackpink", "newjeans", "stray kids", "jung kook", "iu korean"] },
  { slug: "japanese", name: "Japanese", nativeName: "日本語", regionLabel: "Japan (J-Pop / Anime)", regionGroup: "world", countryCode: "jp", gradient: "from-rose-500 to-slate-700", searchSeeds: ["yoasobi", "kenshi yonezu", "radwimps", "fujii kaze", "lisa anime", "ado japanese"] },
  { slug: "arabic", name: "Arabic", nativeName: "العربية", regionLabel: "Middle East & North Africa", regionGroup: "world", countryCode: "ae", gradient: "from-amber-500 to-emerald-700", searchSeeds: ["amr diab", "saad lamjarred", "nancy ajram", "elissa arabic", "tamer hosny", "fairouz"] },
  { slug: "french", name: "French", nativeName: "Français", regionLabel: "France / Francophone", regionGroup: "world", countryCode: "fr", gradient: "from-blue-600 to-rose-600", searchSeeds: ["stromae", "indila", "aya nakamura", "maitre gims", "edith piaf", "angele french"] },
  { slug: "portuguese", name: "Portuguese", nativeName: "Português", regionLabel: "Brazil & Portugal", regionGroup: "world", countryCode: "br", gradient: "from-green-500 to-yellow-600", searchSeeds: ["anitta", "seu jorge", "alok", "marilia mendonca", "gilberto gil"] },
  { slug: "turkish", name: "Turkish", nativeName: "Türkçe", regionLabel: "Turkey", regionGroup: "world", countryCode: "tr", gradient: "from-red-600 to-rose-800", searchSeeds: ["tarkan", "zeynep bastik", "sezen aksu", "hadise", "mabel matiz"] },
  { slug: "african", name: "Afrobeats", nativeName: "Africa", regionLabel: "Nigeria / Ghana / South Africa", regionGroup: "world", countryCode: "ng", gradient: "from-emerald-500 to-amber-600", searchSeeds: ["burna boy", "wizkid", "rema tyla", "asake", "davido", "ayra starr"] },
  { slug: "german", name: "German", nativeName: "Deutsch", regionLabel: "Germany / Austria / Switzerland", regionGroup: "world", countryCode: "de", gradient: "from-zinc-600 to-amber-700", searchSeeds: ["apache 207", "nena", "rammstein", "herbert gronemeyer", "mark forster"] },
  { slug: "international", name: "World Mix", nativeName: "Global", regionLabel: "All International", regionGroup: "world", countryCode: "gb", gradient: "from-fuchsia-500 to-blue-600", searchSeeds: ["stromae", "burna boy", "yoasobi", "bad bunny", "bts", "amr diab"] },
];

export const GENRES: GenreMeta[] = [
  { slug: "bollywood", name: "Bollywood", description: "Hindi cinema chartbusters & film soundtracks", accent: "#ec4899", searchSeeds: ["bollywood hits", "bollywood dance"] },
  { slug: "pop", name: "Pop", description: "Global & Indian pop hits", accent: "#a855f7", searchSeeds: ["pop hits", "indian pop"] },
  { slug: "hip-hop", name: "Hip-Hop", description: "Street beats, 808s & grooves", accent: "#3b82f6", searchSeeds: ["hip hop hits", "indian hip hop"] },
  { slug: "rap", name: "Rap", description: "Desi rap & global lyricists", accent: "#6366f1", searchSeeds: ["divine raftaar krsna", "rap hits"] },
  { slug: "rock", name: "Rock", description: "Classic rock & stadium anthems", accent: "#ef4444", searchSeeds: ["classic rock hits", "indian rock band"] },
  { slug: "edm", name: "EDM", description: "Mainstage festival drops", accent: "#06b6d4", searchSeeds: ["edm festival hits", "martin garrix"] },
  { slug: "house", name: "House", description: "Deep house, afro house & club mixes", accent: "#8b5cf6", searchSeeds: ["deep house club", "fred again"] },
  { slug: "punjabi-beats", name: "Punjabi Beats", description: "Bhangra drops & Punjabi trap", accent: "#f59e0b", searchSeeds: ["punjabi bhangra party", "shubh ap dhillon"] },
  { slug: "rnb", name: "R&B", description: "Silky vocals & late-night vibes", accent: "#d946ef", searchSeeds: ["rnb hits", "sza frank ocean"] },
  { slug: "indie", name: "Indie", description: "Independent artists and independently released music", accent: "#10b981", searchSeeds: ["prateek kuhad", "indie pop india", "sajjan raj vaidya"] },
  { slug: "folk", name: "Folk", description: "Regional, traditional and contemporary folk music", accent: "#d97706", searchSeeds: ["indian folk music", "rajasthani folk", "nepali folk"] },
  { slug: "soundtrack", name: "Soundtracks", description: "Music released for films, series and screen productions", accent: "#8b5cf6", searchSeeds: ["indian film soundtrack", "original motion picture soundtrack"] },
  { slug: "classical", name: "Classical", description: "Timeless ragas & instrumental mastery", accent: "#eab308", searchSeeds: ["indian classical instrumental", "zakir hussain"] },
  { slug: "retro", name: "Retro", description: "Nostalgic 90s & 2000s classics", accent: "#f43f5e", searchSeeds: ["90s retro bollywood", "retro classic hits"] },
  { slug: "party-anthems", name: "Party Anthems", description: "High-voltage crowd pleasers", accent: "#c026d3", searchSeeds: ["bollywood party anthems", "club dance hits"] },
  { slug: "romantic", name: "Romantic", description: "Love ballads & slow-dance melodies", accent: "#fb7185", searchSeeds: ["bollywood romantic songs", "love ballads"] },
  { slug: "sad-songs", name: "Sad Songs", description: "Soulful heartbreak & acoustic tears", accent: "#64748b", searchSeeds: ["arijit singh sad songs", "heartbreak hindi"] },
];

export const PARTY_MOODS: PartyMoodMeta[] = [
  {
    slug: "house-party",
    name: "House Party",
    emoji: "🪩",
    description: "Peak-hour crowd pleasers, Bollywood drops & sing-alongs",
    energy: "High Energy",
    gradient: "from-fuchsia-600 via-purple-600 to-indigo-700",
    defaultHookMode: true,
    searchSeeds: ["bollywood party anthems", "badshah punjabi party", "dua lipa calvin harris"],
  },
  {
    slug: "late-night-drive",
    name: "Late-Night Drive",
    emoji: "🌃",
    description: "Hypnotic synths, Punjabi trap & midnight highway R&B",
    energy: "Smooth Pulse",
    gradient: "from-blue-700 via-indigo-800 to-slate-900",
    defaultHookMode: false,
    searchSeeds: ["ap dhillon late night", "the weeknd after hours", "mitraz prateek kuhad"],
  },
  {
    slug: "college-party",
    name: "College Party",
    emoji: "⚡",
    description: "Desi hip-hop, EDM drops & viral festival bangers",
    energy: "Maximum Hype",
    gradient: "from-cyan-500 via-blue-600 to-violet-700",
    defaultHookMode: true,
    searchSeeds: ["divine seedhe maut", "martin garrix david guetta", "karan aujla hits"],
  },
  {
    slug: "birthday-celebration",
    name: "Birthday Celebration",
    emoji: "🎉",
    description: "Feel-good chartbusters, upbeat pop & group dance anthems",
    energy: "Upbeat Joy",
    gradient: "from-pink-500 via-rose-500 to-amber-500",
    defaultHookMode: true,
    searchSeeds: ["party hits bollywood", "bruno mars upbeat", "diljit dosanjh dance"],
  },
  {
    slug: "bollywood-night",
    name: "Bollywood Night",
    emoji: "🎬",
    description: "Non-stop Hindi cinema bangers from 90s to 2026",
    energy: "Desi Dance",
    gradient: "from-rose-600 via-pink-600 to-purple-700",
    defaultHookMode: true,
    searchSeeds: ["bollywood dance hits", "pritam party songs", "vishal dadlani bollywood"],
  },
  {
    slug: "punjabi-night",
    name: "Punjabi Night",
    emoji: "🔥",
    description: "Heavy basslines, bhangra drops & top Punjabi stars",
    energy: "Bass Heavy",
    gradient: "from-amber-500 via-orange-600 to-red-700",
    defaultHookMode: true,
    searchSeeds: ["diljit dosanjh", "karan aujla", "sidhu moose wala shubh"],
  },
  {
    slug: "chill-evening",
    name: "Chill Evening",
    emoji: "🛋️",
    description: "Warm indie, acoustic Hindi & breezy lo-fi pop",
    energy: "Laid Back",
    gradient: "from-emerald-600 via-teal-700 to-slate-900",
    defaultHookMode: false,
    searchSeeds: ["indian indie acoustic", "anuv jain prateek kuhad", "chill pop acoustic"],
  },
  {
    slug: "romantic-evening",
    name: "Romantic Evening",
    emoji: "✨",
    description: "Candlelight melodies, soulful duets & timeless love songs",
    energy: "Intimate",
    gradient: "from-rose-500 via-fuchsia-600 to-purple-900",
    defaultHookMode: false,
    searchSeeds: ["arijit singh romantic", "atif aslam love songs", "ed sheeran romantic"],
  },
  {
    slug: "workout-session",
    name: "Workout Session",
    emoji: "🏋️",
    description: "Adrenaline-pumping rap, hard EDM & fast-tempo beats",
    energy: "140+ BPM",
    gradient: "from-red-600 via-orange-600 to-zinc-900",
    defaultHookMode: true,
    searchSeeds: ["eminem workout rap", "hardwell tiesto edm", "bhaag milkha bhaag"],
  },
  {
    slug: "retro-night",
    name: "Retro Night",
    emoji: "📼",
    description: "90s & 2000s nostalgia, classic rock & evergreen sing-alongs",
    energy: "Throwback",
    gradient: "from-orange-600 via-amber-600 to-stone-900",
    defaultHookMode: true,
    searchSeeds: ["90s bollywood retro", "2000s bollywood hits", "80s 90s retro pop"],
  },
  {
    slug: "wedding-sangeet",
    name: "Sangeet",
    emoji: "💍",
    description: "Baraat bangers, couple entries, mehendi & family dance-floor hits",
    energy: "Ceremony",
    gradient: "from-amber-500 via-orange-600 to-rose-700",
    defaultHookMode: true,
    searchSeeds: ["london thumakda", "gallan goodiyaan", "nachde ne saare"],
  },
  {
    slug: "navratri-garba",
    name: "Garba / Navratri",
    emoji: "🪔",
    description: "Non-stop Gujarati dandiya beats, garba medleys & festive energy",
    energy: "High Spin",
    gradient: "from-orange-500 via-red-600 to-amber-700",
    defaultHookMode: true,
    searchSeeds: ["falguni pathak garba", "chogada loveyatri", "dholida gangubai"],
  },
  {
    slug: "lohri-night",
    name: "Lohri",
    emoji: "🔥",
    description: "Bonfire dhol bangers, Punjabi folk anthems & bhangra sing-alongs",
    energy: "Dhol Fire",
    gradient: "from-orange-600 via-amber-500 to-red-800",
    defaultHookMode: true,
    searchSeeds: ["sundar mundriye lohri", "daler mehndi bhangra", "gur nalon ishq mitha"],
  },
  {
    slug: "holi-party",
    name: "Holi",
    emoji: "🌈",
    description: "Balam Pichkari, Do Me a Favour & full-volume terrace rain-dance anthems",
    energy: "Peak Anthem",
    gradient: "from-orange-500 via-pink-600 to-amber-500",
    defaultHookMode: true,
    searchSeeds: ["balam pichkari", "badri ki dulhania", "rang barse amitabh"],
  },
  {
    slug: "diwali-night",
    name: "Diwali",
    emoji: "✨",
    description: "Taash night grooves, chilled Desi acoustics & midnight celebratory drops",
    energy: "Festive Mix",
    gradient: "from-amber-500 via-yellow-600 to-stone-900",
    defaultHookMode: false,
    searchSeeds: ["bollywood festive hits", "arijit singh", "diljit dosanjh"],
  },
  {
    slug: "hostel-night",
    name: "Hostel Night",
    emoji: "🎸",
    description: "3 AM corridor sing-alongs, Lucky Ali, KK, Amit Trivedi & Desi hip-hop",
    energy: "Wing Jam",
    gradient: "from-amber-600 via-stone-800 to-zinc-950",
    defaultHookMode: false,
    searchSeeds: ["kk yaaron dosti", "lucky ali o sanam", "give me some sunshine 3 idiots"],
  },
  {
    slug: "ipl-match-night",
    name: "IPL Night",
    emoji: "🏏",
    description: "Stadium roars, dhol drops & winning innings celebration bangers",
    energy: "Stadium Hype",
    gradient: "from-orange-600 via-amber-500 to-stone-900",
    defaultHookMode: true,
    searchSeeds: ["kar har maidaan fateh", "chak de india", "zinda bhaag milkha bhaag"],
  },
  {
    slug: "new-year-eve",
    name: "New Year Countdown",
    emoji: "🥂",
    description: "Countdown bangers, global club hits & champagne midnight drops",
    energy: "Midnight Drop",
    gradient: "from-amber-500 via-orange-600 to-zinc-900",
    defaultHookMode: true,
    searchSeeds: ["kala chashma", "kar gayi chull", "calvin harris dua lipa"],
  },
];

export function getDecadeFromYear(year: number): DecadeSlug {
  if (year < 1960) return "1930-1959";
  if (year < 1970) return "1960-1969";
  if (year < 1980) return "1970-1979";
  if (year < 1990) return "1980-1989";
  if (year < 2000) return "1990-1999";
  if (year < 2010) return "2000-2009";
  if (year < 2020) return "2010-2019";
  return "2020-2026";
}

export function inferLanguage(
  songMetadataText: string,
  fallback: LanguageSlug = "english",
  artistHintText = ""
): LanguageSlug {
  const lower = songMetadataText.toLowerCase();

  // 1. Check explicit script characters in song/album title first
  if (/[\u0980-\u09FF]/.test(songMetadataText)) {
    return lower.includes("assam") || lower.includes("bihu") ? "assamese" : "bengali";
  }
  if (/[\u0A00-\u0A7F]/.test(songMetadataText)) return "punjabi";
  if (/[\u0A80-\u0AFF]/.test(songMetadataText)) return "gujarati";
  if (/[\u0B00-\u0B7F]/.test(songMetadataText)) return "odia";
  if (/[\u0B80-\u0BFF]/.test(songMetadataText)) return "tamil";
  if (/[\u0C00-\u0C7F]/.test(songMetadataText)) return "telugu";
  if (/[\u0C80-\u0CFF]/.test(songMetadataText)) return "kannada";
  if (/[\u0D00-\u0D7F]/.test(songMetadataText)) return "malayalam";
  if (/[\uAC00-\uD7A3]/.test(songMetadataText)) return "korean";
  if (/[\u3040-\u30FF]/.test(songMetadataText)) return "japanese";
  if (/[\u0600-\u06FF]/.test(songMetadataText)) {
    return lower.includes("urdu") || lower.includes("ghazal") || lower.includes("qawwali")
      ? "urdu"
      : "arabic";
  }
  if (/[\u0900-\u097F]/.test(songMetadataText)) {
    if (lower.includes("marathi") || artistHintText.toLowerCase().includes("marathi")) return "marathi";
    if (lower.includes("bhojpuri") || artistHintText.toLowerCase().includes("bhojpuri")) return "bhojpuri";
    if (lower.includes("nepali") || artistHintText.toLowerCase().includes("nepali")) return "nepali";
    if (lower.includes("sanskrit") || lower.includes("shloka")) return "sanskrit";
    if (lower.includes("maithili")) return "maithili";
    if (lower.includes("haryanvi")) return "haryanvi";
    if (lower.includes("rajasthani")) return "rajasthani";
    if (lower.includes("konkani")) return "konkani";
    return "hindi";
  }

  // 2. Specific regional / song-level language cues BEFORE broad Hindi/Punjabi defaults
  if (lower.includes("marathi") || lower.includes("sairat") || lower.includes("gulabi sadi") || lower.includes("natarang") || lower.includes("katyar")) return "marathi";
  if (lower.includes("bengali") || lower.includes("bangla") || lower.includes("rabindra")) return "bengali";
  if (lower.includes("bhojpuri")) return "bhojpuri";
  if (lower.includes("haryanvi")) return "haryanvi";
  if (lower.includes("gujarati") || lower.includes("garba") || lower.includes("dandiya")) return "gujarati";
  if (lower.includes("odia") || lower.includes("oriya")) return "odia";
  if (lower.includes("assamese") || lower.includes("bihu")) return "assamese";
  if (lower.includes("rajasthani") || lower.includes("marwari")) return "rajasthani";
  if (lower.includes("tamil") || lower.includes("kollywood")) return "tamil";
  if (lower.includes("telugu") || lower.includes("tollywood")) return "telugu";
  if (lower.includes("malayalam") || lower.includes("mollywood")) return "malayalam";
  if (lower.includes("kannada") || lower.includes("sandalwood")) return "kannada";
  if (lower.includes("kashmiri")) return "kashmiri";
  if (lower.includes("konkani")) return "konkani";
  if (lower.includes("manipuri")) return "manipuri";
  if (lower.includes("nepali")) return "nepali";
  if (lower.includes("tulu")) return "tulu";
  if (lower.includes("maithili")) return "maithili";
  if (lower.includes("sanskrit") || lower.includes("shloka") || lower.includes("stotram")) return "sanskrit";
  if (lower.includes("punjabi") || lower.includes("bhangra")) return "punjabi";
  if (lower.includes("hindi") || lower.includes("bollywood")) return "hindi";
  if (lower.includes("urdu") || lower.includes("ghazal") || lower.includes("qawwali")) return "urdu";
  if (lower.includes("spanish") || lower.includes("latin") || lower.includes("reggaeton")) return "spanish";
  if (lower.includes("korean") || lower.includes("k-pop") || lower.includes("kpop")) return "korean";
  if (lower.includes("japanese") || lower.includes("j-pop") || lower.includes("anime")) return "japanese";
  if (lower.includes("arabic")) return "arabic";
  if (lower.includes("french")) return "french";
  if (lower.includes("portuguese") || lower.includes("brazil")) return "portuguese";
  if (lower.includes("turkish")) return "turkish";
  if (lower.includes("afrobeat") || lower.includes("amapiano") || lower.includes("african")) return "african";
  if (lower.includes("german")) return "german";

  // 3. Secondary check on artist/query hints ONLY when song metadata has no explicit language
  const hintLower = artistHintText.toLowerCase();
  if (hintLower) {
    if (hintLower.includes("marathi") || hintLower.includes("ajay-atul") || hintLower.includes("ajay atul") || hintLower.includes("sanju rathod") || hintLower.includes("avadhoot gupte")) return "marathi";
    if (hintLower.includes("bhojpuri") || hintLower.includes("pawan singh") || hintLower.includes("khesari")) return "bhojpuri";
    if (hintLower.includes("haryanvi") || hintLower.includes("sapna choudhary") || hintLower.includes("renuka panwar")) return "haryanvi";
    if (hintLower.includes("odia") || hintLower.includes("humane sagar")) return "odia";
    if (hintLower.includes("assamese") || hintLower.includes("zubeen")) return "assamese";
    if (hintLower.includes("bengali") || hintLower.includes("anupam roy") || hintLower.includes("rupam islam")) return "bengali";
    if (hintLower.includes("gujarati") || hintLower.includes("falguni pathak") || hintLower.includes("kirtidan") || hintLower.includes("aditya gadhvi")) return "gujarati";
    if (hintLower.includes("tamil") || hintLower.includes("anirudh") || hintLower.includes("yuvan") || hintLower.includes("harris jayaraj")) return "tamil";
    if (hintLower.includes("telugu") || hintLower.includes("thaman") || hintLower.includes("devi sri prasad") || hintLower.includes("keeravaani")) return "telugu";
    if (hintLower.includes("malayalam") || hintLower.includes("sushin shyam") || hintLower.includes("vineeth sreenivasan") || hintLower.includes("yesudas")) return "malayalam";
    if (hintLower.includes("kannada") || hintLower.includes("ravi basrur") || hintLower.includes("arjun janya") || hintLower.includes("puneeth rajkumar")) return "kannada";
    if (hintLower.includes("rajasthani") || hintLower.includes("mame khan") || hintLower.includes("swaroop khan")) return "rajasthani";
    if (hintLower.includes("nepali") || hintLower.includes("sajjan raj") || hintLower.includes("bipul chettri")) return "nepali";
    if (hintLower.includes("urdu") || hintLower.includes("nusrat fateh") || hintLower.includes("mehdi hassan") || hintLower.includes("jagjit singh")) return "urdu";
    if (hintLower.includes("punjabi") || hintLower.includes("dosanjh") || hintLower.includes("aujla") || hintLower.includes("dhillon") || hintLower.includes("moose") || hintLower.includes("shubh") || hintLower.includes("b praak")) return "punjabi";
    if (hintLower.includes("hindi") || hintLower.includes("arijit") || hintLower.includes("pritam") || hintLower.includes("kumar sanu") || hintLower.includes("kishore kumar") || hintLower.includes("shreya ghoshal") || hintLower.includes("mohammed rafi") || hintLower.includes("udit narayan") || hintLower.includes("sonu nigam")) return "hindi";
  }

  return fallback;
}

export function inferGenre(rawGenre: string, queryHint = ""): GenreSlug {
  const lower = `${rawGenre} ${queryHint}`.toLowerCase();
  if (/\b(?:soundtrack|original motion picture|film score|ost)\b/.test(lower)) return "soundtrack";
  if (/\b(?:folk|lok geet|lok geeth|bhajan|devotional|kirtan)\b/.test(lower)) return "folk";
  if (lower.includes("bollywood") || lower.includes("indian film")) return "bollywood";
  if (lower.includes("punjabi") || lower.includes("bhangra")) return "punjabi-beats";
  if (lower.includes("hip-hop") || lower.includes("hip hop")) return "hip-hop";
  if (lower.includes("rap")) return "rap";
  if (lower.includes("edm") || lower.includes("electronic") || lower.includes("dance")) return "edm";
  if (lower.includes("house")) return "house";
  if (lower.includes("r&b") || lower.includes("soul")) return "rnb";
  if (lower.includes("rock") || lower.includes("metal") || lower.includes("alternative")) return "rock";
  if (/\b(?:indie|independent)\b/.test(lower)) return "indie";
  if (lower.includes("classical") || lower.includes("instrumental")) return "classical";
  if (lower.includes("retro") || lower.includes("oldies")) return "retro";
  if (lower.includes("romantic") || lower.includes("love")) return "romantic";
  if (lower.includes("sad") || lower.includes("heartbreak")) return "sad-songs";
  if (lower.includes("party")) return "party-anthems";
  return "pop";
}