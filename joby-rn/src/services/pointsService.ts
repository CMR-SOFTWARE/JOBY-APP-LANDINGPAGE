import { supabase } from '../config/supabase';
import {
  PointsModel,
  PointsHistoryModel,
  BadgeModel,
  pointsFromRow,
  pointsToRow,
  getDefaultBadges,
  getLevelByDays,
  getNextLevel,
} from '../models/PointsModel';

const TABLE = 'user_points';

export class PointsService {
  static async getUserPoints(userId: string): Promise<PointsModel | null> {
    try {
      const { data, error } = await supabase.from(TABLE).select('*').eq('user_id', userId).maybeSingle();
      if (error || !data) return null;
      return pointsFromRow(data, userId);
    } catch (e) {
      console.error('Error al obtener puntos del usuario:', e);
      return null;
    }
  }

  static getUserPointsStream(userId: string, callback: (points: PointsModel | null) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase.from(TABLE).select('*').eq('user_id', userId).maybeSingle();
      if (error || !data) {
        callback(null);
        return;
      }
      callback(pointsFromRow(data, userId));
    };
    void load();

    const channel = supabase
      .channel(`up_${userId}_${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: TABLE,
          filter: `user_id=eq.${userId}`,
        },
        () => void load()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  static async initializeUserPoints(userId: string): Promise<void> {
    const now = new Date();
    const pointsModel: PointsModel = {
      userId,
      totalPoints: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastLoginDate: now,
      createdAt: now,
      updatedAt: now,
      badges: getDefaultBadges(),
      pointsHistory: [],
    };
    const row = pointsToRow(pointsModel);
    const { error } = await supabase.from(TABLE).upsert({ user_id: userId, ...row });
    if (error) throw error;
  }

  static async processUserLogin(userId: string): Promise<PointsModel> {
    try {
      const now = new Date();
      let userPoints = await this.getUserPoints(userId);

      if (!userPoints) {
        await this.initializeUserPoints(userId);
        userPoints = await this.getUserPoints(userId);
        if (!userPoints) return this._createEmptyPointsModel(userId);
      }

      const lastLogin = userPoints.lastLoginDate;
      const isNewDay = this._isNewDay(lastLogin, now);

      let newStreak = userPoints.currentStreak;
      let newTotalPoints = userPoints.totalPoints;
      const newHistory: PointsHistoryModel[] = [...userPoints.pointsHistory];
      const newBadges: BadgeModel[] = [...userPoints.badges];

      if (isNewDay) {
        newStreak++;

        if (!this._isConsecutiveDay(lastLogin, now)) {
          newStreak = 1;
        }

        const newLongestStreak = Math.max(newStreak, userPoints.longestStreak);

        newTotalPoints += 10;
        newHistory.push({
          id: Date.now().toString(),
          points: 10,
          reason: 'Login diario',
          date: now,
          type: 'login',
        });

        const newLevel = getLevelByDays(newStreak);
        const currentBadgeIndex = newBadges.findIndex((b) => b.id === newLevel.id);

        if (currentBadgeIndex !== -1 && !newBadges[currentBadgeIndex].isEarned && newStreak >= newLevel.days) {
          newBadges[currentBadgeIndex] = {
            ...newBadges[currentBadgeIndex],
            earnedAt: now,
            isEarned: true,
          };
          newTotalPoints += newLevel.pointsReward;
          newHistory.push({
            id: (Date.now() + 1).toString(),
            points: newLevel.pointsReward,
            reason: `Badge ${newLevel.name} - ${newLevel.days} días`,
            date: now,
            type: 'badge_reward',
          });
        }

        const updatedPoints: PointsModel = {
          ...userPoints,
          totalPoints: newTotalPoints,
          currentStreak: newStreak,
          longestStreak: newLongestStreak,
          lastLoginDate: now,
          updatedAt: now,
          badges: newBadges,
          pointsHistory: newHistory,
        };

        await supabase.from(TABLE).update(pointsToRow(updatedPoints)).eq('user_id', userId);
        return updatedPoints;
      } else {
        const updatedPoints: PointsModel = {
          ...userPoints,
          lastLoginDate: now,
          updatedAt: now,
        };
        await supabase.from(TABLE).update(pointsToRow(updatedPoints)).eq('user_id', userId);
        return updatedPoints;
      }
    } catch (e) {
      console.error('Error al procesar login del usuario:', e);
      throw e;
    }
  }

  static getUsersRanking(limitCount: number, callback: (points: PointsModel[]) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .order('total_points', { ascending: false })
        .limit(limitCount);
      if (error) {
        callback([]);
        return;
      }
      callback((data ?? []).map((row) => pointsFromRow(row, row.user_id as string)));
    };
    void load();

    const channel = supabase
      .channel(`points_rank_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => void load())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  static getStreakRanking(limitCount: number, callback: (points: PointsModel[]) => void): () => void {
    const load = async () => {
      const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .order('current_streak', { ascending: false })
        .limit(limitCount);
      if (error) {
        callback([]);
        return;
      }
      callback((data ?? []).map((row) => pointsFromRow(row, row.user_id as string)));
    };
    void load();

    const channel = supabase
      .channel(`streak_rank_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, () => void load())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }

  static async getGeneralStats(): Promise<Record<string, any>> {
    try {
      const { data, error } = await supabase.from(TABLE).select('*');
      if (error) {
        return { totalUsers: 0, averagePoints: 0, averageStreak: 0, totalPoints: 0 };
      }
      const users = (data ?? []).map((row) => pointsFromRow(row, row.user_id as string));

      if (users.length === 0) {
        return { totalUsers: 0, averagePoints: 0, averageStreak: 0, totalPoints: 0 };
      }

      const totalPoints = users.reduce((sum, u) => sum + u.totalPoints, 0);
      const totalStreaks = users.reduce((sum, u) => sum + u.currentStreak, 0);

      return {
        totalUsers: users.length,
        averagePoints: totalPoints / users.length,
        averageStreak: totalStreaks / users.length,
        totalPoints,
      };
    } catch (e) {
      console.error('Error al obtener estadísticas generales:', e);
      return { totalUsers: 0, averagePoints: 0, averageStreak: 0, totalPoints: 0 };
    }
  }

  static async addPointsManually(userId: string, points: number, reason: string): Promise<void> {
    const userPoints = await this.getUserPoints(userId);
    if (!userPoints) throw new Error('Usuario no encontrado');

    const now = new Date();
    const newHistory = [...userPoints.pointsHistory];
    newHistory.push({
      id: Date.now().toString(),
      points,
      reason,
      date: now,
      type: 'manual',
    });

    const updatedPoints: PointsModel = {
      ...userPoints,
      totalPoints: userPoints.totalPoints + points,
      updatedAt: now,
      pointsHistory: newHistory,
    };

    await supabase.from(TABLE).update(pointsToRow(updatedPoints)).eq('user_id', userId);
  }

  private static _isNewDay(lastLogin: Date, now: Date): boolean {
    const last = new Date(lastLogin.getFullYear(), lastLogin.getMonth(), lastLogin.getDate());
    const current = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return current > last;
  }

  private static _isConsecutiveDay(lastLogin: Date, now: Date): boolean {
    const last = new Date(lastLogin.getFullYear(), lastLogin.getMonth(), lastLogin.getDate());
    const current = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = (current.getTime() - last.getTime()) / (1000 * 60 * 60 * 24);
    return Math.round(diff) === 1;
  }

  private static _createEmptyPointsModel(userId: string): PointsModel {
    const now = new Date();
    return {
      userId,
      totalPoints: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastLoginDate: now,
      createdAt: now,
      updatedAt: now,
      badges: getDefaultBadges(),
      pointsHistory: [],
    };
  }

  static getProgressToNextLevel(currentDays: number): number {
    const next = getNextLevel(currentDays);
    if (!next) return 1.0;
    const current = getLevelByDays(currentDays);
    const progress = (currentDays - current.days) / (next.days - current.days);
    return Math.max(0, Math.min(1, progress));
  }
}

export default PointsService;
