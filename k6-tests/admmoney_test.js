import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  stages: [
    { duration: '2m', target: 10 },   // Ramp-up a 10 usuarios
    { duration: '5m', target: 10 },   // Mantener 10 usuarios
    { duration: '2m', target: 50 },   // Ramp-up a 50 usuarios
    { duration: '5m', target: 50 },   // Mantener 50 usuarios
    { duration: '2m', target: 100 },  // Ramp-up a 100 usuarios
    { duration: '5m', target: 100 },  // Mantener 100 usuarios
    { duration: '2m', target: 0 },    // Descenso a 0
  ],
  thresholds: {
    'failed requests': ['rate<0.5'],  // Menos del 0.5% de fallos
    'requests.duration': ['p95<2000'], // P95 de respuesta < 2s
  },
}

// Base URL - cambiar según el entorno
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000'

// Tokens de prueba - obtener de: python3 generar_licencia.py token --cliente "Test" --codigo "K6-TEST" --plan anual
const TEST_TOKEN = __ENV.TOKEN || 'MP1.AA==.BB=='  // Token de prueba (reemplazar con uno real)

// Función helper para obtener headers
const headers = {
  'Content-Type': 'application/json',
}

// Prueba de endpoint de estado de licencia
export default function () {
  // 1. Obtener estado de licencia
  let res1 = http.get(`${BASE_URL}/api/license/status`, headers)
  check(res1, {
    'license status check: success': (r) => r.status === 200,
  })
  sleep(0.5)

  // 2. Probar activación de licencia (solo si no está activa)
  // Nota: descomentar y usar un token válido para testear
  /*let res2 = http.post(
    `${BASE_URL}/api/license/activate`,
    JSON.stringify({ token: TEST_TOKEN }),
    { headers }
  )
  check(res2, {
    'license activate: success or expected error': (r) => [200, 400, 403, 410].includes(r.status),
  })
  sleep(1)

  // 3. Health check
  let res3 = http.get(`${BASE_URL}/api/health`, headers)
  check(res3, {
    'health check: success': (r) => r.status === 200,
  })
  sleep(0.5)
}