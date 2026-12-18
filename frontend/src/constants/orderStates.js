export const ROLES = Object.freeze({
  ADMIN: 'admin',
  OPERADOR: 'operador',
})

export const ORDER_STATUS = Object.freeze({
  RECIBIDO: 'recibido',
  PREPARACION: 'preparacion',
  LISTO: 'listo',
  ENTREGADO: 'entregado',
})

export const ORDER_CHANNELS = Object.freeze({
  QR_LOCAL: 'Código QR en local',
  REMOTO_RETIRO: 'Pedido remoto (Retiro)',
})

export const CAMPAIGN_STATUS = Object.freeze({
  PUBLICADA: 'publicada',
  RETIRADA: 'retirada',
})

export const ORDER_STEPS = Object.freeze([
  { key: ORDER_STATUS.RECIBIDO, label: 'Recibido' },
  { key: ORDER_STATUS.PREPARACION, label: 'En preparación' },
  { key: ORDER_STATUS.LISTO, label: 'Listo para retirar' },
])

export const STATUS_CONFIG = Object.freeze({
  [ORDER_STATUS.RECIBIDO]: {
    label: 'Recibido',
    stepIndex: 0,
    prev: null,
    next: ORDER_STATUS.PREPARACION,
    nextLabel: 'Confirmar e iniciar preparación',
    shortNext: 'Iniciar prep.',
    pill: 'bg-sky-100 text-sky-800 border-sky-200',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    btn: 'bg-sky-600 hover:bg-sky-700 text-white',
    customerDesc:
      'Su pedido fue registrado en el panel del restaurante y aguarda confirmación de cocina.',
  },
  [ORDER_STATUS.PREPARACION]: {
    label: 'En preparación',
    stepIndex: 1,
    prev: ORDER_STATUS.RECIBIDO,
    next: ORDER_STATUS.LISTO,
    nextLabel: 'Marcar listo para retirar',
    shortNext: 'Marcar listo',
    pill: 'bg-amber-100 text-amber-800 border-amber-200',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
    btn: 'bg-amber-500 hover:bg-amber-600 text-white',
    customerDesc: 'Su pedido se encuentra actualmente en preparación.',
  },
  [ORDER_STATUS.LISTO]: {
    label: 'Listo para retirar',
    stepIndex: 2,
    prev: ORDER_STATUS.PREPARACION,
    next: ORDER_STATUS.ENTREGADO,
    nextLabel: 'Registrar entrega',
    shortNext: 'Entregar',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    btn: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    customerDesc:
      'Su pedido está listo. Puede acercarse a retirarlo; el pago es presencial en el local.',
  },
  [ORDER_STATUS.ENTREGADO]: {
    label: 'Entregado',
    stepIndex: 3,
    prev: ORDER_STATUS.LISTO,
    next: null,
    nextLabel: null,
    shortNext: null,
    pill: 'bg-slate-100 text-slate-600 border-slate-200',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
    btn: '',
    customerDesc: 'Pedido entregado en el establecimiento.',
  },
})

export const SECURITY_LIMITS = Object.freeze({
  MAX_LOGIN_ATTEMPTS: 5,
  LOCKOUT_MS: 60 * 1000,
  SESSION_TTL_MS: 8 * 60 * 60 * 1000,
  IDEMPOTENCY_WINDOW_MS: 15 * 1000,
  MAX_IMAGE_KB: 300,
  MAX_TEXT_LENGTH: 160,
})
