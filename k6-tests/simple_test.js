import http from 'k6/http'
import { check, sleep } from 'k6'

// Configuration
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000'
const API_BASE = `${BASE_URL}/api`

export const options = {
  stages: [
    { duration: '2m', target: 5 },
    { duration: '5m', target: 5 },
    { duration: '2m', target: 20 },
    { duration: '5m', target: 20 },
    { duration: '2m', target: 0 },
  ],
  thresholds: {
    'failed requests': ['rate<0.5'],
    'requests.duration.p95': ['<2000'],
  },
}

// Endpoint: Obtener estado de licencia
export default function () {
  let res = http.get(`${API_BASE}/license/status`)

  check(res, { 
    'license status: responds 200': (r) => r.status === 200 
  })

  sleep(0.3)
  
  // Endpoint: Activar licencia (con token de prueba)
  const tokenData = { token: '__TEST_TOKEN__' }
  let res2 = http.post(`${API_BASE}/license/activate`, JSON.stringify(tokenData))
  
  check(res2, {
    'license activate: responds': (r) => [200, 400, 403].includes(r.status),
  })

  sleep(0.5)
}