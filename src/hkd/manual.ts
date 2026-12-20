// 手動配信では公式更新と取得の早い方から30分で公式地図に戻す。
export function manualLifetime(fetchedAt: string | null, updatedAt: string | null | undefined, now: number) {
  const fetched = Date.parse(fetchedAt ?? "");
  const updated = updatedAt == null ? fetched : Date.parse(updatedAt);
  if (!(fetched <= now && updated <= now)) return 0;
  return Math.max(0, Math.min(fetched, updated) + 30 * 60000 - now);
}
