import React, { useState, useEffect, useRef } from 'react'
import {
  ArrowLeft,
  Plus,
  Minus,
  ShoppingCart,
  Clock,
  CheckCircle2,
  MapPin,
  Search,
  UtensilsCrossed,
  QrCode,
  Tag,
  ShieldCheck,
  Receipt,
  Printer,
  X,
} from 'lucide-react'
import QrCodeSvg from './QrCodeSvg'
import { ORDER_STEPS, STATUS_CONFIG } from '../constants/orderStates.js'

const RECENT_KEY_PREFIX = 'sigper_my_orders_'

function loadRecentOrderIds(restId) {
  try {
    const raw = localStorage.getItem(`${RECENT_KEY_PREFIX}${restId}`)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveRecentOrderId(restId, orderId) {
  try {
    const current = loadRecentOrderIds(restId)
    const next = [orderId, ...current.filter((id) => id !== orderId)].slice(0, 5)
    localStorage.setItem(`${RECENT_KEY_PREFIX}${restId}`, JSON.stringify(next))
    return next
  } catch {
    return [orderId]
  }
}

function addMinutesToTimeStr(hhmm, mins) {
  if (!hhmm || !hhmm.includes(':')) return ''
  const [h, m] = hhmm.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return ''
  const total = h * 60 + m + (mins || 0)
  const nh = String(Math.floor(total / 60) % 24).padStart(2, '0')
  const nm = String(total % 60).padStart(2, '0')
  return `${nh}:${nm}`
}

export default function CustomerOrderView({
  restaurants,
  initialRestaurantId,
  initialPromoCode,
  menu,
  orders,
  campaigns,
  onCreateOrder,
  onBackToPortal,
  isFromAdmin,
}) {
  const [restaurantId, setRestaurantId] = useState(initialRestaurantId || restaurants[0].id)
  const [cart, setCart] = useState({})
  const [activeCategory, setActiveCategory] = useState('Todos')
  const [dishSearch, setDishSearch] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [channel, setChannel] = useState('Código QR en local')
  const [reference, setReference] = useState('Mesa 1')
  const [campaignCode, setCampaignCode] = useState(initialPromoCode || '')
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  const [showPrivacyInfo, setShowPrivacyInfo] = useState(false)
  const [formError, setFormError] = useState('')
  const [showLocalQr, setShowLocalQr] = useState(false)
  const [showReceiptModal, setShowReceiptModal] = useState(false)

  // Historial reciente en el dispositivo del comensal
  const [recentIds, setRecentIds] = useState(() =>
    loadRecentOrderIds(initialRestaurantId || restaurants[0].id)
  )

  const checkoutRef = useRef(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const lastSubmitRef = useRef({ signature: '', time: 0, orderId: '' })

  const [trackingId, setTrackingId] = useState('')
  const [lookupInput, setLookupInput] = useState('')

  useEffect(() => {
    if (initialRestaurantId) {
      setRestaurantId(initialRestaurantId)
      setRecentIds(loadRecentOrderIds(initialRestaurantId))
    }
  }, [initialRestaurantId])

  useEffect(() => {
    if (initialPromoCode) setCampaignCode(initialPromoCode)
  }, [initialPromoCode])

  const restaurant = restaurants.find((r) => r.id === restaurantId) || restaurants[0]
  const restMenu = menu.filter((m) => m.restaurantId === restaurantId)
  const restCampaigns = campaigns.filter(
    (c) => c.restaurantId === restaurantId && c.status === 'publicada'
  )

  const categories = ['Todos', ...Array.from(new Set(restMenu.map((m) => m.category)))]
  const filteredMenu = restMenu.filter((m) => {
    const matchesCat = activeCategory === 'Todos' || m.category === activeCategory
    const q = dishSearch.trim().toLowerCase()
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      (m.description && m.description.toLowerCase().includes(q))
    return matchesCat && matchesSearch
  })

  const cartItems = Object.entries(cart)
    .map(([id, qty]) => {
      const item = restMenu.find((m) => m.id === id && m.available)
      return item && qty > 0 ? { ...item, qty } : null
    })
    .filter(Boolean)

  const totalItemsCount = cartItems.reduce((acc, item) => acc + item.qty, 0)
  const totalAmount = cartItems.reduce((acc, item) => acc + item.price * item.qty, 0)
  const estimatedPrep =
    cartItems.length > 0
      ? Math.max(...cartItems.map((i) => i.prepMinutes || 12)) +
        (totalItemsCount > 3 ? 4 : 0)
      : 0

  const updateQty = (id, delta) => {
    const item = restMenu.find((m) => m.id === id)
    if (!item || !item.available) return
    setCart((prev) => {
      const next = (prev[id] || 0) + delta
      if (next <= 0) {
        const copy = { ...prev }
        delete copy[id]
        return copy
      }
      return { ...prev, [id]: next }
    })
  }

  const handleRestaurantSwitch = (newId) => {
    setRestaurantId(newId)
    setCart({})
    setActiveCategory('Todos')
    setDishSearch('')
    setCampaignCode('')
    setTrackingId('')
    setFormError('')
    setRecentIds(loadRecentOrderIds(newId))
  }

  const handleChannelChange = (newChannel) => {
    setChannel(newChannel)
    if (newChannel === 'Código QR en local') setReference('Mesa 1')
    else setReference('Retiro en mostrador')
  }

  const handleSubmitOrder = (e) => {
    e.preventDefault()
    if (isSubmitting) return

    if (cartItems.length === 0) {
      setFormError('Agregue al menos un producto disponible a su pedido.')
      return
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setFormError('Ingrese su nombre y número de celular para identificar el pedido.')
      return
    }
    if (channel === 'Código QR en local' && !reference.trim()) {
      setFormError('Indique el número de mesa donde se encuentra.')
      return
    }
    if (!acceptedPrivacy) {
      setFormError(
        'Debe marcar el consentimiento de protección de datos (LOPDP) antes de confirmar.'
      )
      return
    }

    const signature = `${restaurantId}|${customerPhone.trim()}|${cartItems
      .map((i) => `${i.id}:${i.qty}`)
      .join(',')}`
    const nowMs = Date.now()
    if (
      lastSubmitRef.current.signature === signature &&
      nowMs - lastSubmitRef.current.time < 15000
    ) {
      setFormError(
        `Control de idempotencia: este pedido ya fue registrado (#${lastSubmitRef.current.orderId}) y no se duplicó.`
      )
      return
    }

    setIsSubmitting(true)

    const activePromoValid = restCampaigns.some((c) => c.code === campaignCode)
      ? campaignCode
      : ''

    const result = onCreateOrder({
      restaurantId,
      customerName,
      customerPhone,
      channel,
      reference: reference || 'Retiro en mostrador',
      estimatedMinutes: estimatedPrep,
      campaignCode: activePromoValid,
      lopdpConsent: acceptedPrivacy,
      items: cartItems.map((i) => ({
        id: i.id,
        name: i.name,
        qty: i.qty,
        price: i.price,
      })),
    })

    if (!result.ok) {
      setFormError(result.error)
      setIsSubmitting(false)
      return
    }

    const created = result.order
    lastSubmitRef.current = { signature, time: nowMs, orderId: created.id }

    const updatedRecent = saveRecentOrderId(restaurantId, created.id)
    setRecentIds(updatedRecent)
    setCart({})
    setFormError('')
    setTrackingId(created.id)
    setLookupInput(created.id)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setTimeout(() => setIsSubmitting(false), 600)
  }

  const trackedOrder = trackingId
    ? orders.find((o) => o.id === trackingId && o.restaurantId === restaurantId)
    : null

  const recentOrders = recentIds
    .map((id) => orders.find((o) => o.id === id && o.restaurantId === restaurantId))
    .filter(Boolean)

  const qrMenuUrl = `${window.location.origin}/?rest=${restaurant.id}`

  return (
    <div className="min-h-screen bg-slate-50 pb-18 lg:pb-6">
      <header className="no-print bg-sky-600 text-white sticky top-0 z-20 shadow-2xs">
        <div className="max-w-6xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-sky-700 hover:bg-sky-800 px-3 py-1.5 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isFromAdmin ? 'Panel restaurante' : 'Portal restaurantes'}</span>
            </button>
            <div className="truncate">
              <span className="font-bold tracking-tight text-sm sm:text-base">
                {restaurant.name}
              </span>
              <span className="hidden md:inline text-xs text-sky-100 ml-2">
                · {restaurant.category}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLocalQr((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold bg-sky-700 hover:bg-sky-800 px-2.5 py-1.5 rounded-lg cursor-pointer"
              title="Ver código QR del menú de este restaurante"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR Menú</span>
            </button>

            <select
              value={restaurantId}
              onChange={(e) => handleRestaurantSwitch(e.target.value)}
              className="text-xs font-medium bg-sky-700 text-white border border-sky-400/50 rounded-lg px-2.5 py-1.5 focus:outline-none"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <div className="no-print max-w-6xl mx-auto px-4 py-5 space-y-5">
        {/* Datos del establecimiento y buscador de seguimiento */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900">{restaurant.name}</h1>
                <span className="text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded">
                  Pago presencial en local
                </span>
              </div>
              <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-sky-600" />
                  {restaurant.address}
                </span>
                <span>Tel: {restaurant.phone}</span>
                <span>{restaurant.schedule}</span>
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (lookupInput.trim())
                  setTrackingId(lookupInput.trim().replace('#', ''))
              }}
              className="flex items-center gap-2"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Código de pedido (ej. 1044)"
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg w-48 focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                className="text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white px-3 py-1.5 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Seguir pedido
              </button>
            </form>
          </div>

          {/* Acceso directo en un toque a los pedidos recientes hechos desde este celular */}
          {recentOrders.length > 0 && (
            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">
                Mis pedidos recientes:
              </span>
              {recentOrders.map((ro) => (
                <button
                  key={ro.id}
                  type="button"
                  onClick={() => {
                    setTrackingId(ro.id)
                    setLookupInput(ro.id)
                  }}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors cursor-pointer ${
                    trackingId === ro.id
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                  }`}
                >
                  #{ro.id} · {STATUS_CONFIG[ro.status]?.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Panel desplegable de QR propio del restaurante */}
        {showLocalQr && (
          <div className="bg-white rounded-xl border border-sky-200 p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <QrCodeSvg
                value={qrMenuUrl}
                size={96}
                downloadName={`qr-menu-${restaurant.slug}`}
                title={restaurant.name}
              />
              <div>
                <div className="text-xs font-bold uppercase tracking-wide text-sky-700">
                  Acceso directo por Código QR
                </div>
                <h3 className="text-sm font-bold text-slate-800 mt-0.5">
                  Menú digital de {restaurant.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Escanee este código desde la cámara del celular para abrir la carta sin instalar aplicaciones.
                </p>
                <p className="text-[11px] font-mono text-sky-700 mt-1 break-all">
                  {qrMenuUrl}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowLocalQr(false)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Seguimiento visual del estado del pedido y comprobante */}
        {trackingId && (
          <div className="bg-white rounded-xl border-2 border-sky-300 p-4 sm:p-5 shadow-2xs">
            {trackedOrder ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-600 uppercase">
                        Pedido #{trackedOrder.id}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          STATUS_CONFIG[trackedOrder.status]?.badge
                        }`}
                      >
                        {STATUS_CONFIG[trackedOrder.status]?.label}
                      </span>
                      <span className="text-xs text-slate-500">
                        · {trackedOrder.channel} ({trackedOrder.reference})
                      </span>
                      <span className="text-xs text-slate-400">
                        · Ingresado {trackedOrder.createdAt}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-800 mt-1">
                      {trackedOrder.customerName} —{' '}
                      {trackedOrder.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {STATUS_CONFIG[trackedOrder.status]?.customerDesc}
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4 bg-sky-50 border border-sky-100 rounded-lg px-3.5 py-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Tiempo estimado
                      </div>
                      <div className="text-base font-bold text-sky-700 flex items-center gap-1">
                        <Clock className="w-4 h-4" />
                        {trackedOrder.status === 'listo' ||
                        trackedOrder.status === 'entregado'
                          ? 'Listo en local'
                          : `${trackedOrder.estimatedMinutes} min`}
                      </div>
                      {trackedOrder.status !== 'listo' &&
                        trackedOrder.status !== 'entregado' &&
                        trackedOrder.estimatedMinutes > 0 && (
                          <div className="text-[10px] text-slate-500">
                            Entrega aprox.{' '}
                            {addMinutesToTimeStr(
                              trackedOrder.createdAt,
                              trackedOrder.estimatedMinutes
                            )}
                          </div>
                        )}
                    </div>
                    <div className="border-l border-sky-200 pl-3 text-right">
                      <div className="text-[11px] font-medium text-slate-500">
                        Total a pagar
                      </div>
                      <div className="text-base font-bold text-slate-900">
                        $
                        {trackedOrder.items
                          .reduce((s, i) => s + i.price * i.qty, 0)
                          .toFixed(2)}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Progreso de 3 estados */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {ORDER_STEPS.map((step, idx) => {
                    const currentIdx = STATUS_CONFIG[trackedOrder.status]?.stepIndex ?? 0
                    const completed = currentIdx >= idx
                    return (
                      <div key={step.key} className="space-y-1">
                        <div
                          className={`h-2 rounded-full transition-colors ${
                            completed ? 'bg-sky-500' : 'bg-slate-200'
                          }`}
                        />
                        <div
                          className={`text-xs font-semibold ${
                            completed ? 'text-sky-800' : 'text-slate-400'
                          }`}
                        >
                          {idx + 1}. {step.label}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setShowReceiptModal(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    Ver comprobante de pedido
                  </button>

                  <button
                    type="button"
                    onClick={() => setTrackingId('')}
                    className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Ocultar seguimiento
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>
                  No existe un pedido #{trackingId} registrado en {restaurant.name}.
                </span>
                <button
                  type="button"
                  onClick={() => setTrackingId('')}
                  className="text-sky-700 font-semibold cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            )}
          </div>
        )}

        {/* Promociones vigentes */}
        {restCampaigns.length > 0 && (
          <div className="bg-white rounded-xl border border-sky-100 p-3.5">
            <div className="text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-sky-600" />
              Promociones vigentes del establecimiento (toque una para aplicarla al pedido)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {restCampaigns.map((c) => {
                const selected = campaignCode === c.code
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCampaignCode(selected ? '' : c.code)}
                    className={`text-left px-3 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-start justify-between gap-2 ${
                      selected
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-sky-50/70 text-slate-800 border-sky-200 hover:bg-sky-100/70'
                    }`}
                  >
                    <div>
                      <div className="font-bold">{c.title}</div>
                      <div className={`mt-0.5 ${selected ? 'text-sky-100' : 'text-slate-600'}`}>
                        {c.detail}
                      </div>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                        selected
                          ? 'bg-sky-800 text-white'
                          : 'bg-white text-sky-700 border border-sky-200'
                      }`}
                    >
                      {selected ? 'Aplicada' : c.code}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {/* Catálogo del menú con buscador y filtro de categorías */}
          <div className="lg:col-span-2 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      activeCategory === cat
                        ? 'bg-sky-600 text-white'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-sky-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-52 shrink-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dishSearch}
                  onChange={(e) => setDishSearch(e.target.value)}
                  placeholder="Buscar plato o ingrediente"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-xs text-slate-400">
                No se encontraron productos con ese criterio de búsqueda.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filteredMenu.map((item) => {
                  const qty = cart[item.id] || 0
                  return (
                    <div
                      key={item.id}
                      className={`bg-white rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                        item.available
                          ? 'border-slate-200 hover:border-sky-300'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div>
                        <div className="h-38 bg-slate-100 relative overflow-hidden">
                          <img
                            src={item.image}
                            alt={item.name}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none'
                            }}
                            className={`w-full h-full object-cover ${
                              item.available ? '' : 'grayscale opacity-75'
                            }`}
                          />
                          <div className="absolute top-2 right-2 bg-white/95 text-slate-700 text-[11px] font-semibold px-2 py-0.5 rounded-md shadow-2xs flex items-center gap-1">
                            <Clock className="w-3 h-3 text-sky-600" />
                            {item.prepMinutes} min
                          </div>
                          {!item.available && (
                            <div className="absolute top-2 left-2 bg-slate-900/85 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-md">
                              Agotado
                            </div>
                          )}
                        </div>
                        <div className="p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-bold text-sm text-slate-900">{item.name}</h3>
                            <span className="font-bold text-sm text-sky-700 whitespace-nowrap">
                              ${item.price.toFixed(2)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                            {item.description}
                          </p>
                        </div>
                      </div>

                      <div className="px-3.5 pb-3.5">
                        {!item.available ? (
                          <div className="w-full py-1.5 rounded-lg bg-slate-100 text-slate-500 border border-slate-200 text-xs font-semibold text-center">
                            No disponible por el momento
                          </div>
                        ) : qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateQty(item.id, 1)}
                            className="w-full py-1.5 rounded-lg bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200 hover:border-sky-600 text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Agregar al pedido
                          </button>
                        ) : (
                          <div className="flex items-center justify-between bg-sky-50 border border-sky-200 rounded-lg px-2 py-1">
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, -1)}
                              className="w-6 h-6 rounded bg-white text-sky-700 border border-sky-200 flex items-center justify-center hover:bg-sky-100 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold text-sky-900">
                              {qty} en pedido
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(item.id, 1)}
                              className="w-6 h-6 rounded bg-sky-600 text-white flex items-center justify-center hover:bg-sky-700 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Resumen y confirmación de pedido */}
          <div
            ref={checkoutRef}
            className="bg-white rounded-xl border border-slate-200 p-4 shadow-2xs sticky top-19"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-sky-600" />
                <h2 className="font-bold text-sm text-slate-900">Resumen del pedido</h2>
              </div>
              {estimatedPrep > 0 && (
                <span className="text-xs font-semibold text-sky-700 bg-sky-50 border border-sky-100 px-2 py-0.5 rounded">
                  ~{estimatedPrep} min
                </span>
              )}
            </div>

            {cartItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                <UtensilsCrossed className="w-6 h-6 mx-auto mb-2 text-slate-300" />
                Seleccione productos disponibles del menú.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 my-2 max-h-48 overflow-y-auto">
                {cartItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">
                        {item.qty}x {item.name}
                      </span>
                      <div className="text-slate-400">${item.price.toFixed(2)} c/u</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-slate-700">
                        ${(item.price * item.qty).toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, -1)}
                        className="text-slate-400 hover:text-red-600 px-1 font-bold cursor-pointer"
                        title="Reducir cantidad"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-sm font-bold text-slate-900 mb-3">
              <span>Total (pago presencial)</span>
              <span className="text-sky-700">${totalAmount.toFixed(2)}</span>
            </div>

            <form onSubmit={handleSubmitOrder} className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  Modalidad de atención
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {['Código QR en local', 'Pedido remoto (Retiro)'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleChannelChange(opt)}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        channel === opt
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-sky-50'
                      }`}
                    >
                      {opt === 'Código QR en local'
                        ? 'En local (Mesa QR)'
                        : 'Remoto (Para retirar)'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Nombre
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. Ana Mendoza"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                    Teléfono celular
                  </label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="099 000 0000"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-0.5">
                  {channel === 'Código QR en local'
                    ? 'Ubicación en el establecimiento'
                    : 'Referencia de retiro en local'}
                </label>
                <input
                  type="text"
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder={
                    channel === 'Código QR en local'
                      ? 'Ej. Mesa 4'
                      : 'Ej. Retiro en mostrador · 13h00'
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                />
              </div>

              {campaignCode && restCampaigns.some((c) => c.code === campaignCode) && (
                <div className="text-[11px] bg-sky-50 text-sky-800 border border-sky-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between">
                  <span>
                    Campaña aplicada: <strong>{campaignCode}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setCampaignCode('')}
                    className="font-bold text-sky-700 hover:underline cursor-pointer"
                  >
                    Quitar
                  </button>
                </div>
              )}

              <div className="pt-1 space-y-1">
                <label className="flex items-start gap-2 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedPrivacy}
                    onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                    className="mt-0.5 accent-sky-600"
                  />
                  <span>
                    Autorizo de forma explícita el uso de mi nombre y contacto únicamente para procesar y entregar este pedido conforme a la{' '}
                    <button
                      type="button"
                      onClick={() => setShowPrivacyInfo((v) => !v)}
                      className="text-sky-700 font-semibold underline cursor-pointer"
                    >
                      LOPDP
                    </button>
                    .
                  </span>
                </label>

                {showPrivacyInfo && (
                  <div className="text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-2 text-slate-600 space-y-0.5">
                    <div className="font-semibold text-slate-700 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                      Protección de Datos Personales
                    </div>
                    <p>
                      Responsable: <strong>{restaurant.name}</strong>. Encargado tecnológico:{' '}
                      <strong>SIGPER</strong>. Se aplican principios de minimización de datos, aislamiento por establecimiento y comunicación segura.
                    </p>
                  </div>
                )}
              </div>

              {formError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                  {formError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-semibold text-xs py-2.5 rounded-lg transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isSubmitting ? 'Registrando pedido...' : 'Confirmar pedido'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Barra inferior flotante en celular para saltar directo a confirmar pedido */}
      {totalItemsCount > 0 && (
        <div className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-sky-200 px-4 py-2.5 shadow-lg flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-slate-900">
              {totalItemsCount} {totalItemsCount === 1 ? 'producto' : 'productos'} · $
              {totalAmount.toFixed(2)}
            </div>
            <div className="text-[11px] text-sky-700">
              Tiempo estimado: ~{estimatedPrep} min
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
          >
            Revisar y confirmar
          </button>
        </div>
      )}

      {/* Comprobante digital imprimible del pedido del comensal */}
      {showReceiptModal && trackedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="sigper-printable bg-white rounded-xl border border-slate-200 max-w-sm w-full p-5 shadow-lg space-y-3 text-xs text-slate-700">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="font-bold text-sm text-slate-900">{restaurant.name}</div>
                <div className="text-[11px] text-slate-500">{restaurant.address}</div>
                <div className="text-[11px] text-slate-500">RUC: {restaurant.ruc}</div>
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="no-print text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between bg-sky-50 border border-sky-100 rounded-lg px-3 py-2">
              <div>
                <div className="text-[10px] uppercase font-bold text-sky-700">
                  Comprobante de Pedido
                </div>
                <div className="font-bold text-sm text-slate-900">
                  #{trackedOrder.id}
                </div>
              </div>
              <div className="text-right">
                <div className="font-semibold text-sky-800">
                  {STATUS_CONFIG[trackedOrder.status]?.label}
                </div>
                <div className="text-[11px] text-slate-500">
                  {trackedOrder.date} · {trackedOrder.createdAt}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div>
                <span className="text-slate-500">Comensal:</span>{' '}
                <strong>{trackedOrder.customerName}</strong>
              </div>
              <div>
                <span className="text-slate-500">Modalidad:</span> {trackedOrder.channel} (
                {trackedOrder.reference})
              </div>
              {trackedOrder.campaignCode && (
                <div>
                  <span className="text-slate-500">Promoción QR:</span>{' '}
                  <strong className="text-sky-700">{trackedOrder.campaignCode}</strong>
                </div>
              )}
            </div>

            <div className="border-t border-b border-slate-200 py-2 space-y-1.5">
              {trackedOrder.items.map((it, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span>
                    {it.qty}x {it.name}
                  </span>
                  <span className="font-semibold">
                    ${(it.price * it.qty).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-sm font-bold text-slate-900">
              <span>Total (pago presencial)</span>
              <span className="text-sky-700">
                $
                {trackedOrder.items
                  .reduce((s, i) => s + i.price * i.qty, 0)
                  .toFixed(2)}
              </span>
            </div>

            <div className="no-print pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / Guardar PDF
              </button>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
