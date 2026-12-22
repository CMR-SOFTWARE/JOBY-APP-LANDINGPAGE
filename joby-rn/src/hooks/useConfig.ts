import { useEffect, useState } from 'react';
import { supabase } from '../config/supabase';

type ConfigValue = string | number | boolean | unknown[];

interface ConfigMap {
  [key: string]: ConfigValue;
}

let cache: ConfigMap | null = null;

function parseValor(valor: string, tipo: string): ConfigValue {
  switch (tipo) {
    case 'number':
      return Number(valor);
    case 'boolean':
      return valor === 'true';
    case 'json':
      try {
        return JSON.parse(valor) as unknown[];
      } catch {
        return [];
      }
    default:
      return valor;
  }
}

/**
 * Hook para obtener configuración remota desde Supabase (tabla config_app).
 * Usa caché en memoria para no hacer fetch en cada render.
 * Los valores se actualizan en el próximo arranque de la app.
 */
export function useConfig(): { config: ConfigMap; cargando: boolean } {
  const [config, setConfig] = useState<ConfigMap>(cache ?? {});
  const [cargando, setCargando] = useState(cache === null);

  useEffect(() => {
    if (cache !== null) return;

    supabase
      .from('config_app')
      .select('clave, valor, tipo')
      .then(({ data, error }) => {
        if (error || !data) {
          setCargando(false);
          return;
        }

        const parsed: ConfigMap = {};
        for (const row of data) {
          parsed[row.clave] = parseValor(row.valor, row.tipo);
        }

        cache = parsed;
        setConfig(parsed);
        setCargando(false);
      });
  }, []);

  return { config, cargando };
}
