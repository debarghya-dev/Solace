import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export interface DistortionDetail {
  name: string;
  explanation: string;
  gentleQuestion: string;
}

export interface JournalReframe {
  empathySummary: string;
  distortions: DistortionDetail[];
  balancedThought: string;
  smallStep: string;
  reflectionQuestion: string;
  detectedEmotion: string;
  engine: string;
  generatedAt: string;
}

export interface TrustedContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
}

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  preferredMode: text("preferred_mode").notNull().default("listen"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)]
);

export const moodCheckIns = pgTable(
  "mood_check_ins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    moodScore: integer("mood_score").notNull(),
    moodLabel: text("mood_label").notNull(),
    energyLevel: integer("energy_level").notNull().default(3),
    sleepHours: real("sleep_hours"),
    emotions: jsonb("emotions").$type<string[]>().notNull().default([]),
    note: text("note").notNull().default(""),
    aiReflection: text("ai_reflection").notNull().default(""),
    suggestedExercise: text("suggested_exercise"),
    crisisFlagged: boolean("crisis_flagged").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("mood_check_ins_user_created_idx").on(table.userId, table.createdAt)]
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    mode: text("mode").notNull().default("listen"),
    crisisFlagged: boolean("crisis_flagged").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("conversations_user_updated_idx").on(table.userId, table.updatedAt)]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'user' | 'assistant'
    content: text("content").notNull(),
    detectedEmotion: text("detected_emotion"),
    sentimentScore: real("sentiment_score"),
    cognitiveDistortions: jsonb("cognitive_distortions").$type<string[]>().notNull().default([]),
    riskLevel: text("risk_level").notNull().default("low"), // 'low' | 'elevated' | 'crisis'
    crisisFlagged: boolean("crisis_flagged").notNull().default(false),
    suggestedExercise: text("suggested_exercise"),
    engine: text("engine"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("messages_conv_created_idx").on(table.conversationId, table.createdAt)]
);

export const journalEntries = pgTable(
  "journal_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    promptType: text("prompt_type").notNull().default("free"),
    content: text("content").notNull(),
    moodTag: text("mood_tag").notNull().default("Steady"),
    sentimentScore: real("sentiment_score"),
    cognitiveDistortions: jsonb("cognitive_distortions").$type<string[]>().notNull().default([]),
    aiReframe: jsonb("ai_reframe").$type<JournalReframe | null>(),
    crisisFlagged: boolean("crisis_flagged").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("journal_entries_user_created_idx").on(table.userId, table.createdAt)]
);

export const exerciseSessions = pgTable(
  "exercise_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    exerciseSlug: text("exercise_slug").notNull(),
    exerciseTitle: text("exercise_title").notNull(),
    category: text("category").notNull(),
    durationSeconds: integer("duration_seconds").notNull(),
    moodBefore: integer("mood_before"),
    moodAfter: integer("mood_after"),
    reflectionNote: text("reflection_note").notNull().default(""),
    completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("exercise_sessions_user_completed_idx").on(table.userId, table.completedAt)]
);

export const wellnessScreenings = pgTable(
  "wellness_screenings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    phq1: integer("phq1").notNull(),
    phq2: integer("phq2").notNull(),
    gad1: integer("gad1").notNull(),
    gad2: integer("gad2").notNull(),
    phqTotal: integer("phq_total").notNull(),
    gadTotal: integer("gad_total").notNull(),
    summaryNote: text("summary_note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("wellness_screenings_user_created_idx").on(table.userId, table.createdAt)]
);

export const safetyPlans = pgTable("safety_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  warningSigns: jsonb("warning_signs").$type<string[]>().notNull().default([]),
  copingSteps: jsonb("coping_steps").$type<string[]>().notNull().default([]),
  reasonsToStay: jsonb("reasons_to_stay").$type<string[]>().notNull().default([]),
  safeEnvironment: jsonb("safe_environment").$type<string[]>().notNull().default([]),
  trustedContacts: jsonb("trusted_contacts").$type<TrustedContact[]>().notNull().default([]),
  professionalContact: text("professional_contact").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type MoodCheckIn = typeof moodCheckIns.$inferSelect;
export type Conversation = typeof conversations.$inferSelect;
export type Message = typeof messages.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type ExerciseSession = typeof exerciseSessions.$inferSelect;
export type WellnessScreening = typeof wellnessScreenings.$inferSelect;
export type SafetyPlan = typeof safetyPlans.$inferSelect;
