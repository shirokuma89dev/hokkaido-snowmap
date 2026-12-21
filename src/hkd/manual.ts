// 監視は30分で通知し、地図はさらに30分だけ前回の実績を残す。
export function snowLifetime(fetchedAt: string | null, updatedAt: string | null | undefined, now: number, minutes = 30) {
  const fetched = Date.parse(fetchedAt ?? "");
  const updated = updatedAt == null ? fetched : Date.parse(updatedAt);
  if (!(fetched <= now && updated <= now)) return 0;
  return Math.max(0, Math.min(fetched, updated) + minutes * 60000 - now);
}

export function snowDisplay(fetched: string | null, updated: string | null | undefined, now: number) {
  const fresh = snowLifetime(fetched, updated, now);
  if (fresh) return { state: "fresh", remaining: fresh };
  const remaining = snowLifetime(fetched, updated, now, 60);
  return { state: remaining ? "delayed" : "expired", remaining };
}
