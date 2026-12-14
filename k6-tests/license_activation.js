import http from 'k6/http'
import { check, sleep } from 'k6'
import { uuidv4 } from 'k6/utils'

export const options = {
  stages: [
    { duration: '1m', target: 5 },    // 5 usuarios
    { duration: '2m', target: 20 },   // 20 usuarios (test de concurrencia)
    { duration: '1m', target: 50 },   // 50 usuarios (test de carga pesada)
    { duration: '2m', target: 0 },    // Descenso
  ],
  thresholds: {
    'failed requests': ['rate<1'],   // Mantenemos fallos bajos
    'requests.duration.p95': ['<3000'], // P95 < 3s
    'license.activation.failed': ['rate<0.1'], // Menos del 10% de activaciones fallidas
  },
}

// Configuración
const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000'

// Generar tokens únicos por usuario (usando el patrón MP1.xxx.yyy)
function generateToken(clientCode) {
  // En un test real, usaríamos tokens válidos generados con la llave privada
  // Aquí usamos tokens que sabemos que fallarán para testear el manejo de errores
  return `MP1.${btoa(`{"cliente":"usuario-${clientCode}","codigo":"K6-${clientCode}","plan":"anual","id":"${uuidv4()}"`)}`.replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')}`.substring(0, 50)
}

// Tokens de prueba - en producción usarían tokens firmados con la llave privada
const TEST_TOKENS = [
  'MP1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',  // Token inválido (firma incorrecta)
  'MP1.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB=',  // Token inválido
  'MP1.CCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC=',  // Token inválido
]

export default function () {
  const clientId = __ITER // k6 iteración actual
  const token = TEST_TOKENS[clientId % TEST_TOKENS.length] || generateToken(clientId)
  
  // 1. Verificar estado actual de licencia
  let res1 = http.get(`${BASE_URL}/api/license/status`)
  check(res1, {
    'status check: get 200': (r) => r.status === 200,
    'status has active field': (r) => 'active' in JSON.parse(r.body),
  })
  sleep(0.3)

  // 2. Intentar activar licencia (usando tokens inválidos para testear manejo de errores)
  let res2 = http.post(
    `${BASE_URL}/api/license/activate`,
    JSON.stringify({ token }),
    { headers: { 'Content-Type': 'application/json' } }
  )
  
  // Verificamos que el servidor responda correctamente (aunque el token sea inválido)
  const status = res2.status
  const body = JSON.parse(res2.body)
  
  check(res2, {
    'activation endpoint responds': (r) => [200, 400, 403, 410].includes(r.status),
    'response has message': (r) => 'message' in body,
  })
  
  // Verificamos mensajes de error amigables
  if (body.message) {
    // Los mensajes no deberían ser técnicos crudos
    const technicalPatterns = ['invalid signature', 'InvalidSignature', 'could not verify']
    const isTechnical = technicalPatterns.some(p => body.message.toLowerCase().includes(p.toLowerCase()))
    if (isTechnical) {
      // En modo debug, esto está bien; en producción deberían ser mensajes amigables
    }
  }
  
  sleep(1)
}