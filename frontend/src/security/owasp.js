import { ROLES, SECURITY_LIMITS } from '../constants/orderStates.js'

/**
 * Implementación pura y determinística de SHA-256 (FIPS 180-4) compatible
 * tanto con el navegador como con el entorno de pruebas Node sin dependencias externas.
 * Cubre OWASP A02 (Cryptographic Failures) y OWASP A08 (Data Integrity).
 */
const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
])

function rotr(n, x) {
  return (x >>> n) | (x << (32 - n))
}

export function sha256Hex(input) {
  const bytes = new TextEncoder().encode(String(input))
  const bitLen = bytes.length * 8
  const totalLen = (((bytes.length + 9 + 63) >> 6) << 6)
  const buf = new Uint8Array(totalLen)
  buf.set(bytes)
  buf[bytes.length] = 0x80

  const view = new DataView(buf.buffer)
  view.setUint32(totalLen - 8, Math.floor(bitLen / 0x100000000), false)
  view.setUint32(totalLen - 4, bitLen >>> 0, false)

  let h0 = 0x6a09e667
  let h1 = 0xbb67ae85
  let h2 = 0x3c6ef372
  let h3 = 0xa54ff53a
  let h4 = 0x510e527f
  let h5 = 0x9b05688c
  let h6 = 0x1f83d9ab
  let h7 = 0x5be0cd19

  const w = new Uint32Array(64)

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false)
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3)
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10)
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
    }

    let a = h0
    let b = h1
    let c = h2
    let d = h3
    let e = h4
    let f = h5
    let g = h6
    let h = h7

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e)
      const ch = (e & f) ^ (~e & g)
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a)
      const maj = (a & b) ^ (a & c) ^ (b & c)
      const temp2 = (S0 + maj) >>> 0

      h = g
      g = f
      f = e
      e = (d + temp1) >>> 0
      d = c
      c = b
      b = a
      a = (temp1 + temp2) >>> 0
    }

    h0 = (h0 + a) >>> 0
    h1 = (h1 + b) >>> 0
    h2 = (h2 + c) >>> 0
    h3 = (h3 + d) >>> 0
    h4 = (h4 + e) >>> 0
    h5 = (h5 + f) >>> 0
    h6 = (h6 + g) >>> 0
    h7 = (h7 + h) >>> 0
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('')
}

/**
 * OWASP A02: Hash de contraseña con sal única por cuenta (nunca texto plano en almacenamiento).
 */
export function hashPassword(plainPassword, salt) {
  const cleanSalt = String(salt || 'sigper-default-salt').toLowerCase().trim()
  let digest = sha256Hex(`${cleanSalt}::SIGPER-PEPPER-2026::${plainPassword}`)
  for (let i = 0; i < 64; i++) {
    digest = sha256Hex(`${digest}:${cleanSalt}:${i}`)
  }
  return `sha256$64$${cleanSalt}$${digest}`
}

export function verifyPassword(plainPassword, storedHash, fallbackSalt = '') {
  if (!plainPassword || !storedHash) return false
  const parts = String(storedHash).split('$')
  const salt = parts.length === 4 ? parts[2] : fallbackSalt
  const candidate = hashPassword(plainPassword, salt)
  // Comparación en tiempo constante para mitigar ataques de temporización
  if (candidate.length !== storedHash.length) return false
  let diff = 0
  for (let i = 0; i < candidate.length; i++) {
    diff |= candidate.charCodeAt(i) ^ storedHash.charCodeAt(i)
  }
  return diff === 0
}

/**
 * OWASP A07: Política de contraseñas seguras (mínimo 8 caracteres, letras, números, límite máximo anti-DoS).
 */
export function validatePasswordStrength(password) {
  if (typeof password !== 'string') {
    return { valid: false, reason: 'Contraseña inválida.' }
  }
  if (password.length < 8) {
    return { valid: false, reason: 'La contraseña debe tener al menos 8 caracteres.' }
  }
  if (password.length > 72) {
    return { valid: false, reason: 'La contraseña supera la longitud máxima permitida.' }
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return { valid: false, reason: 'La contraseña debe incluir letras y números.' }
  }
  return { valid: true, reason: '' }
}

/**
 * OWASP A03: Sanitización de entradas de texto contra inyección HTML/XSS y caracteres de control.
 */
export function sanitizeText(value, maxLength = SECURITY_LIMITS.MAX_TEXT_LENGTH) {
  if (value === null || value === undefined) return ''
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLength)
}

export function sanitizePhone(value) {
  return String(value || '')
    .replace(/[^\d+\-\s()]/g, '')
    .trim()
    .slice(0, 22)
}

/**
 * OWASP A03: Validación segura de URLs de imágenes (bloquea javascript:, data:text/html, file:, etc.).
 */
export function validateSafeImageUrl(url) {
  const raw = String(url || '').trim()
  if (!raw) return { valid: true, url: '' }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(raw)) {
    return { valid: true, url: raw }
  }
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { valid: true, url: parsed.toString() }
    }
    return { valid: false, url: '' }
  } catch {
    return { valid: false, url: '' }
  }
}

/**
 * OWASP A03: Protección contra CSV Formula Injection al exportar reportes a Excel.
 */
export function sanitizeCsvCell(value) {
  let str = String(value ?? '').replace(/[\r\n]+/g, ' ').trim()
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

/**
 * OWASP A01: Control centralizado de autorización por Rol (RBAC) y Aislamiento Multi-Tenant.
 */
const ROLE_PERMISSIONS = Object.freeze({
  [ROLES.ADMIN]: new Set([
    'orders:read',
    'orders:write',
    'menu:read',
    'menu:write',
    'campaigns:read',
    'campaigns:write',
    'users:read',
    'users:write',
    'backups:read',
    'backups:write',
  ]),
  [ROLES.OPERADOR]: new Set(['orders:read', 'orders:write', 'menu:read']),
})

export function authorizeAction(session, targetRestaurantId, permission, nowMs = Date.now()) {
  if (!session || !session.id || !session.restaurantId || !session.role) {
    return { allowed: false, reason: 'Sesión no autenticada.' }
  }
  if (session.expiresAt && nowMs > session.expiresAt) {
    return { allowed: false, reason: 'La sesión ha expirado. Inicie sesión nuevamente.' }
  }
  if (session.restaurantId !== targetRestaurantId) {
    return {
      allowed: false,
      reason: 'Acceso cruzado bloqueado: el recurso pertenece a otro establecimiento.',
    }
  }
  const perms = ROLE_PERMISSIONS[session.role]
  if (!perms || !perms.has(permission)) {
    return {
      allowed: false,
      reason: `Permiso denegado para el rol ${session.role} (${permission}).`,
    }
  }
  return { allowed: true, reason: '' }
}

/**
 * OWASP A07: Limitador de intentos fallidos de autenticación (anti fuerza bruta).
 */
export function createLoginRateLimiter(
  maxAttempts = SECURITY_LIMITS.MAX_LOGIN_ATTEMPTS,
  lockoutMs = SECURITY_LIMITS.LOCKOUT_MS
) {
  const attemptsMap = new Map()

  return {
    check(key, nowMs = Date.now()) {
      const normalized = String(key || 'global').toLowerCase()
      const entry = attemptsMap.get(normalized)
      if (!entry) return { allowed: true, remainingSeconds: 0, attempts: 0 }

      if (entry.lockedUntil && nowMs < entry.lockedUntil) {
        return {
          allowed: false,
          remainingSeconds: Math.ceil((entry.lockedUntil - nowMs) / 1000),
          attempts: entry.count,
        }
      }

      if (entry.lockedUntil && nowMs >= entry.lockedUntil) {
        attemptsMap.delete(normalized)
        return { allowed: true, remainingSeconds: 0, attempts: 0 }
      }

      return { allowed: true, remainingSeconds: 0, attempts: entry.count }
    },

    recordFailure(key, nowMs = Date.now()) {
      const normalized = String(key || 'global').toLowerCase()
      const prev = attemptsMap.get(normalized) || { count: 0, lockedUntil: 0 }
      const count = prev.count + 1
      const lockedUntil = count >= maxAttempts ? nowMs + lockoutMs : 0
      attemptsMap.set(normalized, { count, lockedUntil })
      return {
        locked: lockedUntil > 0,
        attempts: count,
        remainingAttempts: Math.max(0, maxAttempts - count),
        remainingSeconds: lockedUntil > 0 ? Math.ceil(lockoutMs / 1000) : 0,
      }
    },

    reset(key) {
      attemptsMap.delete(String(key || 'global').toLowerCase())
    },
  }
}

/**
 * OWASP A08: Firma e inspección de integridad SHA-256 para respaldos JSON de cada restaurante.
 */
export function computeBackupChecksum(payload) {
  const canonical = JSON.stringify({
    system: payload.system,
    version: payload.version,
    restaurantId: payload.restaurantId,
    menu: payload.menu || [],
    orders: payload.orders || [],
    campaigns: payload.campaigns || [],
  })
  return sha256Hex(`SIGPER-BACKUP-INTEGRITY::${canonical}`)
}

export function verifyBackupIntegrity(payload, expectedRestaurantId) {
  if (!payload || typeof payload !== 'object' || payload.system !== 'SIGPER') {
    return { valid: false, reason: 'Formato de respaldo no reconocido.' }
  }
  if (payload.restaurantId !== expectedRestaurantId) {
    return {
      valid: false,
      reason: 'Acceso rechazado: el respaldo pertenece a otro establecimiento.',
    }
  }
  if (!Array.isArray(payload.menu) || !Array.isArray(payload.orders) || !Array.isArray(payload.campaigns)) {
    return { valid: false, reason: 'Estructura de datos del respaldo incompleta.' }
  }
  if (!payload.integrityHash) {
    return { valid: false, reason: 'El archivo no incluye firma de integridad SHA-256.' }
  }
  const computed = computeBackupChecksum(payload)
  if (computed !== payload.integrityHash) {
    return {
      valid: false,
      reason: 'Integridad comprometida: el archivo de respaldo fue modificado externamente.',
    }
  }
  return { valid: true, reason: '' }
}
