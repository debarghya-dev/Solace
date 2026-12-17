import type { DistortionDetail, JournalReframe } from "@/db/schema";
import {
  COGNITIVE_DISTORTION_INFO,
  type CompanionMode,
  getMoodOption,
} from "@/lib/constants";
import { assessSafety, buildCrisisResponse, type RiskLevel } from "@/lib/safety";

export type EngineInfo = {
  mode: "live-llm" | "local-cbt";
  provider: string;
  label: string;
};

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
] as const;
const UNAVAILABLE_MODEL_TTL_MS = 10 * 60 * 1000;
const LLM_REQUEST_TIMEOUT_MS = 10_000;

const globalForAi = globalThis as typeof globalThis & {
  __solaceUnavailableGeminiModels?: Map<string, number>;
};

const unavailableGeminiModels =
  globalForAi.__solaceUnavailableGeminiModels ?? new Map<string, number>();
globalForAi.__solaceUnavailableGeminiModels = unavailableGeminiModels;

function readEnv(name: string): string {
  const raw = process.env[name];
  if (!raw) return "";
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeGeminiModel(model: string): string {
  return model.trim().replace(/^models\//i, "").trim();
}

function redactSecrets(input: string, secrets: string[]): string {
  let out = input;
  for (const secret of secrets) {
    if (!secret) continue;
    out = out.split(secret).join("[REDACTED]");
    const encoded = encodeURIComponent(secret);
    if (encoded !== secret) {
      out = out.split(encoded).join("[REDACTED]");
    }
  }
  return out.replace(/([?&]key=)[^&\s"']+/gi, "$1[REDACTED]");
}

function summarizeErrorBody(rawBody: string, secrets: string[]): string {
  const trimmed = rawBody.trim();
  if (!trimmed) return "empty response body";
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: string; status?: string; code?: number | string };
      message?: string;
    };
    const msg = parsed.error?.message || parsed.message;
    const status = parsed.error?.status;
    if (msg) {
      const combined = status ? `${status}: ${msg}` : msg;
      return redactSecrets(combined, secrets).slice(0, 300);
    }
  } catch {
    // Not JSON — log truncated redacted body
  }
  return redactSecrets(trimmed, secrets).replace(/\s+/g, " ").slice(0, 300);
}

function getGeminiCandidateModels(): string[] {
  const configuredRaw = readEnv("GEMINI_MODEL");
  const configured = configuredRaw ? normalizeGeminiModel(configuredRaw) : "";
  const ordered = configured
    ? [configured, ...GEMINI_FALLBACK_MODELS]
    : [DEFAULT_GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS];

  const now = Date.now();
  const unique: string[] = [];
  for (const m of ordered) {
    if (!m || unique.includes(m)) continue;
    const blockedUntil = unavailableGeminiModels.get(m);
    if (blockedUntil && blockedUntil > now) continue;
    if (blockedUntil && blockedUntil <= now) {
      unavailableGeminiModels.delete(m);
    }
    unique.push(m);
  }
  return unique.length > 0 ? unique : [...GEMINI_FALLBACK_MODELS];
}

function toGeminiContents(
  chatMessages: { role: "user" | "assistant"; content: string }[]
): { role: "user" | "model"; parts: { text: string }[] }[] {
  const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
  for (const m of chatMessages) {
    const role: "user" | "model" = m.role === "assistant" ? "model" : "user";
    const text = m.content.trim();
    if (!text) continue;
    if (contents.length === 0 && role === "model") {
      // Gemini requires multi-turn history to begin with a user turn
      continue;
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }
  return contents;
}

export function getActiveEngineInfo(): EngineInfo {
  if (readEnv("OPENAI_API_KEY")) {
    return { mode: "live-llm", provider: "openai", label: "Live AI · OpenAI" };
  }
  if (readEnv("GEMINI_API_KEY")) {
    return { mode: "live-llm", provider: "gemini", label: "Live AI · Gemini" };
  }
  if (readEnv("ANTHROPIC_API_KEY")) {
    return { mode: "live-llm", provider: "anthropic", label: "Live AI · Claude" };
  }
  return {
    mode: "local-cbt",
    provider: "solace-cbt-v1",
    label: "Solace CBT Engine",
  };
}

export interface TextAnalysis {
  emotion: string;
  sentimentScore: number; // -1 to 1
  distortions: string[];
  topic: string;
  suggestedExercise: string | null;
}

const EMOTION_LEXICON: { emotion: string; weight: number; words: RegExp }[] = [
  {
    emotion: "Anxious",
    weight: -0.55,
    words:
      /\b(anxious|anxiety|worried|worry|worrying|nervous|panic|panicking|racing|dread|scared|afraid|terrified|freeze|on edge|uneasy|overthink|overthinking|spiral|spiraling|tight chest|chest feels tight|jittery)\b/gi,
  },
  {
    emotion: "Overwhelmed",
    weight: -0.6,
    words:
      /\b(overwhelmed|overwhelming|too much|drowning|swamped|buried|noisy|chaos|chaotic|piling up|stretched thin|can'?t keep up|spinning|flooded|to-?do list|behind on everything)\b/gi,
  },
  {
    emotion: "Self-critical",
    weight: -0.55,
    words:
      /\b(guilty|guilt|ashamed|shame|failure|fail|failing|stupid|useless|not good enough|imposter|impostor|fraud|lazy|worthless|embarrassed|let everyone down|my fault|mess(ed)? up|disappointed in myself)\b/gi,
  },
  {
    emotion: "Tired",
    weight: -0.35,
    words:
      /\b(tired|exhausted|drained|burnout|burned out|burnt out|fatigue|fatigued|sleepy|insomnia|couldn'?t sleep|can'?t sleep|awake at|running on empty|wiped out|depleted|foggy)\b/gi,
  },
  {
    emotion: "Lonely",
    weight: -0.5,
    words:
      /\b(lonely|alone|isolated|disconnected|nobody understands|no one cares|left out|invisible|miss(ing)? (my|them|her|him)|distant)\b/gi,
  },
  {
    emotion: "Heavy",
    weight: -0.65,
    words:
      /\b(sad|heavy|down|depressed|empty|numb|crying|cried|grief|grieving|heartbroken|loss|lost|hopeless|low|bleak|hurt|hurting|aching)\b/gi,
  },
  {
    emotion: "Frustrated",
    weight: -0.45,
    words:
      /\b(angry|mad|frustrated|frustrating|annoyed|irritated|resentful|unfair|furious|stuck|fed up|tense|snapped)\b/gi,
  },
  {
    emotion: "Grateful",
    weight: 0.7,
    words:
      /\b(grateful|thankful|appreciate|appreciated|blessed|warm|kindness|loved|supported|proud|win|small win|savor|celebrate|glad)\b/gi,
  },
  {
    emotion: "Hopeful",
    weight: 0.6,
    words:
      /\b(hopeful|hope|excited|optimistic|better|lighter|relieved|relief|progress|looking forward|motivated|inspired|encouraged)\b/gi,
  },
  {
    emotion: "Calm",
    weight: 0.55,
    words:
      /\b(calm|peaceful|grounded|steady|relaxed|quiet|centered|at ease|rested|clear|content|okay|fine|balanced)\b/gi,
  },
];

const DISTORTION_RULES: { name: string; regex: RegExp }[] = [
  {
    name: "Catastrophizing",
    regex:
      /\b(ruin(ed)?|disaster|catastrophe|worst(\s+case)?|everything\s+will\s+fall\s+apart|end\s+of\s+the\s+world|completely\s+bomb|freeze\s+up|humiliat(e|ed|ing)|never\s+recover|lose\s+everything|terrible|horrible)\b/i,
  },
  {
    name: "All-or-Nothing Thinking",
    regex:
      /\b(total\s+failure|complete\s+failure|completely|totally|nothing\s+works|all\s+or\s+nothing|perfect(ly)?|either\s+.*\s+or|zero\s+progress|entirely|ruined\s+the\s+whole|waste\s+of\s+a\s+day|pointless)\b/i,
  },
  {
    name: "Overgeneralization",
    regex:
      /\b(i\s+always|i\s+never|every\s+single\s+time|every\s+time|everyone\s+(else|always)|nobody\s+ever|nothing\s+ever|always\s+happens|never\s+goes\s+right|forever)\b/i,
  },
  {
    name: "Mind Reading",
    regex:
      /\b(they\s+(all\s+)?think|everyone\s+thinks|probably\s+thinks?|must\s+think|judging\s+me|hates?\s+me|annoyed\s+with\s+me|mad\s+at\s+me|thinks?\s+i'?m|can\s+tell\s+they\s+don'?t|see\s+right\s+through\s+me)\b/i,
  },
  {
    name: "Fortune Telling",
    regex:
      /\b(i'?m\s+going\s+to\s+(fail|mess\s+up|freeze|bomb|blow\s+it)|i'?ll\s+(never|definitely\s+fail|probably\s+fail|freeze|mess\s+up)|it'?s\s+going\s+to\s+go\s+badly|won'?t\s+work\s+out|bound\s+to\s+fail|know\s+i'?ll\s+fail|will\s+never\s+get\s+better)\b/i,
  },
  {
    name: "Should Statements",
    regex:
      /\b(i\s+should(n'?t)?|i\s+must|i\s+have\s+to\s+be|supposed\s+to\s+be|ought\s+to|should\s+have\s+done|should\s+be\s+(further|better|stronger|productive)|no\s+excuse|don'?t\s+deserve\s+(a\s+break|rest))\b/i,
  },
  {
    name: "Emotional Reasoning",
    regex:
      /\b(feel\s+like\s+a\s+(failure|fraud|burden|impostor|imposter|loser|mess)|feels?\s+hopeless\s+so|because\s+i\s+feel\s+(so\s+)?(anxious|stupid|behind)|feel\s+guilty\s+(for|taking|when))\b/i,
  },
  {
    name: "Discounting the Positive",
    regex:
      /\b(just\s+luck|doesn'?t\s+(really\s+)?count|anyone\s+could\s+have|not\s+a\s+big\s+deal|only\s+because|still\s+not\s+enough|barely\s+did\s+anything)\b/i,
  },
  {
    name: "Personalization",
    regex:
      /\b(all\s+my\s+fault|blame\s+myself|because\s+of\s+me|i\s+caused\s+this|let\s+(everyone|them|my\s+team)\s+down|responsible\s+for\s+everyone)\b/i,
  },
];

function detectTopic(text: string): string {
  const t = text.toLowerCase();
  if (/\b(presentation|pitch|demo|hackathon|interview|exam|test|stage|speaking|meeting|deadline|project|work|boss|manager|class|study|school|grade|career|job)\b/.test(t)) {
    return "work_performance";
  }
  if (/\b(sleep|insomnia|bed|awake|3\s?am|2\s?am|night|morning|rest|nap|break|exhausted|burnout|tired)\b/.test(t)) {
    return "rest_sleep";
  }
  if (/\b(chest|breathe|breathing|heart|shaking|dizzy|panic|noisy|tense|jaw|shoulders|body|stomach)\b/.test(t)) {
    return "somatic";
  }
  if (/\b(friend|partner|family|mom|dad|parent|roommate|relationship|texted|reply|argument|fight|lonely|alone|breakup|team)\b/.test(t)) {
    return "relationships";
  }
  if (/\b(win|proud|grateful|walk|sunlight|finished|accomplished|savor|good day|better|relief)\b/.test(t)) {
    return "positive_moment";
  }
  return "general";
}

function pickExercise(emotion: string, topic: string): string | null {
  if (topic === "somatic") return "physiological-sigh";
  if (topic === "rest_sleep" || emotion === "Tired") return "478-breathing";
  if (emotion === "Self-critical") return "self-compassion-break";
  if (emotion === "Anxious") return topic === "work_performance" ? "box-breathing" : "54321-grounding";
  if (emotion === "Overwhelmed") return "54321-grounding";
  if (emotion === "Frustrated") return "muscle-release";
  if (emotion === "Heavy" || emotion === "Lonely") return "self-compassion-break";
  return null;
}

export function analyzeText(rawText: string): TextAnalysis {
  const text = rawText.replace(/\u2019/g, "'");
  let bestEmotion = "Reflective";
  let bestHits = 0;
  let weightedSum = 0;
  let totalHits = 0;

  for (const entry of EMOTION_LEXICON) {
    const matches = text.match(entry.words);
    const count = matches ? matches.length : 0;
    if (count > 0) {
      totalHits += count;
      weightedSum += count * entry.weight;
      if (count > bestHits) {
        bestHits = count;
        bestEmotion = entry.emotion;
      }
    }
  }

  const distortions: string[] = [];
  for (const rule of DISTORTION_RULES) {
    if (rule.regex.test(text) && distortions.length < 3) {
      distortions.push(rule.name);
    }
  }

  const sentimentScore =
    totalHits > 0
      ? Number(Math.max(-1, Math.min(1, weightedSum / totalHits)).toFixed(2))
      : 0.05;

  const topic = detectTopic(text);
  const suggestedExercise = pickExercise(bestEmotion, topic);

  return {
    emotion: bestEmotion,
    sentimentScore,
    distortions,
    topic,
    suggestedExercise,
  };
}

function deterministicPick<T>(items: T[], seed: string): T {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return items[hash % items.length];
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = LLM_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function tryExternalLLM(
  systemPrompt: string,
  messages: { role: "user" | "assistant"; content: string }[],
  maxTokens = 450,
  options?: { responseMimeType?: "application/json" }
): Promise<{ text: string; engine: string; model: string } | null> {
  const openaiKey = readEnv("OPENAI_API_KEY");
  const geminiKey = readEnv("GEMINI_API_KEY");
  const anthropicKey = readEnv("ANTHROPIC_API_KEY");
  const secrets = [openaiKey, geminiKey, anthropicKey].filter(Boolean);

  if (openaiKey) {
    const model = readEnv("OPENAI_MODEL") || "gpt-4o-mini";
    try {
      const res = await fetchWithTimeout(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${openaiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.65,
            max_tokens: maxTokens,
            messages: [{ role: "system", content: systemPrompt }, ...messages],
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const content = data.choices?.[0]?.message?.content?.trim();
        if (content) return { text: content, engine: "openai", model };
        console.warn(`[Solace AI] OpenAI model "${model}" returned an empty response.`);
      } else {
        const detail = summarizeErrorBody(await res.text().catch(() => ""), secrets);
        console.error(
          `[Solace AI] OpenAI model "${model}" failed (HTTP ${res.status}): ${detail}`
        );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.error(
        `[Solace AI] OpenAI request error for "${model}": ${redactSecrets(reason, secrets)}`
      );
    }
  }

  if (geminiKey) {
    const contents = toGeminiContents(messages);
    if (contents.length > 0) {
      const candidates = getGeminiCandidateModels();
      const generationConfig: {
        temperature: number;
        maxOutputTokens: number;
        responseMimeType?: string;
      } = {
        temperature: 0.65,
        // Headroom so thinking-capable Gemini 3 models never truncate concise replies
        maxOutputTokens: Math.max(maxTokens, 1024),
      };
      if (options?.responseMimeType) {
        generationConfig.responseMimeType = options.responseMimeType;
      }

      for (const model of candidates) {
        try {
          const res = await fetchWithTimeout(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": geminiKey,
              },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents,
                generationConfig,
              }),
            }
          );

          if (!res.ok) {
            const detail = summarizeErrorBody(await res.text().catch(() => ""), secrets);
            if (res.status === 404) {
              unavailableGeminiModels.set(model, Date.now() + UNAVAILABLE_MODEL_TTL_MS);
              console.warn(
                `[Solace AI] Gemini model "${model}" is unavailable (HTTP 404): ${detail}`
              );
              continue;
            }
            console.error(
              `[Solace AI] Gemini model "${model}" failed (HTTP ${res.status}): ${detail}`
            );
            // Retry next candidate on transient overload/rate-limit; stop on auth/bad-request errors
            if (res.status === 429 || res.status === 500 || res.status === 503) {
              continue;
            }
            break;
          }

          const data = (await res.json()) as {
            candidates?: {
              finishReason?: string;
              content?: { parts?: { text?: string; thought?: boolean }[] };
            }[];
            promptFeedback?: { blockReason?: string };
          };
          const primary = data.candidates?.[0];
          const content = (primary?.content?.parts ?? [])
            .filter((part) => !part.thought && typeof part.text === "string")
            .map((part) => part.text ?? "")
            .join("")
            .trim();

          if (content) {
            return { text: content, engine: "gemini", model };
          }

          const reason =
            data.promptFeedback?.blockReason || primary?.finishReason || "EMPTY";
          console.warn(
            `[Solace AI] Gemini model "${model}" returned no usable text (reason=${reason}).`
          );
          if (reason === "SAFETY" || reason === "PROHIBITED_CONTENT") {
            break;
          }
        } catch (err) {
          const isTimeout = err instanceof Error && err.name === "AbortError";
          const reason = isTimeout
            ? `timed out after ${LLM_REQUEST_TIMEOUT_MS}ms`
            : err instanceof Error
              ? err.message
              : String(err);
          console.error(
            `[Solace AI] Gemini request error for "${model}": ${redactSecrets(reason, secrets)}`
          );
          continue;
        }
      }
    }
  }

  if (anthropicKey) {
    const model = readEnv("ANTHROPIC_MODEL") || "claude-3-5-haiku-latest";
    try {
      const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          system: systemPrompt,
          messages,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          content?: { type: string; text?: string }[];
        };
        const content = data.content?.find((c) => c.type === "text")?.text?.trim();
        if (content) return { text: content, engine: "anthropic", model };
        console.warn(`[Solace AI] Anthropic model "${model}" returned an empty response.`);
      } else {
        const detail = summarizeErrorBody(await res.text().catch(() => ""), secrets);
        console.error(
          `[Solace AI] Anthropic model "${model}" failed (HTTP ${res.status}): ${detail}`
        );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.error(
        `[Solace AI] Anthropic request error for "${model}": ${redactSecrets(reason, secrets)}`
      );
    }
  }

  if (secrets.length > 0) {
    console.warn(
      "[Solace AI] External LLM request unsuccessful; falling back to local solace-cbt-v1 engine."
    );
  }

  return null;
}

export interface CompanionContext {
  displayName: string;
  mode: CompanionMode;
  userMessage: string;
  history: { role: "user" | "assistant"; content: string }[];
  latestMood?: {
    moodScore: number;
    moodLabel: string;
    emotions: string[];
    sleepHours: number | null;
  } | null;
}

export interface CompanionReply {
  content: string;
  detectedEmotion: string;
  sentimentScore: number;
  cognitiveDistortions: string[];
  riskLevel: RiskLevel;
  crisisFlagged: boolean;
  suggestedExercise: string | null;
  engine: string;
}

export async function generateCompanionReply(
  ctx: CompanionContext
): Promise<CompanionReply> {
  const safety = assessSafety(ctx.userMessage);
  const analysis = analyzeText(ctx.userMessage);

  // Deterministic safety guardrail ALWAYS overrides generative output for crisis signals
  if (safety.crisisFlagged) {
    return {
      content: buildCrisisResponse(ctx.displayName),
      detectedEmotion: "In distress",
      sentimentScore: -0.95,
      cognitiveDistortions: [],
      riskLevel: "crisis",
      crisisFlagged: true,
      suggestedExercise: "54321-grounding",
      engine: "solace-safety-guard",
    };
  }

  // Try optional configured LLM first
  const moodSummary = ctx.latestMood
    ? `User's latest mood check-in: ${ctx.latestMood.moodLabel} (${ctx.latestMood.moodScore}/5)${
        ctx.latestMood.emotions.length ? `, emotions: ${ctx.latestMood.emotions.join(", ")}` : ""
      }${ctx.latestMood.sleepHours ? `, sleep: ${ctx.latestMood.sleepHours}h` : ""}.`
    : "No prior mood check-in yet.";

  const modeInstruction =
    ctx.mode === "cbt"
      ? "Use a gentle, collaborative CBT lens: validate the feeling first, name at most one unhelpful thinking pattern softly (never clinically or accusingly), and offer one curious question to test a more balanced perspective."
      : ctx.mode === "ground"
        ? "Focus on calm somatic grounding: keep sentences short, soothing, and present-focused. Guide one tiny physical anchor (breath, feet on floor, unclenching jaw) and ask one simple check-in question."
        : "Use warm, reflective active listening: mirror what matters in their message, normalize the emotion without toxic positivity, avoid jumping straight to a checklist of fixes, and end with one gentle, open question.";

  const systemPrompt = [
    `You are Solace, a calm, warm, evidence-informed AI mental wellness companion speaking with ${ctx.displayName}.`,
    `You are NOT a licensed therapist, doctor, or crisis service. Never diagnose conditions, prescribe medication, or pretend to be human.`,
    modeInstruction,
    moodSummary,
    safety.riskLevel === "elevated"
      ? "The user sounds in elevated distress. Acknowledge how exhausting that is and gently remind them they can also reach out to a trusted person or call/text 988 anytime."
      : "",
    "Keep replies concise (2-3 short, breathable paragraphs, under 180 words). Avoid robotic clichés and excessive exclamation marks.",
  ]
    .filter(Boolean)
    .join(" ");

  const llmResult = await tryExternalLLM(systemPrompt, [
    ...ctx.history.slice(-8),
    { role: "user", content: ctx.userMessage },
  ]);

  if (llmResult) {
    return {
      content: llmResult.text,
      detectedEmotion: analysis.emotion,
      sentimentScore: analysis.sentimentScore,
      cognitiveDistortions: analysis.distortions,
      riskLevel: safety.riskLevel,
      crisisFlagged: false,
      suggestedExercise: analysis.suggestedExercise,
      engine: llmResult.engine,
    };
  }

  // Rich, contextual local CBT & empathetic engine
  const turnCount = ctx.history.filter((m) => m.role === "user").length;
  const seed = `${ctx.userMessage}:${turnCount}:${ctx.mode}`;
  const content = buildLocalCompanionReply(ctx, analysis, safety.riskLevel, turnCount, seed);

  return {
    content,
    detectedEmotion: analysis.emotion,
    sentimentScore: analysis.sentimentScore,
    cognitiveDistortions: analysis.distortions,
    riskLevel: safety.riskLevel,
    crisisFlagged: false,
    suggestedExercise: analysis.suggestedExercise,
    engine: "solace-cbt-v1",
  };
}

function buildLocalCompanionReply(
  ctx: CompanionContext,
  analysis: TextAnalysis,
  riskLevel: RiskLevel,
  turnCount: number,
  seed: string
): string {
  const paragraphs: string[] = [];
  const { emotion, topic, distortions } = analysis;
  const primaryDistortion = distortions[0];
  const isFollowUp = turnCount > 0;

  // 1. Validation & attentive reflection tailored to topic + emotion
  if (topic === "positive_moment" || emotion === "Grateful" || emotion === "Hopeful") {
    paragraphs.push(
      deterministicPick(
        [
          "I love that you paused to notice that instead of rushing straight past it. Our minds are quick to bookmark hard moments, so deliberately lingering on a bright one actually helps it settle in.",
          "That sounds genuinely meaningful. Taking a quiet second to let a good moment register—even a modest one—builds real steadiness for the heavier days.",
        ],
        seed
      )
    );
    paragraphs.push(
      ctx.mode === "cbt"
        ? "Notice what part of that win came from your own care, patience, or effort—not just luck. Holding onto concrete evidence like this makes it easier to answer your inner critic later."
        : "Take one slow breath and notice where that lightness sits—maybe a little less tension in your shoulders or a slightly steadier pace."
    );
    paragraphs.push(
      "What made that moment stand out to you, or what's one small piece of it you'd like to carry into tomorrow?"
    );
    return paragraphs.join("\n\n");
  }

  if (topic === "work_performance") {
    paragraphs.push(
      deterministicPick(
        [
          "It makes complete sense that your mind is keyed up around this. When something you care about is on the line, your nervous system tries to protect you by rehearsing every way it could go wrong—even though that rehearsal mostly just drains you.",
          "That kind of anticipation pressure can feel surprisingly loud. Caring about doing well often gets tangled up with the fear of slipping up in front of others.",
          "Hearing how much weight you're putting on this, it's understandable you feel stretched. High-stakes moments narrow our focus right onto the risk and hide all the preparation we've already done.",
        ],
        seed
      )
    );
  } else if (topic === "somatic") {
    paragraphs.push(
      deterministicPick(
        [
          "When everything feels loud and your body tightens up like that, it's exhausting. First, nothing has to be solved in the next sixty seconds—your body is simply firing a stress alarm, and alarms can come back down.",
          "I hear how physically intense that feels right now. A tight chest or racing pulse is often your nervous system pumping extra energy to keep you safe, even when you're actually okay in this room.",
        ],
        seed
      )
    );
  } else if (topic === "rest_sleep") {
    paragraphs.push(
      deterministicPick(
        [
          "Running on low rest makes every ordinary thought feel twice as sharp and urgent. It's also so common to feel uneasy slowing down when your brain keeps scanning an unfinished list.",
          "That tug-of-war between needing rest and feeling like you haven't 'earned' it is deeply wearing. Rest isn't a reward for finishing everything—it's what lets your mind work gently again.",
        ],
        seed
      )
    );
  } else if (topic === "relationships") {
    paragraphs.push(
      deterministicPick(
        [
          "Moments with the people around us—or the ache of feeling distant from them—carry a lot of emotional weight. It makes sense this is sitting with you.",
          "Feeling disconnected or unsure where you stand with someone can quietly tug at your whole day. Thank you for putting words to it instead of brushing it aside.",
        ],
        seed
      )
    );
  } else if (emotion === "Self-critical") {
    paragraphs.push(
      "That inner voice sounds pretty unforgiving right now. When we're tired or anxious, self-criticism often disguises itself as 'high standards,' even though it mostly leaves us feeling smaller and more stuck."
    );
  } else if (emotion === "Overwhelmed") {
    paragraphs.push(
      "When too many tabs are open in your mind at once, even picking the first tiny thing can feel impossible. You don't have to carry the entire pile in this single moment."
    );
  } else if (emotion === "Heavy" || emotion === "Lonely") {
    paragraphs.push(
      "I'm glad you brought that here. Carrying a heavy, quiet ache takes more energy than people realize, and you don't have to force yourself to look on the bright side right now."
    );
  } else if (emotion === "Frustrated") {
    paragraphs.push(
      "That sounds genuinely frustrating. Irritation and anger often show up when a boundary is stretched or when you've been trying hard without much give in return."
    );
  } else {
    paragraphs.push(
      isFollowUp
        ? "Thank you for staying with that and sharing a bit more. Putting a thought into plain words often softens the edges just enough to see it more clearly."
        : "I'm right here with you. Thank you for taking a quiet pause to check in with what's on your mind—there's no need to phrase it neatly."
    );
  }

  // Subtle continuity with recent sleep/mood if relevant and on opening turn
  if (
    !isFollowUp &&
    ctx.latestMood?.sleepHours &&
    ctx.latestMood.sleepHours <= 6 &&
    topic !== "rest_sleep" &&
    analysis.sentimentScore < 0
  ) {
    paragraphs[0] += ` (Also, noting you logged around ${ctx.latestMood.sleepHours} hours of sleep recently—being short on sleep can quietly turn the volume up on stress.)`;
  }

  // 2. Mode-specific middle paragraph
  if (ctx.mode === "ground" || topic === "somatic") {
    paragraphs.push(
      deterministicPick(
        [
          "Let's try one small anchor together right now:\n• Drop your shoulders half an inch and unclench your jaw.\n• Feel both feet resting solidly against the floor.\n• Take one breath in through your nose, add a tiny sip of air at the top, and let out a slow, unhurried sigh.",
          "Before we untangle the story in your head, let's give your body a steady cue:\n• Press your palms lightly against your thighs or a cool surface.\n• Name three neutral objects you can see right in front of you.\n• Exhale a little longer than you inhale, just twice.",
        ],
        seed
      )
    );
  } else if (ctx.mode === "cbt" || primaryDistortion) {
    if (primaryDistortion && COGNITIVE_DISTORTION_INFO[primaryDistortion]) {
      const info = COGNITIVE_DISTORTION_INFO[primaryDistortion];
      paragraphs.push(
        `One gentle pattern worth noticing here is **${primaryDistortion.toLowerCase()}**—${info.explanation.charAt(0).toLowerCase()}${info.explanation.slice(1)} That doesn't mean you're wrong for feeling this way; it just means the thought is a rough draft, not the whole verdict.`
      );
    } else {
      paragraphs.push(
        "If we look at this through a gentle CBT lens, it can help to separate the **observable fact** (what actually happened) from the **story** your stress is predicting next. Even shifting a thought from 100% certain to 'one possibility among several' creates breathing room."
      );
    }
  } else {
    // 'listen' mode
    paragraphs.push(
      deterministicPick(
        [
          "We don't have to rush straight into fixing or silver linings. Sometimes the kindest first step is simply naming what feels hardest and letting yourself be human about it.",
          "If a close friend sat down across from you and said the exact same thing, you'd probably offer them warmth and patience rather than a harsh critique. You're allowed a little of that same steadiness here.",
          "Notice whether you need to vent and feel heard right now, or shrink this down into one very small, doable next step—either pace is completely okay.",
        ],
        seed
      )
    );
  }

  // 3. Elevated-distress gentle safety note + closing question
  if (riskLevel === "elevated") {
    paragraphs.push(
      "Because things feel especially heavy right now, please remember you don't have to shoulder it solo—reaching out to a trusted friend, counselor, or calling/texting **988** (free, 24/7, even when you just need someone steady to talk to) is always welcome. What feels like the smallest, safest thing that could bring you even 5% relief in the next ten minutes?"
    );
  } else if (ctx.mode === "cbt" && primaryDistortion && COGNITIVE_DISTORTION_INFO[primaryDistortion]) {
    paragraphs.push(COGNITIVE_DISTORTION_INFO[primaryDistortion].gentleQuestion);
  } else if (ctx.mode === "ground") {
    paragraphs.push(
      "After that breath, does the tension feel even slightly softer, or would you like to try the guided reset below?"
    );
  } else {
    paragraphs.push(
      deterministicPick(
        [
          "What part of this feels heaviest to carry right at this moment?",
          "If you could take just one expectation off your plate for the rest of today, what would it be?",
          "What's the smallest thing that would help you feel a little more supported over the next hour?",
          "Would you like to keep unpacking what happened, or gently test a kinder perspective together?",
        ],
        seed
      )
    );
  }

  return paragraphs.join("\n\n");
}

export async function generateCheckInReflection(input: {
  moodScore: number;
  energyLevel: number;
  sleepHours?: number | null;
  emotions: string[];
  note: string;
}): Promise<{
  reflection: string;
  suggestedExercise: string;
  crisisFlagged: boolean;
}> {
  const safety = assessSafety(input.note);
  if (safety.crisisFlagged) {
    return {
      reflection:
        "Thank you for being honest in your check-in. Because your note mentions serious pain, please consider reaching out to someone who can support you right now—call or text 988 (US/CA) or open your Safety Plan for trusted contacts.",
      suggestedExercise: "54321-grounding",
      crisisFlagged: true,
    };
  }

  const mood = getMoodOption(input.moodScore);
  const analysis = analyzeText(`${input.emotions.join(" ")} ${input.note}`);
  const topEmotion = input.emotions[0]?.toLowerCase();

  let suggestedExercise = analysis.suggestedExercise || "box-breathing";
  if (input.moodScore <= 2 && !analysis.suggestedExercise) {
    suggestedExercise = "self-compassion-break";
  } else if (input.sleepHours && input.sleepHours <= 5.5) {
    suggestedExercise = "478-breathing";
  } else if (input.moodScore >= 4) {
    suggestedExercise = "box-breathing";
  }

  const sleepNote =
    input.sleepHours && input.sleepHours <= 5.5
      ? ` With only ${input.sleepHours}h of sleep, keeping expectations gentle today really matters.`
      : input.sleepHours && input.sleepHours >= 7.5 && input.moodScore >= 4
        ? ` That ${input.sleepHours}h of rest seems to be giving you a steady foundation.`
        : "";

  let reflection: string;
  if (input.moodScore <= 2) {
    reflection = `Checking in as ${mood.label.toLowerCase()}${
      topEmotion ? ` and ${topEmotion}` : ""
    } takes quiet honesty. You don't need to power through at full speed—pick one tiny anchor and give yourself permission to move slowly.${sleepNote}`;
  } else if (input.moodScore === 3) {
    reflection = `A steady middle day is worth honoring${
      topEmotion ? `, especially while navigating feeling ${topEmotion}` : ""
    }.${
      input.energyLevel <= 2
        ? " Since your energy is dipping, a short breath reset or screen-free pause could protect the rest of your day."
        : " A brief mindful pause can help keep this calm footing intact."
    }${sleepNote}`;
  } else {
    reflection = `Glad to see you feeling ${mood.label.toLowerCase()}${
      topEmotion ? ` and ${topEmotion}` : ""
    } today.${sleepNote} Take a quick mental snapshot of what supported this feeling so you can revisit it on busier days.`;
  }

  return { reflection, suggestedExercise, crisisFlagged: false };
}

export async function generateJournalReframe(input: {
  title: string;
  content: string;
  moodTag: string;
}): Promise<{
  reframe: JournalReframe;
  sentimentScore: number;
  cognitiveDistortions: string[];
  crisisFlagged: boolean;
}> {
  const combined = `${input.title}. ${input.content}`;
  const safety = assessSafety(combined);
  const analysis = analyzeText(`${input.moodTag} ${combined}`);

  const distortionNames =
    analysis.distortions.length > 0
      ? analysis.distortions
      : analysis.sentimentScore < 0
        ? ["Emotional Reasoning"]
        : [];

  const distortions: DistortionDetail[] = distortionNames.map((name) => ({
    name,
    explanation:
      COGNITIVE_DISTORTION_INFO[name]?.explanation ??
      "A common stress-driven shortcut where our mind narrows onto threat or self-blame.",
    gentleQuestion:
      COGNITIVE_DISTORTION_INFO[name]?.gentleQuestion ??
      "What fuller, kinder picture would you see if you zoomed out by a week?",
  }));

  if (safety.crisisFlagged) {
    return {
      reframe: {
        empathySummary:
          "Writing this down took courage. It sounds like you are in real pain right now, and you deserve warm, immediate human care rather than trying to reframe this alone.",
        distortions: [],
        balancedThought:
          "Pain this intense can make the future look closed off, yet moments of crisis do pass—and you do not have to carry tonight by yourself. Reaching out to 988 or a trusted person is a strong, caring step.",
        smallStep:
          "Call or text 988 (US/CA), text HOME to 741741, or send a quick message to one person in your Safety Plan saying 'Could you sit or talk with me for a bit?'",
        reflectionQuestion: "Who is one safe person or helpline you can connect with right now?",
        detectedEmotion: "In distress",
        engine: "solace-safety-guard",
        generatedAt: new Date().toISOString(),
      },
      sentimentScore: -0.95,
      cognitiveDistortions: [],
      crisisFlagged: true,
    };
  }

  // Optional live LLM JSON reframe
  const llmSystem =
    'You are Solace, a compassionate CBT-informed journaling assistant (not a therapist). Return ONLY valid JSON with keys: "empathySummary", "balancedThought", "smallStep", "reflectionQuestion". Each value should be 1-2 warm, grounded, specific sentences referencing the user\'s entry without clichés or toxic positivity.';
  const llm = await tryExternalLLM(
    llmSystem,
    [
      {
        role: "user",
        content: `Title: ${input.title}\nMood: ${input.moodTag}\nDetected patterns: ${distortionNames.join(", ") || "none"}\nEntry:\n${input.content}`,
      },
    ],
    600,
    { responseMimeType: "application/json" }
  );

  if (llm) {
    try {
      const cleaned = llm.text.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
      const parsed = JSON.parse(cleaned) as Partial<JournalReframe>;
      if (parsed.empathySummary && parsed.balancedThought && parsed.smallStep && parsed.reflectionQuestion) {
        return {
          reframe: {
            empathySummary: parsed.empathySummary,
            distortions,
            balancedThought: parsed.balancedThought,
            smallStep: parsed.smallStep,
            reflectionQuestion: parsed.reflectionQuestion,
            detectedEmotion: analysis.emotion,
            engine: llm.engine,
            generatedAt: new Date().toISOString(),
          },
          sentimentScore: analysis.sentimentScore,
          cognitiveDistortions: distortionNames,
          crisisFlagged: false,
        };
      }
      console.warn(
        `[Solace AI] Journal reframe from ${llm.engine} (${llm.model}) missed required JSON keys; using local CBT fallback.`
      );
    } catch (err) {
      console.warn(
        `[Solace AI] Failed to parse journal reframe JSON from ${llm.engine} (${llm.model}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  // Deterministic, topic- and distortion-aware CBT reframe
  const isPositive = analysis.sentimentScore >= 0.35;
  let empathySummary: string;
  let balancedThought: string;
  let smallStep: string;
  let reflectionQuestion: string;

  if (isPositive) {
    empathySummary = `There is a genuine sense of ${analysis.emotion.toLowerCase()} running through "${input.title}." Taking time to record steady or bright moments trains your attention to notice what actually nourishes you.`;
    balancedThought =
      "Good moments don't have to be huge or permanent to be real and meaningful. Remembering that you experienced ease today gives you grounded evidence on harder afternoons that moods truly do shift.";
    smallStep =
      "Pick one small ingredient from today—a walk, a boundary, a message, or quiet rest—and pencil a 10-minute version of it into tomorrow.";
    reflectionQuestion =
      "What choice or quality of yours helped make space for this moment?";
  } else if (analysis.topic === "work_performance") {
    empathySummary = `You're carrying real pressure around performance and expectations, and it's leaving you feeling ${analysis.emotion.toLowerCase()}. That tension is a sign that you care deeply—not proof that you're unprepared.`;
    balancedThought =
      "Feeling nervous doesn't predict failure; it often shows up right before meaningful effort. I don't need a flawless outcome for my work to be worthwhile—showing up prepared, clear, and willing to adapt is enough, and even an imperfect moment is recoverable.";
    smallStep =
      "Write down the single smallest 10-minute step (like rehearsing just your opening two sentences or finishing one concrete item), then take four rounds of Box Breathing.";
    reflectionQuestion =
      "What is one past challenge you felt this unsure about that you still managed to get through?";
  } else if (analysis.topic === "rest_sleep") {
    empathySummary = `Exhaustion and the pressure to keep going are pulling you in opposite directions here. When your tank is low, your mind naturally frames unfinished tasks as emergencies.`;
    balancedThought =
      "Rest is part of doing sustainable work, not a failure of discipline. Pausing tonight won't erase my progress; it restores the clarity and patience I'll need when I return tomorrow.";
    smallStep =
      "Park tomorrow's top two priorities on a sticky note so your brain stops holding them, dim one bright light, and try 3 minutes of 4-7-8 breathing.";
    reflectionQuestion =
      "What would you gently give yourself permission to leave at 'good enough' until tomorrow?";
  } else if (analysis.topic === "relationships") {
    empathySummary = `This entry holds tender feelings around connection and how you're seen by others. Uncertainty in relationships easily invites our minds to fill in the blanks with self-doubt.`;
    balancedThought =
      "A quiet reply, awkward moment, or tense conversation is rarely the full story of my worth or the whole relationship. People carry busy, distracted inner worlds of their own, and clarity usually comes from gentle communication rather than guessing.";
    smallStep =
      "Decide whether a brief, low-pressure check-in text feels right—or give the situation 24 hours of breathing room while doing something comforting for yourself.";
    reflectionQuestion =
      "What is a kinder, equally plausible explanation for what happened that doesn't put all the blame on you?";
  } else {
    empathySummary = `It sounds like you've been holding a lot of ${analysis.emotion.toLowerCase()} energy in "${input.title}." Putting it on the page creates a little healthy distance between you and the feeling.`;
    balancedThought =
      "This moment is genuinely tough, and my feelings deserve patience—yet a hard day or a harsh thought is not a permanent verdict on who I am or how the rest of the week will unfold. I can hold discomfort and still take one steady, compassionate step.";
    smallStep =
      "Step away from the screen for five minutes: drink a glass of water, soften your shoulders, and try a brief 5-4-3-2-1 grounding or self-compassion pause.";
    reflectionQuestion =
      distortions[0]?.gentleQuestion ??
      "If someone you deeply cared about handed you this exact journal entry, what would you want them to hear first?";
  }

  return {
    reframe: {
      empathySummary,
      distortions,
      balancedThought,
      smallStep,
      reflectionQuestion,
      detectedEmotion: analysis.emotion,
      engine: "solace-cbt-v1",
      generatedAt: new Date().toISOString(),
    },
    sentimentScore: analysis.sentimentScore,
    cognitiveDistortions: distortionNames,
    crisisFlagged: false,
  };
}

export function interpretScreening(phqTotal: number, gadTotal: number): string {
  const parts: string[] = [];
  if (phqTotal >= 3) {
    parts.push(
      `Your PHQ-2 mood score (${phqTotal}/6) suggests notable low-mood symptoms over the past two weeks.`
    );
  } else {
    parts.push(
      `Your PHQ-2 mood score (${phqTotal}/6) is in the lower range over the past two weeks.`
    );
  }

  if (gadTotal >= 3) {
    parts.push(
      `Your GAD-2 anxiety score (${gadTotal}/6) suggests elevated worry or restlessness.`
    );
  } else {
    parts.push(
      `Your GAD-2 anxiety score (${gadTotal}/6) is in the lower range.`
    );
  }

  if (phqTotal >= 3 || gadTotal >= 3) {
    parts.push(
      "This brief check is not a diagnosis, and a score of 3 or higher is a helpful cue to share your exported summary with a primary care doctor, campus counselor, or licensed therapist."
    );
  } else {
    parts.push(
      "This is a non-diagnostic snapshot—keep nurturing the routines, rest, and check-ins that support you, and reach out for support whenever things shift."
    );
  }

  return parts.join(" ");
}

export function generateConversationTitle(firstMessage: string): string {
  const cleaned = firstMessage
    .replace(/\s+/g, " ")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!cleaned) return "Quiet check-in";
  if (cleaned.length <= 42) return cleaned;
  const truncated = cleaned.slice(0, 42);
  const lastSpace = truncated.lastIndexOf(" ");
  return `${lastSpace > 18 ? truncated.slice(0, lastSpace) : truncated}…`;
}
