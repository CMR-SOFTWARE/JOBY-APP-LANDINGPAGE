export interface BadgeModel {
  id: string;
  name: string;
  icon: string;
  description: string;
  requiredDays: number;
  pointsReward: number;
  earnedAt: Date;
  isEarned: boolean;
}

export interface PointsHistoryModel {
  id: string;
  points: number;
  reason: string;
  date: Date;
  type: 'streak_bonus' | 'login' | 'badge_reward' | 'manual';
}

export interface PointsModel {
  userId: string;
  displayName?: string;
  name?: string;
  email?: string;
  totalPoints: number;
  currentStreak: number;
  longestStreak: number;
  lastLoginDate: Date;
  createdAt: Date;
  updatedAt: Date;
  badges: BadgeModel[];
  pointsHistory: PointsHistoryModel[];
}

function parseDate(v: unknown): Date {
  if (v == null) return new Date();
  if (v instanceof Date) return v;
  const any = v as { toDate?: () => Date };
  if (typeof any.toDate === 'function') return any.toDate();
  return new Date(v as string);
}

export function pointsFromFirestore(data: Record<string, any>, id: string): PointsModel {
  return {
    userId: id,
    displayName: data['displayName'] ?? undefined,
    name: data['name'] ?? undefined,
    email: data['email'] ?? undefined,
    totalPoints: data['totalPoints'] ?? 0,
    currentStreak: data['currentStreak'] ?? 0,
    longestStreak: data['longestStreak'] ?? 0,
    lastLoginDate: parseDate(data['lastLoginDate']),
    createdAt: parseDate(data['createdAt']),
    updatedAt: parseDate(data['updatedAt']),
    badges: Array.isArray(data['badges']) ? data['badges'].map((b: any) => badgeFromMap(b)) : [],
    pointsHistory: Array.isArray(data['pointsHistory'])
      ? data['pointsHistory'].map((h: any) => historyFromMap(h))
      : [],
  };
}

export function pointsFromRow(row: Record<string, any>, userId: string): PointsModel {
  const badges = Array.isArray(row.badges) ? row.badges.map((b: any) => badgeFromMap(b)) : [];
  const pointsHistory = Array.isArray(row.points_history)
    ? row.points_history.map((h: any) => historyFromMap(h))
    : [];
  return {
    userId,
    displayName: row.display_name ?? undefined,
    name: row.name ?? undefined,
    email: row.email ?? undefined,
    totalPoints: row.total_points ?? 0,
    currentStreak: row.current_streak ?? 0,
    longestStreak: row.longest_streak ?? 0,
    lastLoginDate: row.last_login_date ? new Date(row.last_login_date) : new Date(),
    createdAt: row.created_at ? new Date(row.created_at) : new Date(),
    updatedAt: row.updated_at ? new Date(row.updated_at) : new Date(),
    badges,
    pointsHistory,
  };
}

export function pointsToRow(points: PointsModel): Record<string, unknown> {
  return {
    display_name: points.displayName ?? null,
    name: points.name ?? null,
    email: points.email ?? null,
    total_points: points.totalPoints,
    current_streak: points.currentStreak,
    longest_streak: points.longestStreak,
    last_login_date: points.lastLoginDate.toISOString(),
    created_at: points.createdAt.toISOString(),
    updated_at: points.updatedAt.toISOString(),
    badges: points.badges.map(badgeToMap),
    points_history: points.pointsHistory.map(historyToMap),
  };
}

function badgeFromMap(data: Record<string, any>): BadgeModel {
  return {
    id: data['id'] ?? '',
    name: data['name'] ?? '',
    icon: data['icon'] ?? '',
    description: data['description'] ?? '',
    requiredDays: data['requiredDays'] ?? 0,
    pointsReward: data['pointsReward'] ?? 0,
    earnedAt: parseDate(data['earnedAt']),
    isEarned: data['isEarned'] ?? false,
  };
}

function badgeToMap(badge: BadgeModel): Record<string, unknown> {
  return {
    id: badge.id,
    name: badge.name,
    icon: badge.icon,
    description: badge.description,
    requiredDays: badge.requiredDays,
    pointsReward: badge.pointsReward,
    earnedAt: badge.earnedAt.toISOString(),
    isEarned: badge.isEarned,
  };
}

function historyFromMap(data: Record<string, any>): PointsHistoryModel {
  return {
    id: data['id'] ?? '',
    points: data['points'] ?? 0,
    reason: data['reason'] ?? '',
    date: parseDate(data['date']),
    type: data['type'] ?? 'login',
  };
}

function historyToMap(history: PointsHistoryModel): Record<string, unknown> {
  return {
    id: history.id,
    points: history.points,
    reason: history.reason,
    date: history.date.toISOString(),
    type: history.type,
  };
}

export function getDefaultBadges(): BadgeModel[] {
  return [
    { id: 'beginner', name: 'Principiante', icon: '🎯', description: '7 días consecutivos', requiredDays: 7, pointsReward: 100, earnedAt: new Date(), isEarned: false },
    { id: 'intermediate', name: 'Intermedio', icon: '🔥', description: '14 días consecutivos', requiredDays: 14, pointsReward: 250, earnedAt: new Date(), isEarned: false },
    { id: 'advanced', name: 'Avanzado', icon: '⚡', description: '30 días consecutivos', requiredDays: 30, pointsReward: 500, earnedAt: new Date(), isEarned: false },
    { id: 'expert', name: 'Experto', icon: '👑', description: '60 días consecutivos', requiredDays: 60, pointsReward: 1000, earnedAt: new Date(), isEarned: false },
    { id: 'master', name: 'Maestro', icon: '💎', description: '100 días consecutivos', requiredDays: 100, pointsReward: 2000, earnedAt: new Date(), isEarned: false },
  ];
}

export const STREAK_LEVELS = [
  { id: 'beginner', days: 7, name: 'Principiante', icon: '🎯', pointsReward: 100 },
  { id: 'intermediate', days: 14, name: 'Intermedio', icon: '🔥', pointsReward: 250 },
  { id: 'advanced', days: 30, name: 'Avanzado', icon: '⚡', pointsReward: 500 },
  { id: 'expert', days: 60, name: 'Experto', icon: '👑', pointsReward: 1000 },
  { id: 'master', days: 100, name: 'Maestro', icon: '💎', pointsReward: 2000 },
] as const;

export function getLevelByDays(days: number) {
  if (days >= 100) return STREAK_LEVELS[4];
  if (days >= 60) return STREAK_LEVELS[3];
  if (days >= 30) return STREAK_LEVELS[2];
  if (days >= 14) return STREAK_LEVELS[1];
  return STREAK_LEVELS[0];
}

export function getNextLevel(currentDays: number) {
  if (currentDays < 7) return STREAK_LEVELS[0];
  if (currentDays < 14) return STREAK_LEVELS[1];
  if (currentDays < 30) return STREAK_LEVELS[2];
  if (currentDays < 60) return STREAK_LEVELS[3];
  if (currentDays < 100) return STREAK_LEVELS[4];
  return null;
}
