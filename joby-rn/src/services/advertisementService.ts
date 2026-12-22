import { supabase } from '../config/supabase';
import { newId } from '../utils/newId';
import { liveRows, type LiveError } from './liveTable';
import { AdvertisementModel, advertisementFromRow, advertisementToRow } from '../models/AdvertisementModel';

const TABLE = 'advertisements';

export class AdvertisementService {
  static getAdvertisements(
    callback: (items: AdvertisementModel[], error: LiveError | null) => void
  ): () => void {
    return liveRows({
      client: supabase,
      table: TABLE,
      cacheKey: TABLE,
      query: () => supabase.from(TABLE).select('*'),
      onRows: (rows, error) =>
        callback(
          rows
            .map((row) => advertisementFromRow(row, row.id as string))
            .filter((ad) => ad.isAvailable !== false),
          error
        ),
    });
  }

  static async addAdvertisement(ad: AdvertisementModel): Promise<void> {
    const { error } = await supabase.from(TABLE).insert({ id: newId(), ...advertisementToRow(ad) });
    if (error) throw error;
  }

  static async updateAdvertisement(id: string, ad: AdvertisementModel): Promise<void> {
    const { error } = await supabase.from(TABLE).update(advertisementToRow(ad)).eq('id', id);
    if (error) throw error;
  }

  static async deleteAdvertisement(id: string): Promise<void> {
    const { error } = await supabase.from(TABLE).delete().eq('id', id);
    if (error) throw error;
  }
}

export default AdvertisementService;
