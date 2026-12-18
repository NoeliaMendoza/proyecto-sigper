import React, { useState, useEffect, useRef } from 'react'
import {
  RESTAURANTS,
  INITIAL_USERS,
  INITIAL_MENU,
  INITIAL_ORDERS,
  INITIAL_CAMPAIGNS,
  INITIAL_BACKUPS,
} from './data/initialData.js'
import { createLoginRateLimiter, sanitizeText, authorizeAction } from './security/owasp.js'
import {
  authenticateUser,
  registerStaffUser,
  createOrderSecure,
  transitionOrderStatus,
  saveMenuProduct,
  buildSignedBackup,
  restoreSignedBackup,
} from './services/sigperService.js'
import LoginView from './components/LoginView.jsx'
import AdminDashboard from './components/AdminDashboard.jsx'
import CustomerOrderView from './components/CustomerOrderView.jsx'

// v3 asegura almacenamiento sin contraseñas en texto plano (OWASP A02)
const STORAGE_KEYS = Object.freeze({
  users: 'sigper_users_v3',
  orders: 'sigper_orders_v3',
  menu: 'sigper_menu_v3',
  campaigns: 'sigper_campaigns_v3',
  backups: 'sigper_backups_v3',
  audit: 'sigper_audit_v3',
  session: 'sigper_session_v3',
})

const INITIAL_AUDIT_LOGS = [
  {
    id: 'log-1',
    restaurantId: 'rest-puerto',
    detail: 'Verificación diaria de aislamiento multi-tenant aprobada (0 registros cruzados)',
    timestamp: '2026-12-18 06:05',
  },
  {
    id: 'log-2',
    restaurantId: 'rest-puerto',
    detail: 'Respaldo automático diario firmado con SHA-256 completado',
    timestamp: '2026-12-18 06:00',
  },
  {
    id: 'log-3',
    restaurantId: 'rest-tsachila',
    detail: 'Respaldo automático diario firmado con SHA-256 completado',
    timestamp: '2026-12-18 06:00',
  },
  {
    id: 'log-4',
    restaurantId: 'rest-rioblanco',
    detail: 'Respaldo automático diario firmado con SHA-256 completado',
    timestamp: '2026-12-18 06:00',
  },
]

function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed ?? fallback
  } catch {
    return fallback
  }
}

function loadValidSession() {
  const s = loadStored(STORAGE_KEYS.session, null)
  if (!s || !s.expiresAt || Date.now() > s.expiresAt) {
    localStorage.removeItem(STORAGE_KEYS.session)
    return null
  }
  return s
}

function getLocalToday() {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function getTimeHHMM() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(
    2,
    '0'
  )}`
}

function getTimestampStr() {
  return `${getLocalToday()} ${getTimeHHMM()}`
}

export default function App() {
  const params = new URLSearchParams(window.location.search)
  const qrRestParam = sanitizeText(params.get('rest') || '', 40)
  const qrPromoParam = sanitizeText(params.get('promo') || '', 32).toUpperCase()
  const validQrRest = RESTAURANTS.find(
    (r) => r.id === qrRestParam || r.slug === qrRestParam
  )

  const rateLimiterRef = useRef(createLoginRateLimiter())
  const idempotencyCacheRef = useRef(new Map())

  const [session, setSession] = useState(() => loadValidSession())
  const [view, setView] = useState(() => {
    if (validQrRest) return 'customer'
    return loadValidSession() ? 'admin' : 'login'
  })
  const [customerRestId, setCustomerRestId] = useState(
    validQrRest ? validQrRest.id : RESTAURANTS[0].id
  )
  const [customerPromo, setCustomerPromo] = useState(qrPromoParam || '')

  const [users, setUsers] = useState(() => loadStored(STORAGE_KEYS.users, INITIAL_USERS))
  const [orders, setOrders] = useState(() => loadStored(STORAGE_KEYS.orders, INITIAL_ORDERS))
  const [menu, setMenu] = useState(() => loadStored(STORAGE_KEYS.menu, INITIAL_MENU))
  const [campaigns, setCampaigns] = useState(() =>
    loadStored(STORAGE_KEYS.campaigns, INITIAL_CAMPAIGNS)
  )
  const [backups, setBackups] = useState(() =>
    loadStored(STORAGE_KEYS.backups, INITIAL_BACKUPS)
  )
  const [auditLogs, setAuditLogs] = useState(() =>
    loadStored(STORAGE_KEYS.audit, INITIAL_AUDIT_LOGS)
  )

  useEffect(() => {
    // Limpiar cualquier vestigio antiguo con contraseñas sin hash
    localStorage.removeItem('sigper_users_v2')
    localStorage.removeItem('sigper_session_v2')
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users))
  }, [users])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(orders))
  }, [orders])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.menu, JSON.stringify(menu))
  }, [menu])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.campaigns, JSON.stringify(campaigns))
  }, [campaigns])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.backups, JSON.stringify(backups))
  }, [backups])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.audit, JSON.stringify(auditLogs))
  }, [auditLogs])

  useEffect(() => {
    if (session) localStorage.setItem(STORAGE_KEYS.session, JSON.stringify(session))
    else localStorage.removeItem(STORAGE_KEYS.session)
  }, [session])

  useEffect(() => {
    const onStorage = (e) => {
      try {
        if (e.key === STORAGE_KEYS.orders && e.newValue) {
          setOrders(JSON.parse(e.newValue))
        } else if (e.key === STORAGE_KEYS.menu && e.newValue) {
          setMenu(JSON.parse(e.newValue))
        } else if (e.key === STORAGE_KEYS.campaigns && e.newValue) {
          setCampaigns(JSON.parse(e.newValue))
        }
      } catch {
        // Ignorar eventos de storage malformados
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const pushAudit = (restaurantId, detail) => {
    setAuditLogs((prev) => [
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        restaurantId,
        detail: sanitizeText(detail, 180),
        timestamp: getTimestampStr(),
      },
      ...prev,
    ])
  }

  const handleAuthenticate = ({ email, password, selectedRestId }) => {
    const result = authenticateUser({
      users,
      email,
      password,
      selectedRestId,
      rateLimiter: rateLimiterRef.current,
    })

    if (!result.ok) {
      if (result.auditReason) {
        pushAudit(selectedRestId, result.auditReason)
      }
      return result
    }

    setSession(result.session)
    pushAudit(
      result.session.restaurantId,
      `Inicio de sesión autorizado: ${result.session.name} (${result.session.roleLabel})`
    )
    if (window.location.search) {
      window.history.replaceState({}, '', window.location.pathname)
    }
    setView('admin')
    return result
  }

  const handleLogout = () => {
    if (session) {
      pushAudit(session.restaurantId, `Cierre de sesión: ${session.email}`)
    }
    setSession(null)
    setView('login')
  }

  const handleRegisterUser = (userData) => {
    // Si se registra desde el panel interno, exigir permiso users:write del Administrador
    if (session && view === 'admin') {
      const auth = authorizeAction(session, userData.restaurantId, 'users:write')
      if (!auth.allowed) return { ok: false, error: auth.reason }
    }

    const res = registerStaffUser({
      users,
      ...userData,
    })
    if (!res.ok) return res

    setUsers((prev) => [...prev, res.user])
    pushAudit(
      res.user.restaurantId,
      `Cuenta registrada con hash SHA-256: ${res.user.email} (${res.user.roleLabel})`
    )
    return res
  }

  const handleToggleUserActive = (userId) => {
    if (!session) return
    const target = users.find((u) => u.id === userId)
    if (!target || target.id === session.id) return
    const auth = authorizeAction(session, target.restaurantId, 'users:write')
    if (!auth.allowed) return

    setUsers((prev) =>
      prev.map((u) => {
        if (u.id !== userId) return u
        const nextActive = u.active === false
        pushAudit(
          u.restaurantId,
          `Cuenta ${nextActive ? 'activada' : 'desactivada'}: ${u.email}`
        )
        return { ...u, active: nextActive }
      })
    )
  }

  const handleOpenCustomerMenu = (restId, promoCode = '') => {
    setCustomerRestId(restId || RESTAURANTS[0].id)
    setCustomerPromo(sanitizeText(promoCode, 32).toUpperCase())
    setView('customer')
  }

  const handleCreateOrder = (payload) => {
    const result = createOrderSecure({
      orders,
      menu,
      campaigns,
      payload,
      idempotencyCache: idempotencyCacheRef.current,
      todayStr: getLocalToday(),
      timeStr: getTimeHHMM(),
    })

    if (!result.ok) {
      if (result.duplicateBlocked) {
        pushAudit(
          payload.restaurantId,
          `Envío duplicado bloqueado automáticamente (pedido #${result.existingOrderId})`
        )
      }
      return result
    }

    setOrders(result.orders)
    setCampaigns(result.campaigns)
    return result
  }

  const handleUpdateOrderStatus = (orderId, nextStatus) => {
    const res = transitionOrderStatus({
      session,
      orders,
      orderId,
      nextStatus,
    })
    if (!res.ok) return res
    setOrders(res.orders)
    return res
  }

  const handleUpdateOrderMinutes = (orderId, minutes) => {
    const target = orders.find((o) => o.id === orderId)
    if (!target) return
    const auth = authorizeAction(session, target.restaurantId, 'orders:write')
    if (!auth.allowed) return

    const safeMin = Math.min(90, Math.max(1, Number(minutes) || 15))
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, estimatedMinutes: safeMin } : o))
    )
  }

  const handleToggleMenuItem = (itemId) => {
    const target = menu.find((m) => m.id === itemId)
    if (!target) return
    const auth = authorizeAction(session, target.restaurantId, 'menu:write')
    if (!auth.allowed) return

    setMenu((prev) =>
      prev.map((m) => (m.id === itemId ? { ...m, available: !m.available } : m))
    )
  }

  const handleSaveMenuItem = (dishData) => {
    const res = saveMenuProduct({
      session,
      menu,
      dishData,
    })
    if (!res.ok) return res

    setMenu(res.menu)
    pushAudit(
      dishData.restaurantId,
      res.isEdit
        ? `Producto actualizado en carta: ${res.productName}`
        : `Nuevo producto publicado: ${res.productName}`
    )
    return res
  }

  const handleDeleteMenuItem = (itemId) => {
    const target = menu.find((m) => m.id === itemId)
    if (!target) return
    const auth = authorizeAction(session, target.restaurantId, 'menu:write')
    if (!auth.allowed) return

    setMenu((prev) => prev.filter((m) => m.id !== itemId))
    pushAudit(target.restaurantId, `Producto retirado del catálogo: ${target.name}`)
  }

  const handleAddCampaign = (camp) => {
    const auth = authorizeAction(session, camp.restaurantId, 'campaigns:write')
    if (!auth.allowed) return

    const cleanCode = sanitizeText(camp.code, 28)
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '-')
    const newCamp = {
      id: `camp-${Date.now()}`,
      restaurantId: camp.restaurantId,
      code: cleanCode,
      title: sanitizeText(camp.title, 80),
      detail: sanitizeText(
        camp.detail || 'Promoción aplicable al pedir desde el enlace o QR.',
        180
      ),
      status: 'publicada',
      createdAt: getLocalToday(),
      ordersCount: 0,
    }
    setCampaigns((prev) => [newCamp, ...prev])
    pushAudit(camp.restaurantId, `Campaña QR publicada: ${cleanCode}`)
  }

  const handleToggleCampaignStatus = (campId) => {
    const target = campaigns.find((c) => c.id === campId)
    if (!target) return
    const auth = authorizeAction(session, target.restaurantId, 'campaigns:write')
    if (!auth.allowed) return

    setCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== campId) return c
        const nextStatus = c.status === 'publicada' ? 'retirada' : 'publicada'
        pushAudit(c.restaurantId, `Campaña QR ${nextStatus}: ${c.code}`)
        return { ...c, status: nextStatus }
      })
    )
  }

  const handleExportBackup = (restaurantId) => {
    const rest = RESTAURANTS.find((r) => r.id === restaurantId)
    if (!rest) return

    const res = buildSignedBackup({
      session,
      restaurant: rest,
      menu,
      orders,
      campaigns,
    })
    if (!res.ok) return

    const blob = new Blob([JSON.stringify(res.payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `respaldo_${rest.slug}_${getLocalToday()}.json`
    a.click()
    URL.revokeObjectURL(url)

    const totalCount =
      res.payload.menu.length +
      res.payload.orders.length +
      res.payload.campaigns.length

    setBackups((prev) => [
      {
        id: `bkp-${Date.now()}`,
        restaurantId,
        createdAt: getTimestampStr(),
        type: 'Respaldo firmado SHA-256 exportado',
        recordsCount: totalCount,
        status: 'Íntegro (.json)',
      },
      ...prev,
    ])
    pushAudit(restaurantId, 'Exportación de respaldo firmado con SHA-256 completada')
  }

  const handleRestoreBackup = (restaurantId, backupPayload) => {
    const res = restoreSignedBackup({
      session,
      restaurantId,
      backupPayload,
      menu,
      orders,
      campaigns,
    })

    if (!res.ok) {
      pushAudit(restaurantId, `Restauración rechazada: ${res.error}`)
      return res.error
    }

    setMenu(res.menu)
    setOrders(res.orders)
    setCampaigns(res.campaigns)

    setBackups((prev) => [
      {
        id: `bkp-${Date.now()}`,
        restaurantId,
        createdAt: getTimestampStr(),
        type: 'Restauración verificada SHA-256',
        recordsCount: res.restoredCount,
        status: 'Sin registros perdidos',
      },
      ...prev,
    ])
    pushAudit(
      restaurantId,
      `Restauración verificada con firma SHA-256 (${res.restoredCount} registros)`
    )

    return `Restauración verificada con éxito (${res.restoredCount} registros íntegros).`
  }

  if (view === 'customer') {
    return (
      <CustomerOrderView
        restaurants={RESTAURANTS}
        initialRestaurantId={customerRestId}
        initialPromoCode={customerPromo}
        menu={menu}
        orders={orders}
        campaigns={campaigns}
        onCreateOrder={handleCreateOrder}
        onBackToPortal={() => {
          if (window.location.search) {
            window.history.replaceState({}, '', window.location.pathname)
          }
          setView(session ? 'admin' : 'login')
        }}
        isFromAdmin={Boolean(session)}
      />
    )
  }

  if (view === 'admin' && session) {
    const activeRest =
      RESTAURANTS.find((r) => r.id === session.restaurantId) || RESTAURANTS[0]
    return (
      <AdminDashboard
        restaurant={activeRest}
        currentUser={session}
        users={users}
        orders={orders}
        menu={menu}
        campaigns={campaigns}
        backups={backups}
        auditLogs={auditLogs}
        todayStr={getLocalToday()}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        onUpdateOrderMinutes={handleUpdateOrderMinutes}
        onCreateOrder={handleCreateOrder}
        onToggleMenuItem={handleToggleMenuItem}
        onSaveMenuItem={handleSaveMenuItem}
        onDeleteMenuItem={handleDeleteMenuItem}
        onAddCampaign={handleAddCampaign}
        onToggleCampaignStatus={handleToggleCampaignStatus}
        onRegisterUser={handleRegisterUser}
        onToggleUserActive={handleToggleUserActive}
        onExportBackup={handleExportBackup}
        onRestoreBackup={handleRestoreBackup}
        onOpenCustomerView={handleOpenCustomerMenu}
        onLogout={handleLogout}
      />
    )
  }

  return (
    <LoginView
      restaurants={RESTAURANTS}
      users={users}
      onAuthenticate={handleAuthenticate}
      onRegisterUser={handleRegisterUser}
      onOpenCustomerMenu={(restId) => handleOpenCustomerMenu(restId, '')}
    />
  )
}
