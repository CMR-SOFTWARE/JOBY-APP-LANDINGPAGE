/**
 * Completa app.json. Solo cambia algo al armar la web de Vercel, donde la app vive en /app
 * (ver scripts/build-vercel.mjs). Android y la vista previa local no se tocan.
 */
module.exports = ({ config }) => {
  const baseUrl = process.env.JOBY_WEB_BASE;
  return baseUrl ? { ...config, experiments: { ...config.experiments, baseUrl } } : config;
};
