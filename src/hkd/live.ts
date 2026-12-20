import { parseSegments, parseUpdatedAt } from "./parse.ts";

export function parseLatest(payload: unknown) {
  if (!Array.isArray(payload) || payload.length !== 1) throw new Error("全道の除雪情報が未確定です");
  const { fetched_at, heading, segments } = payload[0];
  const updatedAt = typeof heading === "string" && parseUpdatedAt(heading);
  if (!updatedAt || typeof fetched_at !== "string" || !Number.isFinite(Date.parse(fetched_at))) {
    throw new Error("除雪情報の日時が不正です");
  }
  return {
    all: true, demo: false, fetchedAt: new Date(fetched_at).toISOString(), updatedAt,
    features: parseSegments(segments),
  };
}
