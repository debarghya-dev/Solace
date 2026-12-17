import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import {
  conversations,
  exerciseSessions,
  journalEntries,
  messages,
  moodCheckIns,
  safetyPlans,
  users,
  wellnessScreenings,
  type User,
} from "@/db/schema";
import { DEMO_USER_EMAIL, getMoodOption } from "@/lib/constants";

function daysAgo(days: number, hourUtc = 14, minuteUtc = 15): Date {
  const now = new Date();
  const d = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - days,
      hourUtc,
      minuteUtc,
      0
    )
  );
  // Ensure we never place a "today" seed timestamp in the future
  if (d.getTime() > now.getTime()) {
    return new Date(now.getTime() - 2 * 60 * 60 * 1000);
  }
  return d;
}

function randomNonLoginHash(): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const secret = crypto.randomBytes(32).toString("hex");
  const derived = crypto.scryptSync(secret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

const DEMO_CACHE_TTL_MS = 5 * 60 * 1000;

const globalForDemo = globalThis as typeof globalThis & {
  __solaceDemoUserCache?: { user: User; expiresAt: number };
  __solaceDemoSeedInFlight?: Promise<User> | null;
};

export async function ensureDemoUserSeeded(options?: {
  forceReset?: boolean;
}): Promise<User> {
  const forceReset = options?.forceReset ?? false;

  if (!forceReset) {
    const cached = globalForDemo.__solaceDemoUserCache;
    if (cached && cached.expiresAt > Date.now()) {
      return cached.user;
    }
    if (globalForDemo.__solaceDemoSeedInFlight) {
      return globalForDemo.__solaceDemoSeedInFlight;
    }
  } else {
    globalForDemo.__solaceDemoUserCache = undefined;
  }

  const run = runEnsureDemoUserSeeded(forceReset)
    .then((user) => {
      globalForDemo.__solaceDemoUserCache = {
        user,
        expiresAt: Date.now() + DEMO_CACHE_TTL_MS,
      };
      return user;
    })
    .finally(() => {
      if (globalForDemo.__solaceDemoSeedInFlight === run) {
        globalForDemo.__solaceDemoSeedInFlight = null;
      }
    });

  globalForDemo.__solaceDemoSeedInFlight = run;
  return run;
}

async function lookupDemoUser() {
  const rows = await db
    .select({
      user: users,
      checkInId: moodCheckIns.id,
    })
    .from(users)
    .leftJoin(moodCheckIns, eq(moodCheckIns.userId, users.id))
    .where(eq(users.email, DEMO_USER_EMAIL))
    .limit(1);

  return {
    user: rows[0]?.user,
    alreadySeeded: Boolean(rows[0]?.checkInId),
  };
}

async function runEnsureDemoUserSeeded(forceReset: boolean): Promise<User> {
  const initial = await lookupDemoUser();
  if (initial.user && initial.alreadySeeded && !forceReset) {
    return initial.user;
  }

  // Serialize seeding across concurrent processes/workers on a single pinned connection
  const lockClient = await pool.connect();
  try {
    await lockClient.query("SELECT pg_advisory_lock(7041923)");
    try {
      return await seedDemoUserLocked(forceReset);
    } finally {
      await lockClient.query("SELECT pg_advisory_unlock(7041923)").catch(() => {});
    }
  } finally {
    lockClient.release();
  }
}

async function seedDemoUserLocked(forceReset: boolean): Promise<User> {
  const checked = await lookupDemoUser();
  let demoUser = checked.user;
  if (demoUser && checked.alreadySeeded && !forceReset) {
    return demoUser;
  }

  if (!demoUser) {
    const [created] = await db
      .insert(users)
      .values({
        email: DEMO_USER_EMAIL,
        displayName: "Maya Lin",
        passwordHash: randomNonLoginHash(),
        isDemo: true,
        preferredMode: "listen",
      })
      .onConflictDoNothing()
      .returning();

    if (created) {
      demoUser = created;
    } else {
      const [refetched] = await db
        .select()
        .from(users)
        .where(eq(users.email, DEMO_USER_EMAIL))
        .limit(1);
      demoUser = refetched;
    }
  }

  if (!demoUser) {
    throw new Error("Failed to create or locate demo workspace user.");
  }

  if (forceReset) {
    await Promise.all([
      db.delete(moodCheckIns).where(eq(moodCheckIns.userId, demoUser.id)),
      db.delete(conversations).where(eq(conversations.userId, demoUser.id)),
      db.delete(journalEntries).where(eq(journalEntries.userId, demoUser.id)),
      db.delete(exerciseSessions).where(eq(exerciseSessions.userId, demoUser.id)),
      db.delete(wellnessScreenings).where(eq(wellnessScreenings.userId, demoUser.id)),
      db.delete(safetyPlans).where(eq(safetyPlans.userId, demoUser.id)),
    ]);
  }

  // 14-day realistic, nuanced emotional arc (skipping day 7 so streak is an authentic 7 days: days 0..6)
  const checkInSeeds: {
    daysBack: number;
    hour: number;
    moodScore: number;
    energyLevel: number;
    sleepHours: number;
    emotions: string[];
    note: string;
    aiReflection: string;
    suggestedExercise: string;
  }[] = [
    {
      daysBack: 13,
      hour: 15,
      moodScore: 3,
      energyLevel: 3,
      sleepHours: 7,
      emotions: ["Focused", "Restless"],
      note: "Kicked off project planning. A lot of moving pieces, trying to pace myself.",
      aiReflection:
        "A steady start while holding some restlessness. Breaking the plan into one clear next milestone can keep momentum calm.",
      suggestedExercise: "box-breathing",
    },
    {
      daysBack: 12,
      hour: 16,
      moodScore: 4,
      energyLevel: 4,
      sleepHours: 7.5,
      emotions: ["Calm", "Hopeful"],
      note: "Morning walk before opening my laptop made the whole afternoon gentler.",
      aiReflection:
        "That 7.5h of rest and an unhurried morning walk gave you a steady foundation today.",
      suggestedExercise: "box-breathing",
    },
    {
      daysBack: 11,
      hour: 19,
      moodScore: 2,
      energyLevel: 2,
      sleepHours: 5.5,
      emotions: ["Anxious", "Tired"],
      note: "Stayed up too late rewriting slides and woke up already behind.",
      aiReflection:
        "With only 5.5h of sleep, keeping expectations gentle today really matters. Try winding down a little earlier tonight.",
      suggestedExercise: "478-breathing",
    },
    {
      daysBack: 10,
      hour: 18,
      moodScore: 2,
      energyLevel: 2,
      sleepHours: 5,
      emotions: ["Overwhelmed", "Self-critical"],
      note: "Two deadlines moved up on the same week. Kept blaming myself for not starting sooner.",
      aiReflection:
        "Checking in as low and overwhelmed takes quiet honesty. Pick one tiny anchor and let the rest wait.",
      suggestedExercise: "self-compassion-break",
    },
    {
      daysBack: 9,
      hour: 14,
      moodScore: 3,
      energyLevel: 3,
      sleepHours: 6.5,
      emotions: ["Tired", "Focused"],
      note: "Caught up on a little sleep and asked Hannah to review the outline with me.",
      aiReflection:
        "Reaching out for a second pair of eyes is a grounded way to ease the weight of a busy week.",
      suggestedExercise: "muscle-release",
    },
    {
      daysBack: 8,
      hour: 17,
      moodScore: 4,
      energyLevel: 3,
      sleepHours: 8,
      emotions: ["Grateful", "Calm"],
      note: "Cooked dinner with friends and kept my phone in the hallway.",
      aiReflection:
        "Glad to see you feeling calm and grateful. Protecting screen-free time clearly supports your steadiness.",
      suggestedExercise: "box-breathing",
    },
    {
      daysBack: 6,
      hour: 15,
      moodScore: 3,
      energyLevel: 3,
      sleepHours: 6.5,
      emotions: ["Restless", "Anxious"],
      note: "Sunday evening jitters creeping in ahead of review week.",
      aiReflection:
        "Sunday-evening anticipation is so common. A brief sensory grounding pause can bring you back into tonight.",
      suggestedExercise: "54321-grounding",
    },
    {
      daysBack: 5,
      hour: 18,
      moodScore: 2,
      energyLevel: 2,
      sleepHours: 5.5,
      emotions: ["Anxious", "Overwhelmed"],
      note: "Back-to-back critiques and my shoulders feel glued to my ears.",
      aiReflection:
        "Long stretches of evaluation take a real toll, especially on 5.5h of sleep. Soften your body before revisiting feedback.",
      suggestedExercise: "muscle-release",
    },
    {
      daysBack: 4,
      hour: 14,
      moodScore: 3,
      energyLevel: 3,
      sleepHours: 7,
      emotions: ["Focused", "Tired"],
      note: "Did four cycles of box breathing before lunch. Quieter head than yesterday.",
      aiReflection:
        "A steady middle day is worth honoring—small pauses like box breathing are quietly adding up.",
      suggestedExercise: "box-breathing",
    },
    {
      daysBack: 3,
      hour: 16,
      moodScore: 4,
      energyLevel: 4,
      sleepHours: 7.5,
      emotions: ["Calm", "Focused"],
      note: "Finished the core prototype and actually stepped outside for afternoon sun.",
      aiReflection:
        "Glad to see you feeling calm and focused today. That 7.5h of rest seems to be giving you a steady foundation.",
      suggestedExercise: "box-breathing",
    },
    {
      daysBack: 2,
      hour: 19,
      moodScore: 3,
      energyLevel: 3,
      sleepHours: 6,
      emotions: ["Anxious", "Hopeful"],
      note: "Nervous about presenting live, yet genuinely proud of how far it came.",
      aiReflection:
        "Holding nerves and pride side by side is very human—both point to how much you care.",
      suggestedExercise: "physiological-sigh",
    },
    {
      daysBack: 1,
      hour: 17,
      moodScore: 4,
      energyLevel: 4,
      sleepHours: 8,
      emotions: ["Grateful", "Calm"],
      note: "Rehearsed once with a friend and slept a full eight hours. Feeling lighter.",
      aiReflection:
        "That 8h of rest and gentle practice with a friend clearly paid off. Take a snapshot of what helped.",
      suggestedExercise: "box-breathing",
    },
    {
      daysBack: 0,
      hour: 13,
      moodScore: 4,
      energyLevel: 4,
      sleepHours: 7.5,
      emotions: ["Calm", "Hopeful"],
      note: "A few fluttering butterflies before demo day, but mostly grounded after tea.",
      aiReflection:
        "Glad to see you feeling calm and hopeful today. Those gentle butterflies can sit right alongside your steadiness.",
      suggestedExercise: "box-breathing",
    },
  ];

  await db.insert(moodCheckIns).values(
    checkInSeeds.map((item) => ({
      userId: demoUser.id,
      moodScore: item.moodScore,
      moodLabel: getMoodOption(item.moodScore).label,
      energyLevel: item.energyLevel,
      sleepHours: item.sleepHours,
      emotions: item.emotions,
      note: item.note,
      aiReflection: item.aiReflection,
      suggestedExercise: item.suggestedExercise,
      crisisFlagged: false,
      createdAt: daysAgo(item.daysBack, item.hour, 20),
    }))
  );

  // 2 realistic seeded AI Companion conversations
  const [conv1] = await db
    .insert(conversations)
    .values({
      userId: demoUser.id,
      title: "Pre-presentation nerves & racing thoughts",
      mode: "cbt",
      crisisFlagged: false,
      createdAt: daysAgo(2, 19, 30),
      updatedAt: daysAgo(2, 19, 38),
    })
    .returning();

  await db.insert(messages).values([
    {
      conversationId: conv1.id,
      role: "user",
      content:
        "I keep worrying I'll freeze up during our demo presentation and everyone will think I don't know what I'm doing. It feels like one stumble would ruin everything.",
      detectedEmotion: "Anxious",
      sentimentScore: -0.62,
      cognitiveDistortions: ["Catastrophizing", "Mind Reading", "Fortune Telling"],
      riskLevel: "low",
      crisisFlagged: false,
      createdAt: daysAgo(2, 19, 30),
    },
    {
      conversationId: conv1.id,
      role: "assistant",
      content:
        "It makes complete sense that your mind is keyed up around this. When something you've poured real care into is on the line, your nervous system tries to protect you by rehearsing every way it could go wrong.\n\nOne gentle pattern worth noticing here is **catastrophizing**—jumping straight to the idea that a single pause would ruin the whole demo, paired with a touch of **mind reading** about what the room will think. In reality, audiences rarely remember a brief pause; they remember clarity and warmth.\n\nWhat is the most realistic, ordinary outcome—and if you did lose your place for three seconds, what would you simply do next?",
      detectedEmotion: "Anxious",
      sentimentScore: -0.62,
      cognitiveDistortions: ["Catastrophizing", "Mind Reading"],
      riskLevel: "low",
      crisisFlagged: false,
      suggestedExercise: "box-breathing",
      engine: "solace-cbt-v1",
      createdAt: daysAgo(2, 19, 31),
    },
    {
      conversationId: conv1.id,
      role: "user",
      content:
        "Honestly, I'd probably just take a sip of water, glance at my opening card, and keep going. I did build the whole flow myself, so I actually know it well.",
      detectedEmotion: "Calm",
      sentimentScore: 0.35,
      cognitiveDistortions: [],
      riskLevel: "low",
      crisisFlagged: false,
      createdAt: daysAgo(2, 19, 36),
    },
    {
      conversationId: conv1.id,
      role: "assistant",
      content:
        "Look how steady and grounded that answer is. You just moved from an invisible worst-case script to a concrete, calm plan—and reminded yourself of real evidence: you built this and know it deeply.\n\nKeeping that tiny cue card and a glass of water nearby gives your brain proof that you have a safety net. Before you step up, even two quiet minutes of Box Breathing can settle the adrenaline into clear focus.\n\nWould you like to write down just your very first opening sentence so tomorrow starts effortlessly?",
      detectedEmotion: "Hopeful",
      sentimentScore: 0.48,
      cognitiveDistortions: [],
      riskLevel: "low",
      crisisFlagged: false,
      suggestedExercise: "box-breathing",
      engine: "solace-cbt-v1",
      createdAt: daysAgo(2, 19, 38),
    },
  ]);

  const [conv2] = await db
    .insert(conversations)
    .values({
      userId: demoUser.id,
      title: "Unwinding guilt around taking a break",
      mode: "listen",
      crisisFlagged: false,
      createdAt: daysAgo(5, 20, 10),
      updatedAt: daysAgo(5, 20, 14),
    })
    .returning();

  await db.insert(messages).values([
    {
      conversationId: conv2.id,
      role: "user",
      content:
        "I'm exhausted after back-to-back reviews, yet I feel guilty closing my laptop at 8pm. I keep thinking I should be doing more.",
      detectedEmotion: "Self-critical",
      sentimentScore: -0.5,
      cognitiveDistortions: ["Should Statements", "Emotional Reasoning"],
      riskLevel: "low",
      crisisFlagged: false,
      createdAt: daysAgo(5, 20, 10),
    },
    {
      conversationId: conv2.id,
      role: "assistant",
      content:
        "That tug-of-war between needing rest and feeling like you haven't 'earned' it is deeply wearing. After a day of back-to-back reviews, your mind has already done heavy emotional and cognitive lifting.\n\nNotice how sharp the word **should** sounds when you're depleted. Rest isn't a reward for reaching the bottom of an endless list—it's what lets you wake up with patience and clarity tomorrow.\n\nIf you could take just one expectation off your plate for the rest of tonight, what would it be?",
      detectedEmotion: "Self-critical",
      sentimentScore: -0.5,
      cognitiveDistortions: ["Should Statements"],
      riskLevel: "low",
      crisisFlagged: false,
      suggestedExercise: "self-compassion-break",
      engine: "solace-cbt-v1",
      createdAt: daysAgo(5, 20, 14),
    },
  ]);

  // 3 seeded journal entries (2 with rich CBT reframes, 1 ready to reframe live during a demo!)
  await db.insert(journalEntries).values([
    {
      userId: demoUser.id,
      title: "After the quiet feedback session",
      promptType: "thought-record",
      moodTag: "Anxious",
      content:
        "During design review today, my mentor barely nodded and jumped straight to three edge-case questions. On the walk home I kept thinking she probably thinks my work is sloppy and that I'm falling behind everyone else. Even though she said the core concept was strong at the start, that part vanished from my head immediately.",
      sentimentScore: -0.48,
      cognitiveDistortions: ["Mind Reading", "Discounting the Positive"],
      aiReframe: {
        empathySummary:
          "You're carrying lingering self-doubt after a fast-paced critique. It's completely natural for neutral facial expressions and pointed questions to sting when you care deeply about your craft.",
        distortions: [
          {
            name: "Mind Reading",
            explanation:
              "Assuming you know what others are thinking about you—usually something harsh—without direct evidence.",
            gentleQuestion:
              "What are two other, less personal reasons a mentor might jump straight to edge cases?",
          },
          {
            name: "Discounting the Positive",
            explanation:
              "Brushing off real effort or praise—like hearing the core concept was strong—as if it didn't count.",
            gentleQuestion:
              "If a teammate received that exact opening compliment plus three edge-case notes, how would you read it?",
          },
        ],
        balancedThought:
          "Mentors usually ask sharp edge-case questions precisely when the foundation is solid enough to stress-test. One busy review doesn't cancel out the strong core concept she explicitly praised, nor does it mean I'm behind.",
        smallStep:
          "List the three edge-case questions as plain, neutral action items—and place the note 'core concept is strong' right at the top of the page.",
        reflectionQuestion:
          "Which single edge case would feel most satisfying to solve first tomorrow morning?",
        detectedEmotion: "Anxious",
        engine: "solace-cbt-v1",
        generatedAt: daysAgo(5, 19, 0).toISOString(),
      },
      crisisFlagged: false,
      createdAt: daysAgo(5, 18, 45),
      updatedAt: daysAgo(5, 19, 0),
    },
    {
      userId: demoUser.id,
      title: "Twenty quiet minutes in the park",
      promptType: "wins",
      moodTag: "Grateful",
      content:
        "Left my headphones in my bag and sat on a bench watching the late afternoon light move across the trees. Realized I hadn't let my shoulders drop all week. Later I cooked noodles with Hannah and laughed until my cheeks hurt. Small, ordinary evening—and I want to remember how steady it felt.",
      sentimentScore: 0.72,
      cognitiveDistortions: [],
      aiReframe: {
        empathySummary:
          "There is a warm, restorative steadiness running through this entry. Pausing to savor ordinary sunlight and shared laughter helps anchor what genuinely refills your energy.",
        distortions: [],
        balancedThought:
          "Restorative moments don't need to be elaborate or earned through burnout. Twenty quiet minutes without input and one connected meal were enough to visibly soften a tense week.",
        smallStep:
          "Protect one 15-minute headphone-free walk later this week as a recurring gift to your nervous system.",
        reflectionQuestion:
          "What tiny cue could remind you to drop your shoulders before the week reaches a boiling point?",
        detectedEmotion: "Grateful",
        engine: "solace-cbt-v1",
        generatedAt: daysAgo(1, 21, 10).toISOString(),
      },
      crisisFlagged: false,
      createdAt: daysAgo(1, 21, 0),
      updatedAt: daysAgo(1, 21, 10),
    },
    {
      userId: demoUser.id,
      title: "Feeling like I should never fall behind",
      promptType: "unwind",
      moodTag: "Overwhelmed",
      content:
        "I crossed off five things today, yet I'm only staring at the two unfinished tasks. I always tell myself I should be more organized and that a messy afternoon is a total waste of a day. I know I'm tired, I just find it hard to switch off without feeling guilty.",
      sentimentScore: -0.52,
      cognitiveDistortions: [],
      aiReframe: null,
      crisisFlagged: false,
      createdAt: daysAgo(0, 11, 30),
      updatedAt: daysAgo(0, 11, 30),
    },
  ]);

  // 6 completed coping exercise sessions
  await db.insert(exerciseSessions).values([
    {
      userId: demoUser.id,
      exerciseSlug: "box-breathing",
      exerciseTitle: "Box Breathing",
      category: "breathing",
      durationSeconds: 120,
      moodBefore: 2,
      moodAfter: 4,
      reflectionNote: "Heart rate slowed down right before lunch.",
      completedAt: daysAgo(4, 13, 15),
    },
    {
      userId: demoUser.id,
      exerciseSlug: "478-breathing",
      exerciseTitle: "4-7-8 Restful Breath",
      category: "breathing",
      durationSeconds: 180,
      moodBefore: 2,
      moodAfter: 3,
      reflectionNote: "Helped me drift off without scrolling.",
      completedAt: daysAgo(6, 22, 10),
    },
    {
      userId: demoUser.id,
      exerciseSlug: "54321-grounding",
      exerciseTitle: "5-4-3-2-1 Grounding",
      category: "grounding",
      durationSeconds: 180,
      moodBefore: 2,
      moodAfter: 4,
      reflectionNote: "Noticing warm mug and rain on the window stopped the spiral.",
      completedAt: daysAgo(5, 19, 20),
    },
    {
      userId: demoUser.id,
      exerciseSlug: "muscle-release",
      exerciseTitle: "Progressive Muscle Release",
      category: "rest",
      durationSeconds: 240,
      moodBefore: 3,
      moodAfter: 4,
      reflectionNote: "Didn't realize how tightly I was clenching my jaw.",
      completedAt: daysAgo(3, 20, 0),
    },
    {
      userId: demoUser.id,
      exerciseSlug: "physiological-sigh",
      exerciseTitle: "Physiological Sigh",
      category: "breathing",
      durationSeconds: 60,
      moodBefore: 3,
      moodAfter: 4,
      reflectionNote: "Quick reset right before practicing my talk.",
      completedAt: daysAgo(2, 16, 40),
    },
    {
      userId: demoUser.id,
      exerciseSlug: "self-compassion-break",
      exerciseTitle: "Self-Compassion Pause",
      category: "rest",
      durationSeconds: 120,
      moodBefore: 3,
      moodAfter: 4,
      reflectionNote: "Gentle reminder to speak kindly to myself.",
      completedAt: daysAgo(1, 15, 0),
    },
  ]);

  // 2 historical PHQ-2 / GAD-2 wellness pulse screenings
  await db.insert(wellnessScreenings).values([
    {
      userId: demoUser.id,
      phq1: 1,
      phq2: 1,
      gad1: 2,
      gad2: 1,
      phqTotal: 2,
      gadTotal: 3,
      summaryNote:
        "Your PHQ-2 mood score (2/6) is in the lower range over the past two weeks. Your GAD-2 anxiety score (3/6) suggests elevated worry or restlessness. This brief check is not a diagnosis, and a score of 3 or higher is a helpful cue to share your exported summary with a primary care doctor, campus counselor, or licensed therapist.",
      createdAt: daysAgo(10, 16, 0),
    },
    {
      userId: demoUser.id,
      phq1: 1,
      phq2: 0,
      gad1: 1,
      gad2: 1,
      phqTotal: 1,
      gadTotal: 2,
      summaryNote:
        "Your PHQ-2 mood score (1/6) is in the lower range over the past two weeks. Your GAD-2 anxiety score (2/6) is in the lower range. This is a non-diagnostic snapshot—keep nurturing the routines, rest, and check-ins that support you, and reach out for support whenever things shift.",
      createdAt: daysAgo(1, 18, 0),
    },
  ]);

  // Thoughtful Stanley-Brown inspired Personal Safety Plan
  await db
    .insert(safetyPlans)
    .values({
      userId: demoUser.id,
      warningSigns: [
        "Sleeping under 5.5 hours for two or more nights in a row",
        "Skipping meals or ignoring texts from close friends",
        "Tight chest, clenched jaw, and spiraling 'all-or-nothing' thoughts late at night",
      ],
      copingSteps: [
        "Step away from screens and run cool water over my wrists",
        "Complete 4 rounds of Box Breathing or the 5-4-3-2-1 sensory reset",
        "Make chamomile tea and walk around the block without headphones",
      ],
      reasonsToStay: [
        "Sunday dinners and laughing with my sister Claire and friend Hannah",
        "Quiet sunny mornings with coffee and sketching",
        "Future trips, projects, and people I haven't even met yet",
      ],
      safeEnvironment: [
        "Move into a shared, well-lit room or sit at the neighborhood café",
        "Keep my phone charged and ask a friend to stay on a call if I feel overwhelmed",
      ],
      trustedContacts: [
        {
          id: "contact-1",
          name: "Hannah Park",
          relationship: "Close friend & roommate",
          phone: "555-0148",
        },
        {
          id: "contact-2",
          name: "Claire Lin",
          relationship: "Older sister",
          phone: "555-0192",
        },
      ],
      professionalContact: "Dr. Priya Nair · Campus Counseling Center (555-0175)",
      updatedAt: daysAgo(3, 12, 0),
    })
    .onConflictDoNothing();

  return demoUser;
}
