/**
 * Offline phonetic transliterator converting Indic scripts, Korean Hangul,
 * and Japanese Kana into readable Latin sing-along lyrics.
 */

const INDIC_BLOCK_BASES: Array<{ start: number; end: number }> = [
  { start: 0x0900, end: 0x097f }, // Devanagari (Hindi, Marathi, Nepali, Bhojpuri, Sanskrit)
  { start: 0x0980, end: 0x09ff }, // Bengali / Assamese
  { start: 0x0a00, end: 0x0a7f }, // Gurmukhi (Punjabi)
  { start: 0x0a80, end: 0x0aff }, // Gujarati
  { start: 0x0b00, end: 0x0b7f }, // Odia
  { start: 0x0b80, end: 0x0bff }, // Tamil
  { start: 0x0c00, end: 0x0c7f }, // Telugu
  { start: 0x0c80, end: 0x0cff }, // Kannada
  { start: 0x0d00, end: 0x0d7f }, // Malayalam
];

// Offsets relative to each Indic 0x80 block (0x00 .. 0x7F)
const INDIC_VOWELS: Record<number, string> = {
  0x05: "a",
  0x06: "aa",
  0x07: "i",
  0x08: "ee",
  0x09: "u",
  0x0a: "oo",
  0x0b: "ri",
  0x0e: "e",
  0x0f: "e",
  0x10: "ai",
  0x12: "o",
  0x13: "o",
  0x14: "au",
};

const INDIC_CONSONANTS: Record<number, string> = {
  0x15: "k",
  0x16: "kh",
  0x17: "g",
  0x18: "gh",
  0x19: "ng",
  0x1a: "ch",
  0x1b: "chh",
  0x1c: "j",
  0x1d: "jh",
  0x1e: "ny",
  0x1f: "t",
  0x20: "th",
  0x21: "d",
  0x22: "dh",
  0x23: "n",
  0x24: "t",
  0x25: "th",
  0x26: "d",
  0x27: "dh",
  0x28: "n",
  0x29: "n",
  0x2a: "p",
  0x2b: "ph",
  0x2c: "b",
  0x2d: "bh",
  0x2e: "m",
  0x2f: "y",
  0x30: "r",
  0x31: "r",
  0x32: "l",
  0x33: "l",
  0x34: "zh",
  0x35: "v",
  0x36: "sh",
  0x37: "sh",
  0x38: "s",
  0x39: "h",
  0x58: "q",
  0x59: "kh",
  0x5a: "gh",
  0x5b: "z",
  0x5c: "d",
  0x5d: "dh",
  0x5e: "f",
  0x5f: "y",
};

const INDIC_MATRAS: Record<number, string> = {
  0x3e: "aa",
  0x3f: "i",
  0x40: "ee",
  0x41: "u",
  0x42: "oo",
  0x43: "ri",
  0x46: "e",
  0x47: "e",
  0x48: "ai",
  0x4a: "o",
  0x4b: "o",
  0x4c: "au",
};

const HANGUL_INITIALS = [
  "g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h",
];
const HANGUL_MEDIALS = [
  "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i",
];
const HANGUL_FINALS = [
  "", "k", "k", "ks", "n", "nj", "nh", "d", "l", "lk", "lm", "lb", "ls", "lt", "lp", "lh", "m", "p", "ps", "s", "ss", "ng", "j", "ch", "k", "t", "p", "h",
];

const KANA_MAP: Record<string, string> = {
  あ: "a", い: "i", う: "u", え: "e", お: "o",
  か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
  さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
  た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
  な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
  は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
  ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
  や: "ya", ゆ: "yu", よ: "yo",
  ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
  わ: "wa", を: "o", ん: "n",
  が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
  ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
  だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
  ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
  ア: "a", イ: "i", ウ: "u", エ: "e", オ: "o",
  カ: "ka", キ: "ki", ク: "ku", ケ: "ke", コ: "ko",
  サ: "sa", シ: "shi", ス: "su", セ: "se", ソ: "so",
  タ: "ta", チ: "chi", ツ: "tsu", テ: "te", ト: "to",
  ナ: "na", ニ: "ni", ヌ: "nu", ネ: "ne", ノ: "no",
  ハ: "ha", ヒ: "hi", フ: "fu", ヘ: "he", ホ: "ho",
  マ: "ma", ミ: "mi", ム: "mu", メ: "me", モ: "mo",
  ヤ: "ya", ユ: "yu", ヨ: "yo",
  ラ: "ra", リ: "ri", ル: "ru", レ: "re", ロ: "ro",
  ワ: "wa", ヲ: "o", ン: "n",
  ー: "",
};

function getIndicBlockOffset(code: number): number | null {
  for (const b of INDIC_BLOCK_BASES) {
    if (code >= b.start && code <= b.end) return code - b.start;
  }
  return null;
}

export function hasNonLatinScript(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (getIndicBlockOffset(c) !== null) return true;
    if (
      (c >= 0x0600 && c <= 0x06ff) ||
      (c >= 0xac00 && c <= 0xd7a3) ||
      (c >= 0x3040 && c <= 0x30ff)
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Normalizes Roman/Hinglish spellings so phonetic variants match
 * (e.g. "kabeera" <-> "kabira", "tum hee ho" <-> "tum hi ho", "aashiqui" <-> "ashiqui").
 */
export function normalizeHinglishPhonetics(input: string): string {
  return input
    .toLowerCase()
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/ph/g, "f")
    .replace(/bh/g, "b")
    .replace(/dh/g, "d")
    .replace(/gh/g, "g")
    .replace(/kh/g, "k")
    .replace(/th/g, "t")
    .replace(/chh/g, "ch")
    .replace(/sh/g, "s")
    .replace(/z/g, "j")
    .replace(/w/g, "v")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Expands an Indic or Hinglish search query into clean search variants
 * so searching "कबीरा" finds "Kabira" and vice versa.
 */
export function expandSearchQueries(rawQuery: string): string[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];
  const variants = new Set<string>([trimmed]);

  if (hasNonLatinScript(trimmed)) {
    const roman = transliterateToRoman(trimmed);
    if (roman) {
      variants.add(roman);
      const compact = roman
        .replace(/aa/g, "a")
        .replace(/ee/g, "i")
        .replace(/oo/g, "u");
      if (compact) variants.add(compact);
    }
  }

  return Array.from(variants);
}

/**
 * Checks whether a track title/artist/album matches a Roman, Hinglish, or Indic query.
 */
export function matchesHinglishQuery(text: string, query: string): boolean {
  const qNorm = normalizeHinglishPhonetics(
    hasNonLatinScript(query) ? transliterateToRoman(query) : query
  );
  if (!qNorm) return true;
  const textNorm = normalizeHinglishPhonetics(
    hasNonLatinScript(text) ? transliterateToRoman(text) : text
  );
  if (textNorm.includes(qNorm)) return true;
  const tokens = qNorm.split(" ").filter((t) => t.length >= 2);
  return tokens.length > 0 && tokens.every((tok) => textNorm.includes(tok));
}

export function transliterateToRoman(text: string): string {
  let out = "";
  const chars = Array.from(text);

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const code = ch.charCodeAt(0);

    // Hangul syllables
    if (code >= 0xac00 && code <= 0xd7a3) {
      const s = code - 0xac00;
      const ini = Math.floor(s / 588);
      const med = Math.floor((s % 588) / 28);
      const fin = s % 28;
      out += (HANGUL_INITIALS[ini] || "") + (HANGUL_MEDIALS[med] || "") + (HANGUL_FINALS[fin] || "");
      continue;
    }

    // Japanese Kana
    if (KANA_MAP[ch] !== undefined) {
      out += KANA_MAP[ch];
      continue;
    }

    const offset = getIndicBlockOffset(code);
    if (offset === null) {
      out += ch;
      continue;
    }

    // Anusvara / Chandrabindu / Visarga / Sign
    if (offset === 0x01 || offset === 0x02) {
      out += "n";
      continue;
    }
    if (offset === 0x03) {
      out += "h";
      continue;
    }
    if (offset === 0x3c) {
      // Nukta sign (modify prior consonant subtly when needed)
      continue;
    }
    if (offset === 0x4d) {
      // Virama (halant) suppresses inherent schwa
      continue;
    }

    if (INDIC_VOWELS[offset]) {
      out += INDIC_VOWELS[offset];
      continue;
    }

    if (INDIC_CONSONANTS[offset]) {
      let cons = INDIC_CONSONANTS[offset];
      let nextOffset = i + 1 < chars.length ? getIndicBlockOffset(chars[i + 1].charCodeAt(0)) : null;

      // Handle nukta immediately after consonant (e.g. फ़ -> f, ज़ -> z, क़ -> q)
      if (nextOffset === 0x3c && i + 1 < chars.length) {
        if (offset === 0x15) cons = "q";
        else if (offset === 0x16) cons = "kh";
        else if (offset === 0x17) cons = "gh";
        else if (offset === 0x1c) cons = "z";
        else if (offset === 0x2b) cons = "f";
        i++;
        nextOffset = i + 1 < chars.length ? getIndicBlockOffset(chars[i + 1].charCodeAt(0)) : null;
      }

      if (nextOffset !== null && INDIC_MATRAS[nextOffset]) {
        out += cons + INDIC_MATRAS[nextOffset];
        i++;
      } else if (nextOffset === 0x4d) {
        out += cons;
        i++;
      } else {
        // Drop trailing schwa at word end
        const nextChar = i + 1 < chars.length ? chars[i + 1] : "";
        const isWordEnd = !nextChar || /[\s,.!?;:'")\]\-/]/.test(nextChar);
        out += isWordEnd ? cons : `${cons}a`;
      }
      continue;
    }

    if (INDIC_MATRAS[offset]) {
      out += INDIC_MATRAS[offset];
      continue;
    }
  }

  return out.replace(/\s+/g, " ").trim();
}
