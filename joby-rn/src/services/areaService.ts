import { supabase } from '../config/supabase';
import { liveRows, type LiveError } from './liveTable';
import { AreaModel, areaFromRow, areaToRow } from '../models/AreaModel';

const TABLE = 'areas';

export class AreaService {
  static getAreas(
    callback: (items: AreaModel[], error: LiveError | null) => void
  ): () => void {
    return liveRows({
      client: supabase,
      table: TABLE,
      cacheKey: TABLE,
      query: () => supabase.from(TABLE).select('*'),
      onRows: (rows, error) =>
        callback(
          rows
            .map((row) => areaFromRow(row, row.id as string))
            .sort((a, b) => a.name.localeCompare(b.name)),
          error
        ),
    });
  }

  static async getAreasOnce(): Promise<AreaModel[]> {
    const { data, error } = await supabase.from(TABLE).select('*');
    if (error) return [];
    return (data ?? [])
      .map((row) => areaFromRow(row, row.id as string))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  static async addArea(area: AreaModel): Promise<void> {
    const data = areaToRow(area);
    console.log('Creando área con datos:', data);
    const { error } = await supabase.from(TABLE).insert(data);
    if (error) throw error;
    console.log('Área creada exitosamente en Supabase');
  }

  static async updateArea(area: AreaModel): Promise<void> {
    const row: Record<string, unknown> = {
      name: area.name,
      icon: area.icon,
      description: area.description,
    };

    if (area.imageUrl && area.imageUrl.length > 0) {
      row.image_url = area.imageUrl;
      console.log('Actualizando área con imageUrl:', area.imageUrl);
    } else {
      row.image_url = null;
      console.log('Eliminando imageUrl del área');
    }

    const { error } = await supabase.from(TABLE).update(row).eq('id', area.id);
    if (error) throw error;
    console.log('Área actualizada exitosamente en Supabase');
  }

  static async deleteArea(areaId: string): Promise<void> {
    const { error } = await supabase.from(TABLE).delete().eq('id', areaId);
    if (error) throw error;
  }

  static async getAreaIdByName(areaName: string): Promise<string | null> {
    const { data, error } = await supabase.from(TABLE).select('id').eq('name', areaName).maybeSingle();
    if (error || !data) return null;
    return data.id as string;
  }
}

export default AreaService;
