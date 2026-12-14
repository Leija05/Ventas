/**
 * =====================================================================
 * VENTAS — CONFIGURACIÓN GLOBAL DE LA APP MÓVIL
 * =====================================================================
 * 
 * 1. DATOS REALES (Sin modo demo ni datos de prueba duplicados):
 *    La app trabaja exclusivamente con la base de datos en vivo de MongoDB Atlas / FastAPI.
 * 
 * 2. MENSAJE PERSONALIZABLE DEL ESTADO DEL BACKEND:
 *    Puedes cambiar los textos de abajo en cualquier momento según tu preferencia:
 * =====================================================================
 */

export const APP_CONFIG = {
  // Versión actual de la aplicación (cámbiala aquí o con el script de release)
  APP_VERSION: '1.0.1',

  // Repositorio oficial en GitHub para actualizaciones automáticas
  GITHUB_OWNER: 'Leija05',
  GITHUB_REPO: 'Ventas',
  GITHUB_RELEASES_URL: 'https://api.github.com/repos/Leija05/Ventas/releases/latest',

  // Host por defecto del backend FastAPI (lee .env EXPO_PUBLIC_API_URL o usa el backend de Render por defecto)
  DEFAULT_API_HOST: process.env.EXPO_PUBLIC_API_URL || 'https://ventas-backend-1bql.onrender.com',

  // =====================================================================
  // MENSAJE PERSONALIZABLE:
  // =====================================================================
  BACKEND_STATUS_MESSAGE_ONLINE: 'Servidor Activo',       // Mensaje cuando el backend está conectado
  BACKEND_STATUS_MESSAGE_OFFLINE: 'Servidor Desconectado', // Mensaje cuando no hay conexión
};
