"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyTrendPoint, InsightsPayload } from "@/lib/insights";

export function MoodSparklineChart({ data }: { data: DailyTrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart
        data={data}
        margin={{ top: 10, right: 10, left: -26, bottom: 2 }}
      >
        <defs>
          <linearGradient id="solaceSageFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B6E5C" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#3B6E5C" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6E7872", fontSize: 10.5 }}
          interval="preserveStartEnd"
          minTickGap={16}
          dy={4}
        />
        <YAxis
          domain={[1, 5]}
          ticks={[1, 3, 5]}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6E7872", fontSize: 10 }}
        />
        <Tooltip
          cursor={{ stroke: "#C5D9CE", strokeWidth: 1, strokeDasharray: "3 3" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const point = payload[0]?.payload as DailyTrendPoint | undefined;
            if (!point || point.mood === null) return null;
            return (
              <div className="rounded-xl border border-[#E8E4DC] bg-white px-3 py-2 text-xs shadow-md">
                <p className="font-semibold text-[#1C2421]">
                  {point.label} · {point.moodLabel} ({point.mood}/5)
                </p>
                {point.emotions.length > 0 && (
                  <p className="mt-0.5 text-[#5C6660]">
                    {point.emotions.join(", ")}
                  </p>
                )}
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="mood"
          connectNulls
          isAnimationActive={false}
          stroke="#3B6E5C"
          strokeWidth={2.4}
          fill="url(#solaceSageFill)"
          dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#3B6E5C", strokeWidth: 2 }}
          activeDot={{ r: 5, fill: "#3B6E5C", stroke: "#FFFFFF", strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MoodEnergyChart({ trend }: { trend: DailyTrendPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <ComposedChart
        data={trend}
        margin={{ top: 10, right: 10, left: -24, bottom: 0 }}
      >
        <defs>
          <linearGradient id="insightsMoodFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3B6E5C" stopOpacity={0.25} />
            <stop offset="100%" stopColor="#3B6E5C" stopOpacity={0.01} />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="#EFECE6" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6E7872", fontSize: 10.5 }}
          minTickGap={22}
          dy={6}
        />
        <YAxis
          domain={[1, 5]}
          ticks={[1, 2, 3, 4, 5]}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6E7872", fontSize: 10.5 }}
        />
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const pt = payload[0]?.payload as DailyTrendPoint | undefined;
            if (!pt || pt.mood === null) return null;
            return (
              <div className="rounded-xl border border-[#E8E4DC] bg-white px-3.5 py-2.5 text-xs shadow-md">
                <p className="font-semibold text-[#1C2421]">{pt.label}</p>
                <p className="mt-1 font-medium text-[#3B6E5C]">
                  Mood: {pt.mood}/5 ({pt.moodLabel})
                </p>
                {pt.energy !== null && (
                  <p className="font-medium text-[#C97B5D]">
                    Energy: {pt.energy}/5
                  </p>
                )}
                {pt.sleep !== null && (
                  <p className="text-[#5C6660]">Sleep: {pt.sleep}h</p>
                )}
              </div>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="mood"
          connectNulls
          isAnimationActive={false}
          stroke="#3B6E5C"
          strokeWidth={2.5}
          fill="url(#insightsMoodFill)"
          dot={{ r: 3.5, fill: "#FFFFFF", stroke: "#3B6E5C", strokeWidth: 2 }}
        />
        <Line
          type="monotone"
          dataKey="energy"
          connectNulls
          isAnimationActive={false}
          stroke="#C97B5D"
          strokeWidth={2}
          strokeDasharray="4 4"
          dot={{ r: 2.5, fill: "#C97B5D" }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

export function EmotionFrequencyChart({
  emotionCounts,
}: {
  emotionCounts: InsightsPayload["emotionCounts"];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={emotionCounts}
        layout="vertical"
        margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
      >
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis
          type="category"
          dataKey="emotion"
          axisLine={false}
          tickLine={false}
          width={90}
          tick={{ fill: "#1C2421", fontSize: 11.5 }}
        />
        <Tooltip
          cursor={{ fill: "#F7F5F0" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const row = payload[0].payload as InsightsPayload["emotionCounts"][number];
            return (
              <div className="rounded-xl border border-[#E8E4DC] bg-white px-3 py-1.5 text-xs shadow-md">
                <span className="font-semibold text-[#1C2421]">
                  {row.emotion}:
                </span>{" "}
                {row.count} {row.count === 1 ? "time" : "times"}
              </div>
            );
          }}
        />
        <Bar
          dataKey="count"
          isAnimationActive={false}
          radius={[0, 8, 8, 0]}
          maxBarSize={20}
        >
          {emotionCounts.map((entry) => (
            <Cell
              key={entry.emotion}
              fill={
                entry.tone === "calm"
                  ? "#3B6E5C"
                  : entry.tone === "warm"
                    ? "#C97B5D"
                    : "#7D8B83"
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function SleepMoodChart({
  sleepBuckets,
}: {
  sleepBuckets: InsightsPayload["sleepBuckets"];
}) {
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart
        data={sleepBuckets}
        margin={{ top: 8, right: 8, left: -26, bottom: 0 }}
      >
        <CartesianGrid stroke="#EFECE6" strokeDasharray="3 3" vertical={false} />
        <XAxis
          dataKey="bucket"
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#5C6660", fontSize: 11 }}
        />
        <YAxis
          domain={[0, 5]}
          ticks={[1, 3, 5]}
          axisLine={false}
          tickLine={false}
          tick={{ fill: "#6E7872", fontSize: 10.5 }}
        />
        <Tooltip
          cursor={{ fill: "#F7F5F0" }}
          content={({ active, payload }) => {
            if (!active || !payload?.length) return null;
            const b = payload[0].payload as InsightsPayload["sleepBuckets"][number];
            return (
              <div className="rounded-xl border border-[#E8E4DC] bg-white px-3 py-2 text-xs shadow-md">
                <p className="font-semibold text-[#1C2421]">{b.bucket}</p>
                <p className="text-[#5C6660]">
                  {b.count > 0
                    ? `Avg mood ${b.avgMood}/5 (${b.count} ${b.count === 1 ? "day" : "days"})`
                    : "No days logged"}
                </p>
              </div>
            );
          }}
        />
        <Bar
          dataKey="avgMood"
          isAnimationActive={false}
          radius={[10, 10, 0, 0]}
          maxBarSize={40}
          fill="#3B6E5C"
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
