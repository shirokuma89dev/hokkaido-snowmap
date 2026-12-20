// 除雪実績は公式更新と取得の早い方から30分で公式地図に戻す。
export function snowLifetime(fetchedAt: string | null, updatedAt: string | null | undefined, now: number) {
  const fetched = Date.parse(fetchedAt ?? "");
  const updated = updatedAt == null ? fetched : Date.parse(updatedAt);
  if (!(fetched <= now && updated <= now)) return 0;
  return Math.max(0, Math.min(fetched, updated) + 30 * 60000 - now);
}
