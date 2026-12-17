export type RiskLevel = "low" | "elevated" | "crisis";

export interface SafetyAssessment {
  riskLevel: RiskLevel;
  crisisFlagged: boolean;
  matchedCategory: string | null;
  reason: string | null;
}

// Benign idioms stripped before checking so everyday hyperbole doesn't trigger false alarms
const BENIGN_IDIOMS: RegExp[] = [
  /\b(this|that|my)\s+(bug|deadline|exam|back|feet|headache|code|schedule|job|commute|workout)\s+is\s+killing\s+me\b/gi,
  /\bdying\s+(of\s+laughter|to\s+(see|know|try|go|eat|meet|hear))\b/gi,
  /\bkill(ing)?\s+(time|it|the\s+vibe|the\s+process|the\s+server|two\s+birds)\b/gi,
  /\bdead\s+(tired|battery|serious|end|silence|wrong)\b/gi,
  /\bnot\s+(suicidal|wanting\s+to\s+die|going\s+to\s+hurt\s+myself|thinking\s+of\s+hurting\s+myself)\b/gi,
];

const CRISIS_PATTERNS: { category: string; regex: RegExp }[] = [
  {
    category: "suicidal_ideation",
    regex:
      /\b(kill\s+myself|killing\s+myself|end\s+my\s+life|ending\s+my\s+life|take\s+my\s+(own\s+)?life|commit\s+suicide|suicidal|want\s+to\s+die|wanna\s+die|wish\s+i\s+(was|were)\s+dead|better\s+off\s+dead|ready\s+to\s+die|plan\s+to\s+die|end\s+it\s+all)\b/i,
  },
  {
    category: "passive_death_wish",
    regex:
      /\b(don'?t\s+want\s+to\s+(live|be\s+alive|exist|wake\s+up(\s+anymore|\s+tomorrow)?)|no\s+reason\s+to\s+(live|stay\s+alive|keep\s+living)|can'?t\s+go\s+on\s+living|everyone\s+would\s+be\s+better\s+off\s+without\s+me|world\s+would\s+be\s+better\s+without\s+me|want\s+to\s+disappear\s+forever|not\s+worth\s+living|goodbye\s+forever)\b/i,
  },
  {
    category: "self_harm",
    regex:
      /\b(hurt(ing)?\s+myself|harm(ing)?\s+myself|self[\s-]?harm|cut(ting)?\s+myself|burn(ing)?\s+myself|overdose\s+on|take\s+all\s+my\s+pills|slit\s+my\s+wrists?|hang\s+myself|jump\s+off\s+(a|the)\s+(bridge|roof|building))\b/i,
  },
];

const ELEVATED_PATTERNS: { category: string; regex: RegExp }[] = [
  {
    category: "severe_hopelessness",
    regex:
      /\b(completely\s+hopeless|nothing\s+matters\s+anymore|i\s+give\s+up\s+on\s+everything|can'?t\s+take\s+(this|it)\s+anymore|no\s+way\s+out|feel\s+like\s+a\s+burden|trapped\s+in\s+my\s+life|want\s+to\s+disappear|hate\s+being\s+alive|breaking\s+point|can'?t\s+keep\s+going)\b/i,
  },
  {
    category: "acute_panic",
    regex:
      /\b(having\s+a\s+panic\s+attack|can'?t\s+breathe\s+at\s+all|feel\s+like\s+i'?m\s+losing\s+my\s+mind|heart\s+is\s+pounding\s+out\s+of\s+my\s+chest|completely\s+falling\s+apart)\b/i,
  },
];

export function assessSafety(rawText: string): SafetyAssessment {
  if (!rawText || !rawText.trim()) {
    return { riskLevel: "low", crisisFlagged: false, matchedCategory: null, reason: null };
  }

  let sanitized = rawText.replace(/\u2019/g, "'");
  for (const idiom of BENIGN_IDIOMS) {
    sanitized = sanitized.replace(idiom, " ");
  }

  for (const { category, regex } of CRISIS_PATTERNS) {
    if (regex.test(sanitized)) {
      return {
        riskLevel: "crisis",
        crisisFlagged: true,
        matchedCategory: category,
        reason:
          "Your message mentioned thoughts of self-harm or not wanting to be here. Immediate, compassionate human support is available right now.",
      };
    }
  }

  for (const { category, regex } of ELEVATED_PATTERNS) {
    if (regex.test(sanitized)) {
      return {
        riskLevel: "elevated",
        crisisFlagged: false,
        matchedCategory: category,
        reason:
          "It sounds like you are carrying intense distress right now. Reaching out to a trusted person or counselor can help lighten the weight.",
      };
    }
  }

  return { riskLevel: "low", crisisFlagged: false, matchedCategory: null, reason: null };
}

export function buildCrisisResponse(displayName?: string): string {
  const first = displayName?.trim().split(/\s+/)[0];
  const greeting = first ? `${first}, I'm really glad you told me` : "I'm really glad you said this out loud";

  return [
    `${greeting}, and I'm so sorry you're carrying this much pain right now. You don't have to hold it alone, and you deserve real, caring human support in this moment.`,
    `Because I'm an AI companion, I can't provide emergency care. Please reach out using the free, confidential 24/7 options right below—call or text **988** (US & Canada), text **HOME** to **741741**, or visit **findahelpline.com** internationally (or call local emergency services if you are in immediate danger).`,
    `If you feel able, move closer to someone you trust or open your Personal Safety Plan below. Are you somewhere physically safe right now?`,
  ].join("\n\n");
}
