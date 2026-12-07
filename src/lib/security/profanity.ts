const BLOCKED_TERMS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "chutiya",
  "madarchod",
  "bhenchod",
  "bhosdike",
  "randi",
  "harami",
  "kamina",
  "gandu",
  "lodu",
  "cunt",
  "whore",
  "slut",
  "nigger",
  "faggot",
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const BLOCKED_REGEX = new RegExp(
  `\\b(${BLOCKED_TERMS.map(escapeRegex).join("|")})\\b`,
  "i"
);

export function containsProfanity(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s");
  return BLOCKED_REGEX.test(normalized) || BLOCKED_REGEX.test(text);
}

export function sanitizePartyText(
  raw: string,
  options: { maxLength?: number; fallback?: string } = {}
): { clean: string; rejected: boolean } {
  const maxLength = options.maxLength ?? 120;
  const trimmed = raw.replace(/\s+/g, " ").trim().slice(0, maxLength);
  if (!trimmed) {
    return { clean: options.fallback ?? "", rejected: false };
  }
  if (containsProfanity(trimmed)) {
    return { clean: "", rejected: true };
  }
  return { clean: trimmed, rejected: false };
}
