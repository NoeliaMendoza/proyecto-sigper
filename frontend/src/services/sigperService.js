import {
  ROLES,
  ORDER_STATUS,
  ORDER_CHANNELS,
  CAMPAIGN_STATUS,
  STATUS_CONFIG,
  SECURITY_LIMITS,
} from '../constants/orderStates.js'
import {
  hashPassword,
  verifyPassword,
  validatePasswordStrength,
  sanitizeText,
  sanitizePhone,
  validateSafeImageUrl,
  authorizeAction,
  computeBackupChecksum,
  verifyBackupIntegrity,
} from '../security/owasp.js'

/**
 * Autenticación segura con rate-limiting, hash salado y verificación de pertenencia al restaurante.
 */
export function authenticateUser({
  users,
  email,
  password,
  selectedRestId,
  rateLimiter,
  nowMs = Date.now(),
}) {
  const cleanEmail = sanitizeText(email, 100).toLowerCase()
  if (!cleanEmail || !password) {
    return { ok: false, error: 'Ingrese su correo electrónico y contraseña.' }
  }

  const rateKey = `${selectedRestId}:${cleanEmail}`
  if (rateLimiter) {
    const check = rateLimiter.check(rateKey, nowMs)
    if (!check.allowed) {
      return {
        ok: false,
        locked: true,
        auditReason: `Cuenta bloqueada temporalmente por exceso de intentos (${cleanEmail})`,
        error: `Demasiados intentos fallidos. Espere ${check.remainingSeconds}s antes de reintentar.`,
      }
    }
  }

  const found = users.find((u) => u.email.toLowerCase() === cleanEmail)
  const passwordMatches = found
    ? found.passwordHash
      ? verifyPassword(password, found.passwordHash, cleanEmail)
      : found.password === password
    : false

  if (!found || !passwordMatches) {
    const failInfo = rateLimiter?.recordFailure(rateKey, nowMs)
    const lockSuffix = failInfo?.locked
      ? ` Bloqueo preventivo activado por ${failInfo.remainingSeconds}s.`
      : ''
    return {
      ok: false,
      auditReason: `Intento fallido de inicio de sesión (${cleanEmail})`,
      error: `Credenciales incorrectas. Verifique su correo y contraseña.${lockSuffix}`,
    }
  }

  if (found.active === false) {
    return {
      ok: false,
      auditReason: `Intento de ingreso con cuenta desactivada (${cleanEmail})`,
      error: 'Esta cuenta de usuario se encuentra inactiva. Contacte al administrador.',
    }
  }

  if (found.restaurantId !== selectedRestId) {
    rateLimiter?.recordFailure(rateKey, nowMs)
    return {
      ok: false,
      crossTenantBlocked: true,
      auditReason: `Bloqueo de acceso cruzado desde cuenta externa (${cleanEmail})`,
      error:
        'Acceso denegado: este usuario no tiene permisos sobre el establecimiento seleccionado.',
    }
  }

  rateLimiter?.reset(rateKey)

  // Sesión libre de secretos (no incluye passwordHash) con tiempo de expiración (OWASP A07)
  const session = {
    id: found.id,
    restaurantId: found.restaurantId,
    name: found.name,
    email: found.email,
    role: found.role,
    roleLabel: found.roleLabel,
    issuedAt: nowMs,
    expiresAt: nowMs + SECURITY_LIMITS.SESSION_TTL_MS,
  }

  return { ok: true, session }
}

/**
 * Registro seguro de usuario con validación de rol, fortaleza de contraseña y hash SHA-256 con sal.
 */
export function registerStaffUser({
  users,
  restaurantId,
  name,
  email,
  password,
  role,
  nowMs = Date.now(),
}) {
  const cleanName = sanitizeText(name, 80)
  const cleanEmail = sanitizeText(email, 100).toLowerCase()
  const validRole = role === ROLES.ADMIN ? ROLES.ADMIN : ROLES.OPERADOR

  if (!cleanName || !cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Ingrese un nombre y correo electrónico válidos.' }
  }

  const strength = validatePasswordStrength(password)
  if (!strength.valid) {
    return { ok: false, error: strength.reason }
  }

  if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return { ok: false, error: 'Ya existe una cuenta registrada con este correo electrónico.' }
  }

  const newUser = {
    id: `u-${nowMs}`,
    restaurantId,
    name: cleanName,
    email: cleanEmail,
    passwordHash: hashPassword(password, cleanEmail),
    role: validRole,
    roleLabel: validRole === ROLES.ADMIN ? 'Administrador' : 'Cocina y Atención',
    active: true,
  }

  return { ok: true, user: newUser }
}

/**
 * Consulta aislada multi-tenant con verificación obligatoria de sesión (RNF-01 / CP-03).
 */
export function getIsolatedTenantRecords(session, targetRestaurantId, records, permission = 'orders:read') {
  const auth = authorizeAction(session, targetRestaurantId, permission)
  if (!auth.allowed) {
    return { ok: false, error: auth.reason, data: [] }
  }
  return {
    ok: true,
    data: records.filter((item) => item.restaurantId === targetRestaurantId),
  }
}

/**
 * Creación segura de pedido:
 * - Valida consentimiento LOPDP (CP-04) y sanitiza textos (OWASP A03)
 * - Recalcula precios desde el catálogo oficial e impide pedir productos agotados (CP-05 / OWASP A04)
 * - Aplica control de idempotencia anti-duplicados (Incidente I-03)
 * - Incrementa únicamente la campaña publicada del restaurante correspondiente (CP-19)
 */
export function createOrderSecure({
  orders,
  menu,
  campaigns,
  payload,
  idempotencyCache,
  todayStr,
  timeStr,
  nowMs = Date.now(),
}) {
  if (!payload || !payload.restaurantId) {
    return { ok: false, error: 'Establecimiento no especificado.' }
  }

  if (payload.lopdpConsent !== true) {
    return {
      ok: false,
      error: 'Debe otorgar consentimiento explícito LOPDP antes de registrar el pedido.',
    }
  }

  const cleanName = sanitizeText(payload.customerName, 80)
  const cleanPhone = sanitizePhone(payload.customerPhone)
  const cleanRef = sanitizeText(payload.reference || 'Retiro en mostrador', 90)
  const validChannel =
    payload.channel === ORDER_CHANNELS.QR_LOCAL
      ? ORDER_CHANNELS.QR_LOCAL
      : ORDER_CHANNELS.REMOTO_RETIRO

  if (!cleanName || !cleanPhone) {
    return { ok: false, error: 'Nombre y teléfono de contacto son obligatorios.' }
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    return { ok: false, error: 'Seleccione al menos un producto disponible.' }
  }

  // Verificar catálogo del restaurante y recalcular precios reales (anti-manipulación de precios)
  const verifiedItems = []
  let maxPrep = 10
  let totalQty = 0

  for (const reqItem of payload.items) {
    const qty = Math.floor(Number(reqItem.qty) || 0)
    if (qty <= 0 || qty > 50) {
      return { ok: false, error: 'Cantidad de producto fuera de rango permitido.' }
    }
    const catalogItem = menu.find(
      (m) => m.id === reqItem.id && m.restaurantId === payload.restaurantId
    )
    if (!catalogItem) {
      return {
        ok: false,
        error: 'Uno de los productos solicitados no pertenece a este establecimiento.',
      }
    }
    if (!catalogItem.available) {
      return {
        ok: false,
        error: `El producto "${catalogItem.name}" se encuentra agotado y no admite pedidos.`,
      }
    }
    verifiedItems.push({
      id: catalogItem.id,
      name: catalogItem.name,
      qty,
      price: catalogItem.price,
    })
    maxPrep = Math.max(maxPrep, catalogItem.prepMinutes || 12)
    totalQty += qty
  }

  const signature = `${payload.restaurantId}|${cleanPhone}|${verifiedItems
    .map((i) => `${i.id}:${i.qty}`)
    .sort()
    .join(',')}`

  if (idempotencyCache) {
    const prev = idempotencyCache.get(signature)
    if (prev && nowMs - prev.time < SECURITY_LIMITS.IDEMPOTENCY_WINDOW_MS) {
      return {
        ok: false,
        duplicateBlocked: true,
        existingOrderId: prev.orderId,
        error: `Control anti-duplicados: este pedido ya fue registrado (#${prev.orderId}).`,
      }
    }
  }

  const restOrders = orders.filter((o) => o.restaurantId === payload.restaurantId)
  const baseNum =
    payload.restaurantId === 'rest-puerto'
      ? 1040
      : payload.restaurantId === 'rest-tsachila'
        ? 2015
        : 3008
  const nextNum =
    restOrders.reduce((max, o) => Math.max(max, parseInt(o.id, 10) || baseNum), baseNum) + 1

  const cleanPromo = sanitizeText(payload.campaignCode || '', 32).toUpperCase()
  const activeCampaign = cleanPromo
    ? campaigns.find(
        (c) =>
          c.restaurantId === payload.restaurantId &&
          c.code === cleanPromo &&
          c.status === CAMPAIGN_STATUS.PUBLICADA
      )
    : null

  const computedPrep =
    Number(payload.estimatedMinutes) > 0
      ? Number(payload.estimatedMinutes)
      : maxPrep + (totalQty > 3 ? 4 : 0)

  const newOrder = {
    id: String(nextNum),
    restaurantId: payload.restaurantId,
    customerName: cleanName,
    customerPhone: cleanPhone,
    channel: validChannel,
    reference: cleanRef,
    status: ORDER_STATUS.RECIBIDO,
    estimatedMinutes: computedPrep,
    date: todayStr,
    createdAt: timeStr,
    createdAtMs: nowMs,
    confirmationSeconds: null,
    campaignCode: activeCampaign ? activeCampaign.code : '',
    lopdpConsent: true,
    items: verifiedItems,
  }

  if (idempotencyCache) {
    idempotencyCache.set(signature, { time: nowMs, orderId: newOrder.id })
  }

  const nextOrders = [newOrder, ...orders]
  const nextCampaigns = activeCampaign
    ? campaigns.map((c) =>
        c.id === activeCampaign.id ? { ...c, ordersCount: c.ordersCount + 1 } : c
      )
    : campaigns

  return { ok: true, order: newOrder, orders: nextOrders, campaigns: nextCampaigns }
}

/**
 * Transición controlada de estado del pedido con verificación de rol y pertenencia al restaurante.
 */
export function transitionOrderStatus({
  session,
  orders,
  orderId,
  nextStatus,
  nowMs = Date.now(),
}) {
  const target = orders.find((o) => o.id === orderId)
  if (!target) {
    return { ok: false, error: 'Pedido no encontrado.' }
  }

  const auth = authorizeAction(session, target.restaurantId, 'orders:write', nowMs)
  if (!auth.allowed) {
    return { ok: false, error: auth.reason }
  }

  const currentCfg = STATUS_CONFIG[target.status]
  if (!currentCfg || (currentCfg.next !== nextStatus && currentCfg.prev !== nextStatus)) {
    return {
      ok: false,
      error: `Transición de estado no permitida (${target.status} → ${nextStatus}).`,
    }
  }

  let confirmSec = target.confirmationSeconds
  if (
    target.status === ORDER_STATUS.RECIBIDO &&
    nextStatus === ORDER_STATUS.PREPARACION &&
    confirmSec === null
  ) {
    confirmSec = target.createdAtMs
      ? Math.min(180, Math.max(15, Math.round((nowMs - target.createdAtMs) / 1000)))
      : 48
  }

  const updatedOrders = orders.map((o) =>
    o.id === orderId
      ? {
          ...o,
          status: nextStatus,
          confirmationSeconds: confirmSec,
          estimatedMinutes:
            nextStatus === ORDER_STATUS.LISTO || nextStatus === ORDER_STATUS.ENTREGADO
              ? 0
              : o.estimatedMinutes || 12,
        }
      : o
  )

  return { ok: true, orders: updatedOrders }
}

/**
 * Publicación y edición segura de productos del menú (RF-02, CP-05, I-02 <= 300 KB).
 */
export function saveMenuProduct({ session, menu, dishData, nowMs = Date.now() }) {
  const auth = authorizeAction(session, dishData.restaurantId, 'menu:write', nowMs)
  if (!auth.allowed) {
    return { ok: false, error: auth.reason }
  }

  const cleanName = sanitizeText(dishData.name, 80)
  const cleanCategory = sanitizeText(dishData.category || 'Especialidades', 40)
  const cleanDesc = sanitizeText(
    dishData.description || 'Preparado al momento con ingredientes frescos.',
    220
  )
  const priceNum = Number(dishData.price)
  const prepNum = Math.min(120, Math.max(1, parseInt(dishData.prepMinutes, 10) || 15))
  const sizeKb = Number(dishData.imageSizeKb) || 180

  if (!cleanName || Number.isNaN(priceNum) || priceNum <= 0 || priceNum > 500) {
    return { ok: false, error: 'Nombre y precio válido son obligatorios.' }
  }

  if (sizeKb > SECURITY_LIMITS.MAX_IMAGE_KB) {
    return {
      ok: false,
      error: `La fotografía supera el límite permitido de ${SECURITY_LIMITS.MAX_IMAGE_KB} KB.`,
    }
  }

  const imgValidation = validateSafeImageUrl(dishData.image)
  if (!imgValidation.valid) {
    return {
      ok: false,
      error: 'URL de imagen rechazada por política de seguridad (solo HTTPS o imagen optimizada).',
    }
  }

  const safeImage =
    imgValidation.url ||
    'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80'

  if (dishData.id) {
    const existing = menu.find((m) => m.id === dishData.id)
    if (!existing || existing.restaurantId !== dishData.restaurantId) {
      return { ok: false, error: 'No tiene autorización para editar este producto.' }
    }
    const updatedMenu = menu.map((m) =>
      m.id === dishData.id
        ? {
            ...m,
            name: cleanName,
            category: cleanCategory,
            price: priceNum,
            prepMinutes: prepNum,
            description: cleanDesc,
            imageSizeKb: sizeKb,
            image: safeImage,
          }
        : m
    )
    return { ok: true, menu: updatedMenu, productName: cleanName, isEdit: true }
  }

  const newProduct = {
    id: `m-${nowMs}`,
    restaurantId: dishData.restaurantId,
    name: cleanName,
    category: cleanCategory,
    price: priceNum,
    prepMinutes: prepNum,
    available: true,
    imageSizeKb: sizeKb,
    description: cleanDesc,
    image: safeImage,
  }

  return {
    ok: true,
    menu: [...menu, newProduct],
    product: newProduct,
    productName: cleanName,
    isEdit: false,
  }
}

/**
 * Exportación y restauración de respaldos firmados con SHA-256 (OWASP A08 / RNF-05 / CP-11).
 */
export function buildSignedBackup({
  session,
  restaurant,
  menu,
  orders,
  campaigns,
  exportedAt = new Date().toISOString(),
  nowMs = Date.now(),
}) {
  const auth = authorizeAction(session, restaurant.id, 'backups:write', nowMs)
  if (!auth.allowed) {
    return { ok: false, error: auth.reason }
  }

  const basePayload = {
    system: 'SIGPER',
    version: '1.0',
    exportedAt,
    restaurantId: restaurant.id,
    restaurantName: restaurant.name,
    menu: menu.filter((m) => m.restaurantId === restaurant.id),
    orders: orders.filter((o) => o.restaurantId === restaurant.id),
    campaigns: campaigns.filter((c) => c.restaurantId === restaurant.id),
  }

  const integrityHash = computeBackupChecksum(basePayload)
  return {
    ok: true,
    payload: { ...basePayload, integrityHash },
  }
}

export function restoreSignedBackup({
  session,
  restaurantId,
  backupPayload,
  menu,
  orders,
  campaigns,
  nowMs = Date.now(),
}) {
  const auth = authorizeAction(session, restaurantId, 'backups:write', nowMs)
  if (!auth.allowed) {
    return { ok: false, error: auth.reason }
  }

  const verification = verifyBackupIntegrity(backupPayload, restaurantId)
  if (!verification.valid) {
    return { ok: false, error: verification.reason }
  }

  const nextMenu = [
    ...menu.filter((m) => m.restaurantId !== restaurantId),
    ...backupPayload.menu.map((m) => ({ ...m, restaurantId })),
  ]
  const nextOrders = [
    ...orders.filter((o) => o.restaurantId !== restaurantId),
    ...backupPayload.orders.map((o) => ({ ...o, restaurantId })),
  ]
  const nextCampaigns = [
    ...campaigns.filter((c) => c.restaurantId !== restaurantId),
    ...backupPayload.campaigns.map((c) => ({ ...c, restaurantId })),
  ]

  const restoredCount =
    backupPayload.menu.length +
    backupPayload.orders.length +
    backupPayload.campaigns.length

  return {
    ok: true,
    restoredCount,
    menu: nextMenu,
    orders: nextOrders,
    campaigns: nextCampaigns,
  }
}
