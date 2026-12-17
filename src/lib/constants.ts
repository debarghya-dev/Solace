export const DEMO_USER_EMAIL = "maya.demo@solace.local";

export interface MoodOption {
  score: 1 | 2 | 3 | 4 | 5;
  label: string;
  description: string;
  color: string;
  bgTint: string;
  borderTint: string;
}

export const MOOD_OPTIONS: MoodOption[] = [
  {
    score: 1,
    label: "Heavy",
    description: "Drained or hurting",
    color: "#9E4B3B",
    bgTint: "#F8EAE6",
    borderTint: "#E3BEB4",
  },
  {
    score: 2,
    label: "Low",
    description: "Tense or worn down",
    color: "#C97B5D",
    bgTint: "#F7EBE5",
    borderTint: "#E7C7B8",
  },
  {
    score: 3,
    label: "Steady",
    description: "Neutral and moving",
    color: "#6C7A72",
    bgTint: "#EFECE6",
    borderTint: "#D6D1C7",
  },
  {
    score: 4,
    label: "Calm",
    description: "Grounded and clear",
    color: "#3B6E5C",
    bgTint: "#E6EFEA",
    borderTint: "#B9D1C5",
  },
  {
    score: 5,
    label: "Bright",
    description: "Light and energized",
    color: "#2E5E4E",
    bgTint: "#DCEBE3",
    borderTint: "#9EC2B0",
  },
];

export function getMoodOption(score: number): MoodOption {
  const clamped = Math.max(1, Math.min(5, Math.round(score))) as 1 | 2 | 3 | 4 | 5;
  return MOOD_OPTIONS[clamped - 1];
}

export const EMOTION_TAGS = [
  "Anxious",
  "Overwhelmed",
  "Tired",
  "Restless",
  "Lonely",
  "Self-critical",
  "Calm",
  "Focused",
  "Grateful",
  "Hopeful",
] as const;

export const SLEEP_OPTIONS = [
  { label: "5h", value: 5 },
  { label: "6h", value: 6 },
  { label: "7h", value: 7 },
  { label: "8h", value: 8 },
  { label: "9h+", value: 9 },
] as const;

export const JOURNAL_MOOD_TAGS = [
  "Anxious",
  "Overwhelmed",
  "Heavy",
  "Steady",
  "Calm",
  "Grateful",
  "Hopeful",
] as const;

export const JOURNAL_PROMPTS = [
  {
    id: "free",
    label: "Free write",
    placeholder: "Write without editing yourself. Whatever is taking up space in your head belongs here...",
    starterTitle: "",
    starterBody: "",
  },
  {
    id: "thought-record",
    label: "Thought record",
    placeholder: "Describe the moment, the automatic thought that flashed through, and how it felt in your body...",
    starterTitle: "Untangling a stressful thought",
    starterBody:
      "What happened: \n\nThe thought stuck in my head: \n\nWhat I'm afraid it means: ",
  },
  {
    id: "unwind",
    label: "Evening unwind",
    placeholder: "Set down what you carried today so you don't have to hold it overnight...",
    starterTitle: "Setting today down",
    starterBody:
      "One thing that drained me today: \n\nOne thing I can leave until tomorrow: \n\nOne gentle moment I noticed: ",
  },
  {
    id: "wins",
    label: "Quiet wins",
    placeholder: "Even tiny acts of care—drinking water, sending one message, pausing—count.",
    starterTitle: "Small moments worth keeping",
    starterBody:
      "1. Something small I handled today: \n2. Someone or something I appreciated: \n3. How I'd like to feel tomorrow: ",
  },
] as const;

export type CompanionMode = "listen" | "cbt" | "ground";

export const COMPANION_MODES: {
  id: CompanionMode;
  label: string;
  shortDesc: string;
}[] = [
  {
    id: "listen",
    label: "Listen",
    shortDesc: "Warm, reflective space without rushing to fix",
  },
  {
    id: "cbt",
    label: "CBT Reframe",
    shortDesc: "Gently spot thought loops & test balanced views",
  },
  {
    id: "ground",
    label: "Grounding",
    shortDesc: "Short, somatic steps to steady your nervous system",
  },
];

export type ExerciseCategory = "breathing" | "grounding" | "rest";

export interface BreathPhase {
  label: string;
  instruction: string;
  seconds: number;
  scale: number; // orb scale multiplier
}

export interface ExerciseDefinition {
  slug: string;
  title: string;
  subtitle: string;
  category: ExerciseCategory;
  categoryLabel: string;
  durationLabel: string;
  defaultDurationSeconds: number;
  bestFor: string;
  evidenceNote: string;
  image: string;
  kind: "breathing" | "sensory" | "muscle" | "compassion";
  phases?: BreathPhase[];
  defaultCycles?: number;
}

export const EXERCISES: ExerciseDefinition[] = [
  {
    slug: "box-breathing",
    title: "Box Breathing",
    subtitle: "Four equal counts to slow racing thoughts and steady focus.",
    category: "breathing",
    categoryLabel: "Breathing",
    durationLabel: "2 min",
    defaultDurationSeconds: 120,
    bestFor: "Acute stress & pre-event nerves",
    evidenceNote: "Equal-ratio paced breathing helps balance autonomic arousal and heart-rate variability.",
    image: "/images/practice-breath.webp",
    kind: "breathing",
    defaultCycles: 4,
    phases: [
      { label: "Inhale", instruction: "Breathe in softly through your nose", seconds: 4, scale: 1.28 },
      { label: "Hold", instruction: "Rest gently at the top, shoulders loose", seconds: 4, scale: 1.28 },
      { label: "Exhale", instruction: "Release slowly and evenly", seconds: 4, scale: 0.84 },
      { label: "Rest", instruction: "Pause in the quiet before the next breath", seconds: 4, scale: 0.84 },
    ],
  },
  {
    slug: "478-breathing",
    title: "4-7-8 Restful Breath",
    subtitle: "An extended exhale that invites your body out of fight-or-flight.",
    category: "breathing",
    categoryLabel: "Breathing",
    durationLabel: "3 min",
    defaultDurationSeconds: 150,
    bestFor: "Evening wind-down & restlessness",
    evidenceNote: "Lengthening the exhale relative to the inhale engages the parasympathetic vagal brake.",
    image: "/images/practice-rest.webp",
    kind: "breathing",
    defaultCycles: 4,
    phases: [
      { label: "Inhale", instruction: "Draw a quiet breath in through your nose", seconds: 4, scale: 1.26 },
      { label: "Hold", instruction: "Hold softly without clenching your jaw", seconds: 7, scale: 1.26 },
      { label: "Exhale", instruction: "Let the air flow out slowly through parted lips", seconds: 8, scale: 0.8 },
    ],
  },
  {
    slug: "physiological-sigh",
    title: "Physiological Sigh",
    subtitle: "A double inhale and long exhale for a rapid one-minute reset.",
    category: "breathing",
    categoryLabel: "Breathing",
    durationLabel: "1 min",
    defaultDurationSeconds: 60,
    bestFor: "Tight chest & sudden overwhelm",
    evidenceNote: "Cyclic sighing rapidly offloads CO₂ and lowers acute physiological tension within minutes.",
    image: "/images/practice-breath.webp",
    kind: "breathing",
    defaultCycles: 5,
    phases: [
      { label: "Inhale", instruction: "Deep breath in through your nose", seconds: 3, scale: 1.18 },
      { label: "Top-up", instruction: "One quick extra sip of air at the top", seconds: 2, scale: 1.32 },
      { label: "Long Exhale", instruction: "Sigh it all the way out, unhurried", seconds: 6, scale: 0.8 },
    ],
  },
  {
    slug: "54321-grounding",
    title: "5-4-3-2-1 Grounding",
    subtitle: "Anchor your attention in the room using all five senses.",
    category: "grounding",
    categoryLabel: "Grounding",
    durationLabel: "3 min",
    defaultDurationSeconds: 180,
    bestFor: "Spiraling worry & dissociation",
    evidenceNote: "Sensory orienting shifts working memory away from future-focused threat loops to the present.",
    image: "/images/practice-ground.webp",
    kind: "sensory",
  },
  {
    slug: "muscle-release",
    title: "Progressive Muscle Release",
    subtitle: "Gently tense and soften five areas where stress quietly hides.",
    category: "rest",
    categoryLabel: "Rest & Body",
    durationLabel: "4 min",
    defaultDurationSeconds: 210,
    bestFor: "Jaw tension, headaches & burnout",
    evidenceNote: "Adapted from Jacobson's PMR to build contrast between muscular holding and genuine release.",
    image: "/images/practice-ground.webp",
    kind: "muscle",
  },
  {
    slug: "self-compassion-break",
    title: "Self-Compassion Pause",
    subtitle: "Three quiet steps to speak to yourself the way you'd speak to a friend.",
    category: "rest",
    categoryLabel: "Rest & Body",
    durationLabel: "2 min",
    defaultDurationSeconds: 120,
    bestFor: "Guilt, shame & harsh self-criticism",
    evidenceNote: "Grounded in Mindful Self-Compassion: mindfulness, common humanity, and warm self-kindness.",
    image: "/images/practice-rest.webp",
    kind: "compassion",
  },
];

export function getExerciseBySlug(slug?: string | null): ExerciseDefinition | undefined {
  if (!slug) return undefined;
  return EXERCISES.find((e) => e.slug === slug);
}

export interface HelplineResource {
  name: string;
  region: string;
  availability: string;
  description: string;
  primaryLabel: string;
  primaryHref: string;
  secondaryLabel?: string;
  secondaryHref?: string;
}

export const CRISIS_HELPLINES: HelplineResource[] = [
  {
    name: "988 Suicide & Crisis Lifeline",
    region: "United States & Canada",
    availability: "Free · Confidential · 24/7",
    description: "Connect directly with a trained crisis counselor by call or text in English or Spanish.",
    primaryLabel: "Call 988",
    primaryHref: "tel:988",
    secondaryLabel: "Text 988",
    secondaryHref: "sms:988",
  },
  {
    name: "Crisis Text Line",
    region: "US, UK & Canada",
    availability: "Free · Confidential · 24/7",
    description: "Prefer not to speak aloud? Message a trained volunteer crisis counselor via SMS.",
    primaryLabel: "Text HOME to 741741",
    primaryHref: "sms:741741?body=HOME",
  },
  {
    name: "The Trevor Project",
    region: "United States (LGBTQ+ Youth)",
    availability: "Free · Confidential · 24/7",
    description: "Affirming, specialized crisis support and suicide prevention for LGBTQ+ young people.",
    primaryLabel: "Call 1-866-488-7386",
    primaryHref: "tel:18664887386",
    secondaryLabel: "Text START to 678-678",
    secondaryHref: "sms:678678?body=START",
  },
  {
    name: "Samaritans & NHS Mental Health",
    region: "United Kingdom & Ireland",
    availability: "Free · 24/7",
    description: "Speak confidentially with Samaritans at 116 123, or call NHS 111 for urgent care.",
    primaryLabel: "Call 116 123",
    primaryHref: "tel:116123",
  },
  {
    name: "Tele-MANAS",
    region: "India",
    availability: "Free · Multilingual · 24/7",
    description: "National tele-mental health helpline connecting callers with trained counselors.",
    primaryLabel: "Call 14416",
    primaryHref: "tel:14416",
  },
  {
    name: "Find A Helpline (Global)",
    region: "130+ Countries",
    availability: "Verified directory",
    description: "Locate free, confidential local crisis lines by country and language.",
    primaryLabel: "Browse directory",
    primaryHref: "https://findahelpline.com",
  },
];

export const COGNITIVE_DISTORTION_INFO: Record<
  string,
  { explanation: string; gentleQuestion: string }
> = {
  Catastrophizing: {
    explanation:
      "Jumping straight to the worst-case outcome and treating it as almost certain to happen.",
    gentleQuestion:
      "What is the most realistic, ordinary outcome—and how could you cope if things went imperfectly?",
  },
  "All-or-Nothing Thinking": {
    explanation:
      "Seeing a situation in strict extremes (total success or total failure) with little room for the middle.",
    gentleQuestion:
      "Where is the honest middle ground between 'perfect' and 'ruined'?",
  },
  "Mind Reading": {
    explanation:
      "Assuming you know what others are thinking about you—usually something harsh—without direct evidence.",
    gentleQuestion:
      "What are two other, less personal reasons someone might have reacted that way?",
  },
  "Fortune Telling": {
    explanation:
      "Predicting that the future will turn out badly before you have all the facts.",
    gentleQuestion:
      "Have there been times you expected the worst and things turned out more manageable than feared?",
  },
  "Should Statements": {
    explanation:
      "Pressuring yourself with rigid 'should' or 'must' rules that create guilt instead of steady motivation.",
    gentleQuestion:
      "How does the sentence feel if you swap 'I should' for 'I'd like to, when I have the capacity'?",
  },
  Overgeneralization: {
    explanation:
      "Turning a single hard moment into an unending pattern using words like 'always,' 'never,' or 'every time.'",
    gentleQuestion:
      "Can you recall even one exception where this didn't happen the same way?",
  },
  "Emotional Reasoning": {
    explanation:
      "Treating a strong feeling as proof of an objective fact (e.g., feeling inadequate means being inadequate).",
    gentleQuestion:
      "Your feeling is real and valid—what concrete facts would a calm friend point to alongside it?",
  },
  "Discounting the Positive": {
    explanation:
      "Brushing off real effort or small wins as 'not counting' or 'just luck.'",
    gentleQuestion:
      "If a close friend made the same effort today, would you tell them it didn't count?",
  },
  Personalization: {
    explanation:
      "Taking full blame for something shaped by many factors outside your individual control.",
    gentleQuestion:
      "What share of this actually belongs to you, and what belongs to timing, context, or others?",
  },
};

export const SCREENING_OPTIONS = [
  { value: 0, label: "Not at all" },
  { value: 1, label: "Several days" },
  { value: 2, label: "More than half the days" },
  { value: 3, label: "Nearly every day" },
] as const;

export const SCREENING_QUESTIONS = [
  {
    key: "phq1" as const,
    domain: "PHQ-2 · Mood",
    text: "Little interest or pleasure in doing things",
  },
  {
    key: "phq2" as const,
    domain: "PHQ-2 · Mood",
    text: "Feeling down, depressed, or hopeless",
  },
  {
    key: "gad1" as const,
    domain: "GAD-2 · Anxiety",
    text: "Feeling nervous, anxious, or on edge",
  },
  {
    key: "gad2" as const,
    domain: "GAD-2 · Anxiety",
    text: "Not being able to stop or control worrying",
  },
];
