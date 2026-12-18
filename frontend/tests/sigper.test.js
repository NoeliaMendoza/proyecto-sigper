import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

import {
  RESTAURANTS,
  INITIAL_USERS,
  INITIAL_MENU,
  INITIAL_ORDERS,
  INITIAL_CAMPAIGNS,
} from '../src/data/initialData.js'
import { ORDER_STATUS, ORDER_CHANNELS } from '../src/constants/orderStates.js'
import {
  hashPassword,
  verifyPassword,
  sanitizeText,
  sanitizeCsvCell,
  validateSafeImageUrl,
  authorizeAction,
  createLoginRateLimiter,
} from '../src/security/owasp.js'
import {
  authenticateUser,
  registerStaffUser,
  getIsolatedTenantRecords,
  createOrderSecure,
  transitionOrderStatus,
  saveMenuProduct,
  buildSignedBackup,
  restoreSignedBackup,
} from '../src/services/sigperService.js'

describe('SIGPER - Suite de Calidad (Plan de Pruebas CP) y Seguridad OWASP Top 10', () => {
  it('CP-01 & OWASP A02/A07: Cuentas almacenan solo hash SHA-256 con sal (0 texto plano) y validan credenciales', () => {
    for (const user of INITIAL_USERS) {
      assert.equal('password' in user, false, 'Ningún usuario debe guardar contraseña en texto plano')
      assert.ok(user.passwordHash.startsWith('sha256$64$'))
    }

    const limiter = createLoginRateLimiter(5, 60_000)
    const okLogin = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-puerto',
      rateLimiter: limiter,
      nowMs: 1_000,
    })

    assert.equal(okLogin.ok, true)
    assert.equal(okLogin.session.role, 'admin')
    assert.equal('passwordHash' in okLogin.session, false, 'La sesión no debe exponer el hash')
    assert.ok(okLogin.session.expiresAt > 1_000)
  })

  it('OWASP A07: Bloquea ataques de fuerza bruta tras 5 intentos fallidos consecutivos y exige contraseñas fuertes', () => {
    const limiter = createLoginRateLimiter(5, 60_000)
    for (let i = 0; i < 5; i++) {
      const fail = authenticateUser({
        users: INITIAL_USERS,
        email: 'admin@elpuerto.ec',
        password: `ClaveErronea${i}`,
        selectedRestId: 'rest-puerto',
        rateLimiter: limiter,
        nowMs: 10_000 + i,
      })
      assert.equal(fail.ok, false)
    }

    // El 6.º intento, incluso con la clave correcta dentro de la ventana de bloqueo, es rechazado
    const lockedAttempt = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-puerto',
      rateLimiter: limiter,
      nowMs: 15_000,
    })
    assert.equal(lockedAttempt.ok, false)
    assert.equal(lockedAttempt.locked, true)

    // Registro rechaza contraseñas débiles
    const weakReg = registerStaffUser({
      users: INITIAL_USERS,
      restaurantId: 'rest-puerto',
      name: 'Nuevo Operador',
      email: 'nuevo@elpuerto.ec',
      password: '12345',
      role: 'operador',
    })
    assert.equal(weakReg.ok, false)
  })

  it('CP-02 & OWASP A01: Control RBAC estricto impide al rol Cocina y Atención modificar menú, campañas, usuarios o respaldos', () => {
    const operatorLogin = authenticateUser({
      users: INITIAL_USERS,
      email: 'cocina@elpuerto.ec',
      password: 'Cocina2026',
      selectedRestId: 'rest-puerto',
    })
    assert.equal(operatorLogin.ok, true)
    const opSession = operatorLogin.session

    assert.equal(authorizeAction(opSession, 'rest-puerto', 'orders:write').allowed, true)
    assert.equal(authorizeAction(opSession, 'rest-puerto', 'menu:write').allowed, false)
    assert.equal(authorizeAction(opSession, 'rest-puerto', 'campaigns:write').allowed, false)
    assert.equal(authorizeAction(opSession, 'rest-puerto', 'users:write').allowed, false)
    assert.equal(authorizeAction(opSession, 'rest-puerto', 'backups:write').allowed, false)
  })

  it('CP-03 & OWASP A01: 20 intentos de acceso cruzado entre restaurantes devuelven 0 registros ajenos', () => {
    const puertoAdmin = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-puerto',
    }).session

    const foreignTargets = ['rest-tsachila', 'rest-rioblanco']
    let totalLeakedRecords = 0

    for (let i = 0; i < 20; i++) {
      const targetRest = foreignTargets[i % foreignTargets.length]
      const attempt = getIsolatedTenantRecords(
        puertoAdmin,
        targetRest,
        INITIAL_ORDERS,
        'orders:read'
      )
      assert.equal(attempt.ok, false)
      totalLeakedRecords += attempt.data.length
    }

    assert.equal(totalLeakedRecords, 0)

    // También bloquea login cruzado con credenciales válidas en otro establecimiento
    const crossLogin = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-tsachila',
    })
    assert.equal(crossLogin.ok, false)
    assert.equal(crossLogin.crossTenantBlocked, true)
  })

  it('CP-04 & OWASP A03: Exige consentimiento LOPDP y neutraliza vectores XSS, URLs peligrosas y CSV Formula Injection', () => {
    const noConsent = createOrderSecure({
      orders: INITIAL_ORDERS,
      menu: INITIAL_MENU,
      campaigns: INITIAL_CAMPAIGNS,
      payload: {
        restaurantId: 'rest-puerto',
        customerName: 'Cliente LOPDP',
        customerPhone: '0991112233',
        channel: ORDER_CHANNELS.QR_LOCAL,
        reference: 'Mesa 2',
        lopdpConsent: false,
        items: [{ id: 'm-1', qty: 1 }],
      },
      todayStr: '2026-12-18',
      timeStr: '09:40',
    })
    assert.equal(noConsent.ok, false)

    const cleanedXss = sanitizeText('<script>alert("xss")</script>Juan onclick=evil()')
    assert.equal(cleanedXss.includes('<'), false)
    assert.equal(cleanedXss.includes('>'), false)
    assert.equal(cleanedXss.includes('onclick='), false)

    assert.equal(validateSafeImageUrl('javascript:alert(1)').valid, false)
    assert.equal(validateSafeImageUrl('data:text/html;base64,PHNjcmlwdD4=').valid, false)
    assert.equal(
      validateSafeImageUrl('https://images.unsplash.com/photo-1535399831218-d5bd36d1a6b3').valid,
      true
    )

    const safeCsv = sanitizeCsvCell('=CMD|\' /C calc\'!A0')
    assert.equal(safeCsv.startsWith('"\'='), true, 'Debe prefijar comilla simple para neutralizar fórmula Excel')
  })

  it('CP-05, OWASP A04 & Incidente I-02: Rechaza fotos > 300 KB, bloquea compra de agotados e ignora precios manipulados', () => {
    const adminSession = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-puerto',
    }).session

    const heavyImageAttempt = saveMenuProduct({
      session: adminSession,
      menu: INITIAL_MENU,
      dishData: {
        restaurantId: 'rest-puerto',
        name: 'Plato Pesado',
        category: 'Mariscos',
        price: 7.5,
        prepMinutes: 15,
        imageSizeKb: 450, // > 300 KB
      },
    })
    assert.equal(heavyImageAttempt.ok, false)

    // m-5 es Ceviche de Concha Negra (available: false / Agotado)
    const exhaustedOrder = createOrderSecure({
      orders: INITIAL_ORDERS,
      menu: INITIAL_MENU,
      campaigns: INITIAL_CAMPAIGNS,
      payload: {
        restaurantId: 'rest-puerto',
        customerName: 'Ana Torres',
        customerPhone: '0991234567',
        channel: ORDER_CHANNELS.REMOTO_RETIRO,
        lopdpConsent: true,
        items: [{ id: 'm-5', qty: 1, price: 7.0 }],
      },
      todayStr: '2026-12-18',
      timeStr: '09:42',
    })
    assert.equal(exhaustedOrder.ok, false)

    // Intento de manipular el precio de m-1 ($6.50 oficial) enviando $0.01 desde el cliente
    const tamperedPriceOrder = createOrderSecure({
      orders: INITIAL_ORDERS,
      menu: INITIAL_MENU,
      campaigns: INITIAL_CAMPAIGNS,
      payload: {
        restaurantId: 'rest-puerto',
        customerName: 'Pedro Vera',
        customerPhone: '0987654321',
        channel: ORDER_CHANNELS.QR_LOCAL,
        reference: 'Mesa 5',
        lopdpConsent: true,
        items: [{ id: 'm-1', qty: 2, price: 0.01 }],
      },
      todayStr: '2026-12-18',
      timeStr: '09:43',
    })
    assert.equal(tamperedPriceOrder.ok, true)
    assert.equal(tamperedPriceOrder.order.items[0].price, 6.5)
  })

  it('CP-06, CP-08, CP-09, CP-19 & Incidente I-03: Bloquea doble clic duplicado, cuenta campaña QR y valida estados', () => {
    const idempotencyCache = new Map()
    const payload = {
      restaurantId: 'rest-puerto',
      customerName: 'Lucía Andrade',
      customerPhone: '0994445566',
      channel: ORDER_CHANNELS.QR_LOCAL,
      reference: 'Mesa 3',
      campaignCode: 'ALMUERZO-MAR',
      lopdpConsent: true,
      items: [{ id: 'm-1', qty: 1 }],
    }

    const firstSubmit = createOrderSecure({
      orders: INITIAL_ORDERS,
      menu: INITIAL_MENU,
      campaigns: INITIAL_CAMPAIGNS,
      payload,
      idempotencyCache,
      todayStr: '2026-12-18',
      timeStr: '09:45',
      nowMs: 50_000,
    })
    assert.equal(firstSubmit.ok, true)

    // Segundo clic 800 ms después es bloqueado por idempotencia (Incidente I-03)
    const secondClick = createOrderSecure({
      orders: firstSubmit.orders,
      menu: INITIAL_MENU,
      campaigns: firstSubmit.campaigns,
      payload,
      idempotencyCache,
      todayStr: '2026-12-18',
      timeStr: '09:45',
      nowMs: 50_800,
    })
    assert.equal(secondClick.ok, false)
    assert.equal(secondClick.duplicateBlocked, true)

    // Verifica incremento de campaña publicada (19 -> 20)
    const updatedCamp = firstSubmit.campaigns.find((c) => c.code === 'ALMUERZO-MAR')
    assert.equal(updatedCamp.ordersCount, 20)

    // Transición válida Recibido -> En preparación registra tiempo de confirmación <= 90 s (OE1)
    const adminSession = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-puerto',
      nowMs: 92_000,
    }).session

    const invalidJump = transitionOrderStatus({
      session: adminSession,
      orders: firstSubmit.orders,
      orderId: firstSubmit.order.id,
      nextStatus: ORDER_STATUS.ENTREGADO,
      nowMs: 92_000,
    })
    assert.equal(invalidJump.ok, false, 'No debe permitir saltar de Recibido directo a Entregado')

    const validStep = transitionOrderStatus({
      session: adminSession,
      orders: firstSubmit.orders,
      orderId: firstSubmit.order.id,
      nextStatus: ORDER_STATUS.PREPARACION,
      nowMs: 92_000,
    })
    assert.equal(validStep.ok, true)
    const confirmedOrder = validStep.orders.find((o) => o.id === firstSubmit.order.id)
    assert.equal(confirmedOrder.confirmationSeconds, 42)
  })

  it('CP-11 & OWASP A08: Respaldos incluyen firma SHA-256 y rechazan archivos alterados o de otro restaurante', () => {
    const adminSession = authenticateUser({
      users: INITIAL_USERS,
      email: 'admin@elpuerto.ec',
      password: 'Sigper2026',
      selectedRestId: 'rest-puerto',
    }).session

    const signed = buildSignedBackup({
      session: adminSession,
      restaurant: RESTAURANTS[0],
      menu: INITIAL_MENU,
      orders: INITIAL_ORDERS,
      campaigns: INITIAL_CAMPAIGNS,
    })
    assert.equal(signed.ok, true)
    assert.equal(signed.payload.integrityHash.length, 64)

    // Restauración legítima pasa sin pérdida de registros
    const validRestore = restoreSignedBackup({
      session: adminSession,
      restaurantId: 'rest-puerto',
      backupPayload: signed.payload,
      menu: INITIAL_MENU,
      orders: INITIAL_ORDERS,
      campaigns: INITIAL_CAMPAIGNS,
    })
    assert.equal(validRestore.ok, true)

    // Si alguien altera un precio dentro del JSON del respaldo, la firma SHA-256 falla y se bloquea
    const tamperedPayload = structuredClone(signed.payload)
    tamperedPayload.menu[0].price = 0.5
    const tamperedRestore = restoreSignedBackup({
      session: adminSession,
      restaurantId: 'rest-puerto',
      backupPayload: tamperedPayload,
      menu: INITIAL_MENU,
      orders: INITIAL_ORDERS,
      campaigns: INITIAL_CAMPAIGNS,
    })
    assert.equal(tamperedRestore.ok, false)
    assert.ok(tamperedRestore.error.includes('Integridad comprometida'))
  })
})
