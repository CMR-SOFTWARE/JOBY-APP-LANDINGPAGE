-- ============================================================
-- Configuración remota de la app (sin publicar nueva versión)
-- ============================================================

CREATE TABLE IF NOT EXISTS config_app (
  clave       text PRIMARY KEY,
  valor       text NOT NULL,
  tipo        text NOT NULL DEFAULT 'string', -- 'string' | 'number' | 'boolean' | 'json'
  descripcion text
);

INSERT INTO config_app (clave, valor, tipo, descripcion) VALUES
  ('precio_pro_mensual',   '3500',                          'number',  'Precio plan Pro mensual en ARS'),
  ('precio_pro_semestral', '18000',                         'number',  'Precio plan Pro semestral en ARS'),
  ('precio_pro_anual',     '30000',                         'number',  'Precio plan Pro anual en ARS'),
  ('texto_bienvenida',     '¡Bienvenido a JOBY!',           'string',  'Texto pantalla inicio'),
  ('max_fotos_perfil',     '5',                             'number',  'Máximo fotos por perfil'),
  ('mantenimiento',        'false',                         'boolean', 'Mostrar pantalla de mantenimiento'),
  ('ciudades_activas',     '["San Nicolás","Ramallo"]',     'json',    'Lista de ciudades activas')
ON CONFLICT (clave) DO NOTHING;

-- RLS: lectura pública, sin escritura desde el cliente
ALTER TABLE config_app ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "config_app_lectura_publica" ON config_app;

CREATE POLICY "config_app_lectura_publica"
  ON config_app
  FOR SELECT
  USING (true);
