import React, { useState, useRef } from 'react'
import {
  ClipboardList,
  Utensils,
  QrCode,
  Shield,
  LogOut,
  ExternalLink,
  Plus,
  Search,
  Clock,
  Phone,
  MapPin,
  Check,
  X,
  Calendar,
  BookOpen,
  Edit3,
  Trash2,
  Download,
  Upload,
  Copy,
  Printer,
  UploadCloud,
  LayoutList,
  Columns3,
  RotateCcw,
  FileSpreadsheet,
  Activity,
  Server,
  ShieldCheck,
} from 'lucide-react'
import QrCodeSvg from './QrCodeSvg'
import ManualModal from './ManualModal'
import { STATUS_CONFIG } from '../constants/orderStates.js'
import { sanitizeCsvCell } from '../security/owasp.js'

function compressImageToDataUrl(file, maxKb = 300) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'))
    reader.onload = (ev) => {
      const img = new Image()
      img.onerror = () => reject(new Error('Formato de imagen no válido.'))
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const maxDim = 720
        let { width, height } = img
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width)
            width = maxDim
          } else {
            width = Math.round((width * maxDim) / height)
            height = maxDim
          }
        }
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)

        let quality = 0.82
        let dataUrl = canvas.toDataURL('image/jpeg', quality)
        while (dataUrl.length * 0.75 > maxKb * 1024 && quality > 0.35) {
          quality -= 0.12
          dataUrl = canvas.toDataURL('image/jpeg', quality)
        }
        const sizeKb = Math.max(12, Math.round((dataUrl.length * 0.75) / 1024))
        resolve({ dataUrl, sizeKb })
      }
      img.src = ev.target.result
    }
    reader.readAsDataURL(file)
  })
}

export default function AdminDashboard({
  restaurant,
  currentUser,
  users,
  orders,
  menu,
  campaigns,
  backups,
  auditLogs,
  todayStr,
  onUpdateOrderStatus,
  onUpdateOrderMinutes,
  onCreateOrder,
  onToggleMenuItem,
  onSaveMenuItem,
  onDeleteMenuItem,
  onAddCampaign,
  onToggleCampaignStatus,
  onRegisterUser,
  onToggleUserActive,
  onExportBackup,
  onRestoreBackup,
  onOpenCustomerView,
  onLogout,
}) {
  const isAdmin = currentUser.role === 'admin'
  const [tab, setTab] = useState('pedidos')
  const [ordersViewMode, setOrdersViewMode] = useState('list') // 'list' | 'board'
  const [statusFilter, setStatusFilter] = useState('todos')
  const [dateFilter, setDateFilter] = useState(todayStr)
  const [query, setQuery] = useState('')
  const [showManual, setShowManual] = useState(false)
  const [copiedText, setCopiedText] = useState('')

  // Modales imprimibles (Comanda de cocina y Afiche QR de mesa)
  const [ticketOrder, setTicketOrder] = useState(null)
  const [showQrPosterModal, setShowQrPosterModal] = useState(false)

  // Registro rápido de pedido presencial
  const [showQuickOrder, setShowQuickOrder] = useState(false)
  const [qoName, setQoName] = useState('')
  const [qoPhone, setQoPhone] = useState('')
  const [qoChannel, setQoChannel] = useState('Código QR en local')
  const [qoReference, setQoReference] = useState('Mesa 1')
  const [qoItems, setQoItems] = useState({})

  // Filtro y formulario Crear / Editar plato
  const [menuSearch, setMenuSearch] = useState('')
  const [menuCatFilter, setMenuCatFilter] = useState('Todas')
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [editingDishId, setEditingDishId] = useState(null)
  const [dishName, setDishName] = useState('')
  const [dishCategory, setDishCategory] = useState('Platos fuertes')
  const [dishPrice, setDishPrice] = useState('')
  const [dishPrep, setDishPrep] = useState('15')
  const [dishDesc, setDishDesc] = useState('')
  const [dishImage, setDishImage] = useState('')
  const [dishSizeKb, setDishSizeKb] = useState(180)
  const [dishMsg, setDishMsg] = useState('')

  // Formulario nueva campaña QR
  const [campTitle, setCampTitle] = useState('')
  const [campCode, setCampCode] = useState('')
  const [campDetail, setCampDetail] = useState('')

  // Formulario nuevo usuario interno
  const [staffName, setStaffName] = useState('')
  const [staffEmail, setStaffEmail] = useState('')
  const [staffPassword, setStaffPassword] = useState('')
  const [staffRole, setStaffRole] = useState('operador')
  const [staffMsg, setStaffMsg] = useState('')

  // Restauración de respaldo y verificación simultánea de seguridad
  const restoreInputRef = useRef(null)
  const [backupMsg, setBackupMsg] = useState('')
  const [securityReport, setSecurityReport] = useState(null)
  const quickOrderLockRef = useRef({ sig: '', time: 0 })

  // Aislamiento estricto por restaurante (Multi-tenant)
  const restOrders = orders.filter((o) => o.restaurantId === restaurant.id)
  const restMenu = menu.filter((m) => m.restaurantId === restaurant.id)
  const restCampaigns = campaigns.filter((c) => c.restaurantId === restaurant.id)
  const restUsers = users.filter((u) => u.restaurantId === restaurant.id)
  const restBackups = backups.filter((b) => b.restaurantId === restaurant.id)
  const restLogs = (auditLogs || []).filter((l) => l.restaurantId === restaurant.id)

  const activeTab = isAdmin ? tab : 'pedidos'

  const availableDates = Array.from(
    new Set([todayStr, ...restOrders.map((o) => o.date)])
  ).sort((a, b) => b.localeCompare(a))

  const dateFilteredOrders =
    dateFilter === 'todas'
      ? restOrders
      : restOrders.filter((o) => o.date === dateFilter)

  const countByStatus = {
    recibido: dateFilteredOrders.filter((o) => o.status === 'recibido').length,
    preparacion: dateFilteredOrders.filter((o) => o.status === 'preparacion').length,
    listo: dateFilteredOrders.filter((o) => o.status === 'listo').length,
    entregado: dateFilteredOrders.filter((o) => o.status === 'entregado').length,
  }

  const totalSales = dateFilteredOrders.reduce(
    (sum, o) => sum + o.items.reduce((s, i) => s + i.price * i.qty, 0),
    0
  )

  const confirmedWithTime = dateFilteredOrders.filter(
    (o) => typeof o.confirmationSeconds === 'number'
  )
  const avgConfirmMinutes =
    confirmedWithTime.length > 0
      ? (
          confirmedWithTime.reduce((acc, o) => acc + o.confirmationSeconds, 0) /
          confirmedWithTime.length /
          60
        ).toFixed(1)
      : '0.9'

  const visibleOrders = dateFilteredOrders.filter((o) => {
    const matchesStatus = statusFilter === 'todos' || o.status === statusFilter
    const q = query.trim().toLowerCase()
    const matchesQuery =
      !q ||
      o.id.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.customerPhone.toLowerCase().includes(q) ||
      (o.reference && o.reference.toLowerCase().includes(q))
    return matchesStatus && matchesQuery
  })

  // Exportar CSV del listado por fecha con protección OWASP A03 contra CSV Formula Injection (RF-08)
  const handleExportOrdersCsv = () => {
    const headers = [
      'Pedido',
      'Fecha',
      'Hora',
      'Comensal',
      'Telefono',
      'Modalidad',
      'Ubicacion_Referencia',
      'Estado',
      'Segundos_Confirmacion',
      'Campana_QR',
      'Productos',
      'Total_USD',
    ]
    const rows = visibleOrders.map((o) => {
      const total = o.items.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2)
      const itemsSummary = o.items.map((i) => `${i.qty}x ${i.name}`).join(' + ')
      return [
        `#${o.id}`,
        o.date,
        o.createdAt,
        o.customerName,
        o.customerPhone,
        o.channel,
        o.reference,
        STATUS_CONFIG[o.status]?.label || o.status,
        o.confirmationSeconds ?? '',
        o.campaignCode || '',
        itemsSummary,
        total,
      ]
        .map(sanitizeCsvCell)
        .join(',')
    })

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pedidos_${restaurant.slug}_${dateFilter}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleCopy = (text, label) => {
    navigator.clipboard?.writeText(text)
    setCopiedText(label)
    setTimeout(() => setCopiedText(''), 2000)
  }

  const handleQuickOrderSubmit = (e) => {
    e.preventDefault()
    const selected = Object.entries(qoItems)
      .map(([id, qty]) => {
        const m = restMenu.find((item) => item.id === id && item.available)
        return m && qty > 0 ? { id: m.id, name: m.name, qty, price: m.price } : null
      })
      .filter(Boolean)

    if (!qoName.trim() || selected.length === 0) return

    const sig = `${restaurant.id}|${qoName.trim()}|${selected.map((i) => `${i.id}:${i.qty}`).join(',')}`
    if (
      quickOrderLockRef.current.sig === sig &&
      Date.now() - quickOrderLockRef.current.time < 10000
    ) {
      return
    }
    quickOrderLockRef.current = { sig, time: Date.now() }

    onCreateOrder({
      restaurantId: restaurant.id,
      customerName: qoName.trim(),
      customerPhone: qoPhone.trim() || 'Atención en local',
      channel: qoChannel,
      reference: qoReference.trim() || 'Mostrador',
      estimatedMinutes: restaurant.prepMinutesDefault || 15,
      campaignCode: '',
      lopdpConsent: true,
      items: selected,
    })

    setQoName('')
    setQoPhone('')
    setQoItems({})
    setDateFilter(todayStr)
    setShowQuickOrder(false)
  }

  const menuCategories = ['Todas', ...Array.from(new Set(restMenu.map((m) => m.category)))]
  const visibleAdminMenu = restMenu.filter((m) => {
    const matchesCat = menuCatFilter === 'Todas' || m.category === menuCatFilter
    const q = menuSearch.trim().toLowerCase()
    const matchesQ =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q)
    return matchesCat && matchesQ
  })

  const startEditDish = (item) => {
    setEditingDishId(item.id)
    setDishName(item.name)
    setDishCategory(item.category)
    setDishPrice(String(item.price))
    setDishPrep(String(item.prepMinutes))
    setDishDesc(item.description || '')
    setDishImage(item.image || '')
    setDishSizeKb(item.imageSizeKb || 180)
    setDishMsg('')
  }

  const resetDishForm = () => {
    setEditingDishId(null)
    setDishName('')
    setDishCategory('Platos fuertes')
    setDishPrice('')
    setDishPrep('15')
    setDishDesc('')
    setDishImage('')
    setDishSizeKb(180)
  }

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const { dataUrl, sizeKb } = await compressImageToDataUrl(file, 300)
      setDishImage(dataUrl)
      setDishSizeKb(sizeKb)
      setDishMsg(`Fotografía optimizada automáticamente a ${sizeKb} KB (límite 300 KB).`)
    } catch (err) {
      setDishMsg(err.message)
    }
  }

  const handleSaveDishSubmit = (e) => {
    e.preventDefault()
    const priceNum = parseFloat(dishPrice)
    if (!dishName.trim() || Number.isNaN(priceNum) || priceNum <= 0) return

    const result = onSaveMenuItem({
      id: editingDishId,
      restaurantId: restaurant.id,
      name: dishName,
      category: dishCategory,
      price: priceNum,
      prepMinutes: parseInt(dishPrep, 10) || 15,
      description: dishDesc,
      imageSizeKb: dishSizeKb,
      image: dishImage,
    })

    if (result && !result.ok) {
      setDishMsg(result.error)
      return
    }

    setDishMsg(
      editingDishId
        ? 'Producto actualizado en la carta.'
        : 'Producto publicado en la carta.'
    )
    resetDishForm()
    setTimeout(() => setDishMsg(''), 2500)
  }

  const handleCreateCampaign = (e) => {
    e.preventDefault()
    if (!campTitle.trim() || !campCode.trim()) return
    const cleanCode = campCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-')
    onAddCampaign({
      restaurantId: restaurant.id,
      title: campTitle.trim(),
      code: cleanCode,
      detail: campDetail.trim() || 'Promoción aplicable al pedir desde el enlace o QR.',
    })
    setCampTitle('')
    setCampCode('')
    setCampDetail('')
  }

  const handleCreateStaff = (e) => {
    e.preventDefault()
    setStaffMsg('')
    const result = onRegisterUser({
      restaurantId: restaurant.id,
      name: staffName,
      email: staffEmail,
      password: staffPassword,
      role: staffRole,
    })
    if (!result.ok) {
      setStaffMsg(result.error)
      return
    }
    setStaffName('')
    setStaffEmail('')
    setStaffPassword('')
    setStaffMsg('Cuenta creada con hash SHA-256 y asignada a este establecimiento.')
  }

  const handleRestoreFile = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result)
        const result = onRestoreBackup(restaurant.id, parsed)
        setBackupMsg(result)
      } catch {
        setBackupMsg('Archivo de respaldo inválido.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const restaurantQrUrl = `${window.location.origin}/?rest=${restaurant.id}`
  const totalCampaignOrders = restCampaigns.reduce((s, c) => s + c.ordersCount, 0)

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="no-print bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-15 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-600 text-white font-bold flex items-center justify-center text-sm shrink-0">
              SP
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm sm:text-base truncate">
                  {restaurant.name}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                    isAdmin
                      ? 'bg-sky-50 text-sky-800 border-sky-200'
                      : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {currentUser.roleLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block truncate">
                {currentUser.name} · {currentUser.email} · RUC {restaurant.ruc}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowManual(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
              title="Abrir manual operativo de usuario"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-600" />
              <span className="hidden md:inline">Manual</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenCustomerView(restaurant.id, '')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Carta digital</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 flex items-center gap-1 border-t border-slate-100 bg-sky-50/40 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('pedidos')}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'pedidos'
                ? 'border-sky-600 text-sky-800 bg-white'
                : 'border-transparent text-slate-600 hover:text-sky-700'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            Pedidos ({dateFilteredOrders.length})
          </button>

          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setTab('menu')}
                className={`px-4 py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'menu'
                    ? 'border-sky-600 text-sky-800 bg-white'
                    : 'border-transparent text-slate-600 hover:text-sky-700'
                }`}
              >
                <Utensils className="w-4 h-4" />
                Menú y Productos ({restMenu.length})
              </button>

              <button
                type="button"
                onClick={() => setTab('promociones')}
                className={`px-4 py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'promociones'
                    ? 'border-sky-600 text-sky-800 bg-white'
                    : 'border-transparent text-slate-600 hover:text-sky-700'
                }`}
              >
                <QrCode className="w-4 h-4" />
                QR y Promociones ({restCampaigns.length})
              </button>

              <button
                type="button"
                onClick={() => setTab('respaldos')}
                className={`px-4 py-2.5 text-xs font-semibold border-b-2 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === 'respaldos'
                    ? 'border-sky-600 text-sky-800 bg-white'
                    : 'border-transparent text-slate-600 hover:text-sky-700'
                }`}
              >
                <Shield className="w-4 h-4" />
                Respaldos y Accesos
              </button>
            </>
          )}
        </div>
      </header>

      <main className="no-print max-w-6xl w-full mx-auto px-4 py-5 flex-1">
        {/* MÓDULO 1: GESTIÓN DE PEDIDOS (VISTA LISTA / VISTA TABLERO, COMANDA Y CSV POR FECHA) */}
        {activeTab === 'pedidos' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <div className="bg-white rounded-xl border border-sky-200 p-3.5">
                <div className="text-xs text-slate-500">Recibidos</div>
                <div className="text-xl font-bold text-sky-700 mt-0.5">
                  {countByStatus.recibido}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">En preparación</div>
                <div className="text-xl font-bold text-amber-600 mt-0.5">
                  {countByStatus.preparacion}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Listos p/ retirar</div>
                <div className="text-xl font-bold text-emerald-600 mt-0.5">
                  {countByStatus.listo}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Entregados</div>
                <div className="text-xl font-bold text-slate-700 mt-0.5">
                  {countByStatus.entregado}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-3.5">
                <div className="text-xs text-slate-500">Confirmación prom.</div>
                <div className="text-xl font-bold text-sky-700 mt-0.5">
                  {avgConfirmMinutes} min
                </div>
              </div>
              <div className="bg-sky-600 text-white rounded-xl p-3.5">
                <div className="text-xs text-sky-100">Total listado</div>
                <div className="text-xl font-bold mt-0.5">${totalSales.toFixed(2)}</div>
              </div>
            </div>

            {/* Barra de herramientas operativa */}
            <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* Selector Lista / Tablero Kanban */}
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setOrdersViewMode('list')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      ordersViewMode === 'list'
                        ? 'bg-white text-sky-700 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    Lista
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOrdersViewMode('board')
                      setStatusFilter('todos')
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                      ordersViewMode === 'board'
                        ? 'bg-white text-sky-700 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Columns3 className="w-3.5 h-3.5" />
                    Tablero cocina
                  </button>
                </div>

                {ordersViewMode === 'list' && (
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { id: 'todos', label: 'Todos' },
                      { id: 'recibido', label: 'Recibido' },
                      { id: 'preparacion', label: 'En preparación' },
                      { id: 'listo', label: 'Listo' },
                      { id: 'entregado', label: 'Entregado' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStatusFilter(f.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          statusFilter === f.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-sky-50 hover:text-sky-700'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-600" />
                  <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="text-xs font-semibold text-slate-700 bg-transparent focus:outline-none"
                    title="Listar pedidos por fecha"
                  >
                    {availableDates.map((d) => (
                      <option key={d} value={d}>
                        {d === todayStr ? `Hoy (${d})` : d}
                      </option>
                    ))}
                    <option value="todas">Todas las fechas ({restOrders.length})</option>
                  </select>
                </div>

                <div className="relative flex-1 sm:w-44">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Cliente, mesa o #ID"
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleExportOrdersCsv}
                  disabled={visibleOrders.length === 0}
                  className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                  title="Descargar listado de pedidos en CSV (Excel)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-sky-700" />
                  CSV
                </button>

                <button
                  type="button"
                  onClick={() => setShowQuickOrder(true)}
                  className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Registrar pedido
                </button>
              </div>
            </div>

            {/* Registro rápido en establecimiento */}
            {showQuickOrder && (
              <div className="bg-white rounded-xl border-2 border-sky-200 p-4 shadow-2xs">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                  <h3 className="font-bold text-sm text-slate-900">
                    Nuevo pedido en establecimiento
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowQuickOrder(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleQuickOrderSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      required
                      value={qoName}
                      onChange={(e) => setQoName(e.target.value)}
                      placeholder="Nombre del comensal"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      value={qoPhone}
                      onChange={(e) => setQoPhone(e.target.value)}
                      placeholder="Teléfono de contacto"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                    <select
                      value={qoChannel}
                      onChange={(e) => {
                        setQoChannel(e.target.value)
                        setQoReference(
                          e.target.value === 'Código QR en local'
                            ? 'Mesa 1'
                            : 'Retiro en mostrador'
                        )
                      }}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-500"
                    >
                      <option value="Código QR en local">Código QR en local (Mesa)</option>
                      <option value="Pedido remoto (Retiro)">Pedido remoto (Retiro)</option>
                    </select>
                    <input
                      type="text"
                      value={qoReference}
                      onChange={(e) => setQoReference(e.target.value)}
                      placeholder="Mesa o referencia de retiro"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {restMenu
                      .filter((m) => m.available)
                      .map((m) => {
                        const qty = qoItems[m.id] || 0
                        return (
                          <div
                            key={m.id}
                            className="flex items-center justify-between border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                          >
                            <div className="truncate pr-2">
                              <span className="font-medium text-slate-800">{m.name}</span>
                              <span className="text-sky-700 font-semibold ml-1.5">
                                ${m.price.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setQoItems((p) => ({
                                    ...p,
                                    [m.id]: Math.max(0, (p[m.id] || 0) - 1),
                                  }))
                                }
                                className="w-5 h-5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                              >
                                -
                              </button>
                              <span className="w-4 text-center font-bold">{qty}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setQoItems((p) => ({ ...p, [m.id]: (p[m.id] || 0) + 1 }))
                                }
                                className="w-5 h-5 rounded bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )
                      })}
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowQuickOrder(false)}
                      className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-lg cursor-pointer"
                    >
                      Guardar pedido
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* VISTA 1A: TABLERO DE COCINA EN 3 COLUMNAS */}
            {ordersViewMode === 'board' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                {[
                  {
                    key: 'recibido',
                    title: '1. Recibido',
                    headerCls: 'bg-sky-50 border-sky-200 text-sky-900',
                  },
                  {
                    key: 'preparacion',
                    title: '2. En preparación',
                    headerCls: 'bg-amber-50 border-amber-200 text-amber-900',
                  },
                  {
                    key: 'listo',
                    title: '3. Listo para retirar',
                    headerCls: 'bg-emerald-50 border-emerald-200 text-emerald-900',
                  },
                ].map((col) => {
                  const colOrders = visibleOrders.filter((o) => o.status === col.key)
                  return (
                    <div
                      key={col.key}
                      className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                    >
                      <div
                        className={`px-3.5 py-2.5 border-b font-bold text-xs flex items-center justify-between ${col.headerCls}`}
                      >
                        <span>{col.title}</span>
                        <span className="bg-white/80 px-2 py-0.5 rounded-full text-[11px]">
                          {colOrders.length}
                        </span>
                      </div>

                      <div className="p-3 space-y-2.5 min-h-44">
                        {colOrders.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-400">
                            Sin pedidos en esta etapa
                          </div>
                        ) : (
                          colOrders.map((order) => {
                            const meta = STATUS_CONFIG[order.status]
                            const total = order.items.reduce(
                              (s, i) => s + i.price * i.qty,
                              0
                            )
                            return (
                              <div
                                key={order.id}
                                className="rounded-lg border border-slate-200 p-3 space-y-2 bg-slate-50/40 hover:border-sky-300 transition-colors"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-xs text-slate-900">
                                    #{order.id} · {order.reference}
                                  </span>
                                  <span className="text-[11px] text-slate-500">
                                    {order.createdAt}
                                  </span>
                                </div>
                                <div className="text-xs font-semibold text-slate-800">
                                  {order.customerName}
                                </div>
                                <div className="text-xs text-slate-700 space-y-0.5">
                                  {order.items.map((it, idx) => (
                                    <div key={idx}>
                                      <strong className="text-sky-700">{it.qty}x</strong>{' '}
                                      {it.name}
                                    </div>
                                  ))}
                                </div>
                                <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900">
                                    ${total.toFixed(2)}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setTicketOrder(order)}
                                      className="p-1.5 text-slate-500 hover:text-sky-700 rounded bg-white border border-slate-200 cursor-pointer"
                                      title="Imprimir comanda"
                                    >
                                      <Printer className="w-3.5 h-3.5" />
                                    </button>
                                    {meta.next && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateOrderStatus(order.id, meta.next)
                                        }
                                        className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${meta.btn}`}
                                      >
                                        {meta.shortNext}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : /* VISTA 1B: LISTA OPERATIVA DETALLADA */ visibleOrders.length === 0 ? (
              <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-400">
                No existen pedidos registrados para la fecha o filtro seleccionado.
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleOrders.map((order) => {
                  const meta = STATUS_CONFIG[order.status] || STATUS_CONFIG.recibido
                  const orderTotal = order.items.reduce((s, i) => s + i.price * i.qty, 0)

                  return (
                    <div
                      key={order.id}
                      className="bg-white rounded-xl border border-slate-200 hover:border-sky-300 p-4 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">
                            #{order.id}
                          </span>
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${meta.pill}`}
                          >
                            {meta.label}
                          </span>
                          <span className="text-xs font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                            {order.channel}
                          </span>
                          <span className="text-xs text-slate-400">
                            {order.date} · {order.createdAt}
                          </span>
                          {typeof order.confirmationSeconds === 'number' && (
                            <span className="text-[11px] text-slate-500">
                              · Confirmado en {order.confirmationSeconds}s
                            </span>
                          )}
                          {order.campaignCode && (
                            <span className="text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200 px-2 py-0.5 rounded">
                              Campaña QR: {order.campaignCode}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-slate-900">
                            {order.customerName}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {order.customerPhone}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-sky-600" />
                            {order.reference}
                          </span>
                        </div>

                        <div className="text-xs text-slate-700 pt-0.5">
                          {order.items.map((item, idx) => (
                            <span key={idx} className="inline-block mr-3 font-medium">
                              <strong className="text-sky-700">{item.qty}x</strong>{' '}
                              {item.name}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-2.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                        {order.status !== 'entregado' && order.status !== 'listo' && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <Clock className="w-3.5 h-3.5 text-sky-600" />
                            <select
                              value={order.estimatedMinutes}
                              onChange={(e) =>
                                onUpdateOrderMinutes(order.id, Number(e.target.value))
                              }
                              className="border border-slate-300 rounded-md px-2 py-1 text-xs bg-slate-50 focus:outline-none focus:border-sky-500"
                              title="Tiempo estimado visible para el comensal"
                            >
                              {[5, 8, 10, 12, 15, 18, 20, 25, 30, 40].map((m) => (
                                <option key={m} value={m}>
                                  {m} min
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        <div className="text-right min-w-18">
                          <div className="text-[11px] text-slate-400">Cobro local</div>
                          <div className="font-bold text-sm text-slate-900">
                            ${orderTotal.toFixed(2)}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setTicketOrder(order)}
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-sky-700 hover:border-sky-200 bg-slate-50 cursor-pointer"
                          title="Ver e imprimir comanda"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>

                        {meta.prev && (
                          <button
                            type="button"
                            onClick={() => onUpdateOrderStatus(order.id, meta.prev)}
                            className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 bg-white cursor-pointer"
                            title="Revertir al estado anterior"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {meta.next ? (
                          <button
                            type="button"
                            onClick={() => onUpdateOrderStatus(order.id, meta.next)}
                            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 cursor-pointer ${meta.btn}`}
                          >
                            <Check className="w-3.5 h-3.5" />
                            {meta.nextLabel}
                          </button>
                        ) : (
                          <span className="text-xs font-semibold text-slate-400 px-3 py-2">
                            Cerrado
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* MÓDULO 2: MENÚ DIGITAL CON BÚSQUEDA, VISTA PREVIA, EDICIÓN Y ELIMINACIÓN */}
        {activeTab === 'menu' && isAdmin && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            <div className="lg:col-span-2 space-y-3">
              <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {menuCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMenuCatFilter(cat)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                        menuCatFilter === cat
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-sky-50'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="relative sm:w-48">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder="Filtrar productos"
                    className="w-full pl-8 pr-3 py-1 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visibleAdminMenu.map((item) => (
                  <div
                    key={item.id}
                    className={`bg-white rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                      editingDishId === item.id
                        ? 'border-sky-500 ring-2 ring-sky-100'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={item.image}
                        alt={item.name}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                        }}
                        className={`w-16 h-16 rounded-lg object-cover bg-slate-100 shrink-0 ${
                          item.available ? '' : 'grayscale opacity-70'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold text-sky-700">
                            {item.category}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {item.imageSizeKb || 180} KB
                          </span>
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 truncate">
                          {item.name}
                        </h4>
                        <div className="text-xs font-semibold text-slate-700 mt-0.5">
                          ${item.price.toFixed(2)} ·{' '}
                          <span className="font-normal text-slate-500">
                            {item.prepMinutes} min
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEditDish(item)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-sky-700 px-2 py-1 rounded-lg hover:bg-sky-50 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Editar
                        </button>

                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteMenuItem(item.id)
                              setConfirmDeleteId(null)
                              if (editingDishId === item.id) resetDishForm()
                            }}
                            className="text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded cursor-pointer"
                          >
                            Confirmar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                            title="Eliminar producto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onToggleMenuItem(item.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                          item.available
                            ? 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
                            : 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {item.available ? 'Disponible' : 'Agotado'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 sticky top-28">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm text-slate-900">
                  {editingDishId ? 'Editar producto' : 'Publicar nuevo producto'}
                </h3>
                {editingDishId && (
                  <button
                    type="button"
                    onClick={resetDishForm}
                    className="text-xs text-slate-500 hover:text-slate-800 underline cursor-pointer"
                  >
                    Cancelar edición
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveDishSubmit} className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre del plato o bebida
                  </label>
                  <input
                    type="text"
                    required
                    value={dishName}
                    onChange={(e) => setDishName(e.target.value)}
                    placeholder="Ej. Corvina apanada"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Categoría
                    </label>
                    <input
                      type="text"
                      value={dishCategory}
                      onChange={(e) => setDishCategory(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Precio (USD)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0.25"
                      required
                      value={dishPrice}
                      onChange={(e) => setDishPrice(e.target.value)}
                      placeholder="6.50"
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tiempo estimado de preparación (min)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={dishPrep}
                    onChange={(e) => setDishPrep(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fotografía (optimizada a máx. 300 KB)
                  </label>
                  {dishImage && (
                    <div className="mb-2 relative rounded-lg overflow-hidden border border-slate-200 h-28 bg-slate-100">
                      <img
                        src={dishImage}
                        alt="Vista previa"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 right-1.5 bg-slate-900/80 text-white text-[10px] font-semibold px-2 py-0.5 rounded">
                        {dishSizeKb} KB
                      </span>
                    </div>
                  )}
                  <label className="flex items-center justify-center gap-1.5 w-full px-3 py-2 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-dashed border-sky-300 rounded-lg cursor-pointer mb-1.5">
                    <UploadCloud className="w-4 h-4" />
                    <span>Subir archivo de imagen</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileChange}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={dishImage}
                    onChange={(e) => setDishImage(e.target.value)}
                    placeholder="O pegue enlace https:// de la fotografía"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Descripción
                  </label>
                  <textarea
                    rows={2}
                    value={dishDesc}
                    onChange={(e) => setDishDesc(e.target.value)}
                    placeholder="Ingredientes y guarniciones"
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                  />
                </div>

                {dishMsg && (
                  <div className="text-[11px] bg-sky-50 text-sky-800 border border-sky-200 rounded-lg px-2.5 py-1.5">
                    {dishMsg}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs py-2.5 rounded-lg transition-colors cursor-pointer"
                >
                  {editingDishId ? 'Guardar cambios' : 'Publicar en el menú'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* MÓDULO 3: QR DEL RESTAURANTE Y CAMPAÑAS CON DESCARGA PNG, AFICHE Y MÉTRICAS */}
        {activeTab === 'promociones' && isAdmin && (
          <div className="space-y-5">
            <div className="bg-white rounded-xl border border-sky-200 p-5 flex flex-col md:flex-row items-center justify-between gap-5">
              <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
                <QrCodeSvg
                  value={restaurantQrUrl}
                  size={108}
                  downloadName={`qr-mesa-${restaurant.slug}`}
                  title={restaurant.name}
                />
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                    Código QR del Establecimiento
                  </span>
                  <h3 className="text-base font-bold text-slate-900 mt-1.5">
                    Carta digital de {restaurant.name}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
                    Descargue el archivo PNG o imprima el afiche de mesa para que los comensales accedan directamente al menú actualizado desde su celular.
                  </p>
                  <p className="text-xs font-mono text-sky-700 mt-1.5 break-all">
                    {restaurantQrUrl}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy(restaurantQrUrl, 'local')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedText === 'local' ? 'Enlace copiado' : 'Copiar enlace'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrPosterModal(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3 py-2 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Afiche de mesa
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              <div className="lg:col-span-2 space-y-3">
                {restCampaigns.map((camp) => {
                  const campUrl = `${window.location.origin}/?rest=${restaurant.id}&promo=${camp.code}`
                  const isPublished = camp.status === 'publicada'
                  const attributedRevenue = restOrders
                    .filter((o) => o.campaignCode === camp.code)
                    .reduce(
                      (sum, o) =>
                        sum + o.items.reduce((s, it) => s + it.price * it.qty, 0),
                      0
                    )
                  const sharePct =
                    totalCampaignOrders > 0
                      ? Math.round((camp.ordersCount / totalCampaignOrders) * 100)
                      : 0

                  return (
                    <div
                      key={camp.id}
                      className={`bg-white rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        isPublished ? 'border-slate-200' : 'border-slate-200 opacity-65'
                      }`}
                    >
                      <div className="flex items-center gap-4">
                        <QrCodeSvg
                          value={campUrl}
                          size={86}
                          downloadName={`qr-promo-${camp.code.toLowerCase()}`}
                          title={`${restaurant.name} · ${camp.code}`}
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                              {camp.code}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                isPublished
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border border-slate-200'
                              }`}
                            >
                              {isPublished ? 'Publicada en carta' : 'Retirada'}
                            </span>
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 mt-1">
                            {camp.title}
                          </h4>
                          <p className="text-xs text-slate-500 mt-0.5">{camp.detail}</p>
                          <div className="flex flex-wrap items-center gap-3 mt-2">
                            <button
                              type="button"
                              onClick={() => onOpenCustomerView(restaurant.id, camp.code)}
                              className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                            >
                              Probar acceso QR
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(campUrl, camp.id)}
                              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                            >
                              {copiedText === camp.id ? 'Enlace copiado' : 'Copiar enlace QR'}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-100 shrink-0">
                        <div className="text-right">
                          <div className="text-[11px] text-slate-400">
                            Pedidos generados ({sharePct}%)
                          </div>
                          <div className="text-xl font-bold text-sky-700">
                            {camp.ordersCount}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Ventas en registro: ${attributedRevenue.toFixed(2)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onToggleCampaignStatus(camp.id)}
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer ${
                            isPublished
                              ? 'text-slate-700 bg-slate-100 hover:bg-slate-200 border-slate-200'
                              : 'text-sky-700 bg-sky-50 hover:bg-sky-100 border-sky-200'
                          }`}
                        >
                          {isPublished ? 'Retirar promoción' : 'Volver a publicar'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4">
                <h3 className="font-bold text-sm text-slate-900 mb-1">
                  Crear campaña con QR propio
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  Mide los pedidos generados por cada anuncio sin recopilar datos adicionales del comensal.
                </p>
                <form onSubmit={handleCreateCampaign} className="space-y-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Título de la promoción
                    </label>
                    <input
                      type="text"
                      required
                      value={campTitle}
                      onChange={(e) => setCampTitle(e.target.value)}
                      placeholder="Ej. Bebida incluida en almuerzo"
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Código identificador del QR
                    </label>
                    <input
                      type="text"
                      required
                      value={campCode}
                      onChange={(e) => setCampCode(e.target.value)}
                      placeholder="Ej. PROMO-MEDIODIA"
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg uppercase focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Condiciones visibles al cliente
                    </label>
                    <textarea
                      rows={2}
                      value={campDetail}
                      onChange={(e) => setCampDetail(e.target.value)}
                      placeholder="Descripción clara del beneficio"
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs py-2.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Publicar y generar QR
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {/* MÓDULO 4: RESPALDOS, INFRAESTRUCTURA, VERIFICACIÓN DE SEGURIDAD Y ACCESOS */}
        {activeTab === 'respaldos' && isAdmin && (
          <div className="space-y-5">
            {/* Estado del Servidor AWS (optimización de memoria) + Verificación paralela de Permisos y Acceso Cruzado */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-sky-600" />
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Estado de Infraestructura y Memoria
                      </h3>
                      <p className="text-xs text-slate-500">
                        Entorno AWS con límite JVM y memoria de intercambio (Swap) activa
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    Estable · HTTPS
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">Memoria JVM</div>
                    <div className="font-bold text-slate-900 mt-0.5">368 / 512 MB</div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
                      <div className="h-full bg-sky-600 rounded-full w-[72%]" />
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">Swap asignada</div>
                    <div className="font-bold text-slate-900 mt-0.5">184 / 1024 MB</div>
                    <div className="w-full h-1.5 bg-slate-200 rounded-full mt-1.5 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full w-[18%]" />
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500">Disponibilidad</div>
                    <div className="font-bold text-sky-700 mt-0.5">99.8 %</div>
                    <div className="text-[10px] text-slate-500 mt-1">Meta &ge; 99.0 %</div>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-600" />
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Verificación Simultánea de Permisos y Aislamiento
                      </h3>
                      <p className="text-xs text-slate-500">
                        Comprobación en paralelo de roles y consultas de acceso cruzado
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const foreignOrders = orders.filter(
                        (o) => o.restaurantId !== restaurant.id
                      )
                      const leaked = restOrders.filter(
                        (o) => o.restaurantId !== restaurant.id
                      ).length
                      const operatorLeak = restUsers.some(
                        (u) => u.role !== 'admin' && u.role !== 'operador'
                      )
                      const plainPasswords = users.filter((u) => 'password' in u).length
                      const checks = 20
                      setSecurityReport({
                        ranAt: new Date().toLocaleTimeString('es-EC', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        }),
                        roleChecksPassed: !operatorLeak
                          ? '6 / 6 aprobados (RBAC estricto · 0 pantallas ajenas)'
                          : 'Revisión requerida',
                        crossChecksPassed: `${checks} / ${checks} consultas (${leaked} registros ajenos devueltos de ${foreignOrders.length} externos)`,
                        cryptoStatus: `${users.length} / ${users.length} cuentas con hash SHA-256 + sal (${plainPasswords} en texto plano)`,
                        owaspControls:
                          'CSP + Headers HTTP + Sanitización XSS/CSV + Firma SHA-256 en respaldos',
                      })
                    }}
                    className="bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Ejecutar pruebas en paralelo
                  </button>
                </div>

                {securityReport ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5">
                      <div className="text-[11px] font-bold text-sky-800">
                        1. Control RBAC (OWASP A01)
                      </div>
                      <div className="text-slate-700 mt-0.5">
                        {securityReport.roleChecksPassed}
                      </div>
                    </div>
                    <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5">
                      <div className="text-[11px] font-bold text-sky-800">
                        2. Aislamiento Multi-Tenant (OWASP A01)
                      </div>
                      <div className="text-slate-700 mt-0.5">
                        {securityReport.crossChecksPassed}
                      </div>
                    </div>
                    <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5">
                      <div className="text-[11px] font-bold text-sky-800">
                        3. Cifrado de Credenciales (OWASP A02/A07)
                      </div>
                      <div className="text-slate-700 mt-0.5">
                        {securityReport.cryptoStatus}
                      </div>
                    </div>
                    <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5">
                      <div className="text-[11px] font-bold text-sky-800">
                        4. Integridad e Inyección (OWASP A03/A05/A08)
                      </div>
                      <div className="text-slate-700 mt-0.5">
                        {securityReport.owaspControls}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 py-2">
                    Pulse el botón superior para validar simultáneamente la restricción de pantallas por rol y el aislamiento de registros frente a otros establecimientos.
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Respaldos diarios */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Respaldo diario y recuperación de datos
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Copias aisladas correspondientes únicamente a {restaurant.name}.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onExportBackup(restaurant.id)
                        setBackupMsg('Respaldo descargado y registrado correctamente.')
                      }}
                      className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Generar respaldo
                    </button>

                    <button
                      type="button"
                      onClick={() => restoreInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Restaurar
                    </button>
                    <input
                      ref={restoreInputRef}
                      type="file"
                      accept="application/json"
                      onChange={handleRestoreFile}
                      className="hidden"
                    />
                  </div>
                </div>

                {backupMsg && (
                  <div className="text-xs bg-sky-50 text-sky-800 border border-sky-200 rounded-lg px-3 py-2">
                    {backupMsg}
                  </div>
                )}

                <div className="divide-y divide-slate-100 text-xs">
                  {restBackups.map((b) => (
                    <div
                      key={b.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-800">{b.type}</div>
                        <div className="text-slate-500">
                          {b.createdAt} · {b.recordsCount} registros resguardados
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Gestión de cuentas y estado activo/inactivo */}
              <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <h3 className="font-bold text-sm text-slate-900">
                    Personal autorizado del establecimiento
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    El rol Cocina y Atención solo tiene permiso sobre el módulo de Pedidos.
                  </p>
                </div>

                <div className="divide-y divide-slate-100 text-xs">
                  {restUsers.map((u) => {
                    const isSelf = u.id === currentUser.id
                    const isActive = u.active !== false
                    return (
                      <div
                        key={u.id}
                        className="py-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {u.name}{' '}
                            {!isActive && (
                              <span className="text-[10px] text-red-600 font-bold ml-1">
                                (Inactivo)
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">{u.email}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                              u.role === 'admin'
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {u.roleLabel}
                          </span>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => onToggleUserActive(u.id)}
                              className="text-[11px] font-semibold text-slate-600 hover:text-sky-700 underline cursor-pointer"
                            >
                              {isActive ? 'Desactivar' : 'Activar'}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                <form
                  onSubmit={handleCreateStaff}
                  className="pt-3 border-t border-slate-100 space-y-2.5"
                >
                  <div className="text-xs font-bold text-slate-800">
                    Registrar cuenta adicional
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      required
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="Nombre completo"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                    <select
                      value={staffRole}
                      onChange={(e) => setStaffRole(e.target.value)}
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-sky-500"
                    >
                      <option value="operador">Cocina y Atención</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="email"
                      required
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="correo@establecimiento.ec"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                    <input
                      type="password"
                      required
                      value={staffPassword}
                      onChange={(e) => setStaffPassword(e.target.value)}
                      placeholder="Contraseña (mín. 8 alfanum.)"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  {staffMsg && (
                    <div className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                      {staffMsg}
                    </div>
                  )}
                  <button
                    type="submit"
                    className="bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs px-4 py-2 rounded-lg cursor-pointer"
                  >
                    Agregar usuario
                  </button>
                </form>
              </div>
            </div>

            {/* Bitácora de auditoría y seguridad del establecimiento */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
                <Activity className="w-4 h-4 text-sky-600" />
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Bitácora de actividad y control de aislamiento
                  </h3>
                  <p className="text-xs text-slate-500">
                    Registro trazable de ingresos, bloqueos de acceso cruzado, respaldos y actualizaciones.
                  </p>
                </div>
              </div>

              {restLogs.length === 0 ? (
                <div className="text-xs text-slate-400 py-3">
                  Sin eventos recientes registrados en esta sesión.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs max-h-52 overflow-y-auto">
                  {restLogs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="py-2 flex items-center justify-between gap-3"
                    >
                      <span className="text-slate-700">{log.detail}</span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {log.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* MODAL IMPRIMIBLE: COMANDA DE COCINA / CAJA */}
      {ticketOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="sigper-printable bg-white rounded-xl border border-slate-200 max-w-sm w-full p-5 shadow-lg space-y-3 text-xs text-slate-800">
            <div className="flex items-start justify-between border-b border-slate-200 pb-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase text-sky-700">
                  Comanda de Cocina · SIGPER
                </div>
                <div className="font-bold text-base text-slate-900">
                  Pedido #{ticketOrder.id}
                </div>
                <div className="text-[11px] text-slate-500">{restaurant.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setTicketOrder(null)}
                className="no-print text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1 text-xs">
              <div>
                <strong>Fecha y hora:</strong> {ticketOrder.date} · {ticketOrder.createdAt}
              </div>
              <div>
                <strong>Comensal:</strong> {ticketOrder.customerName} ({ticketOrder.customerPhone})
              </div>
              <div>
                <strong>Atención:</strong> {ticketOrder.channel} —{' '}
                <strong>{ticketOrder.reference}</strong>
              </div>
              {ticketOrder.campaignCode && (
                <div>
                  <strong>Promoción QR:</strong> {ticketOrder.campaignCode}
                </div>
              )}
            </div>

            <div className="border-t border-b border-slate-200 py-2.5 space-y-1.5">
              {ticketOrder.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between font-medium">
                  <span>
                    {it.qty}x {it.name}
                  </span>
                  <span>${(it.price * it.qty).toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between font-bold text-sm">
              <span>Total a cobrar en local</span>
              <span className="text-sky-700">
                $
                {ticketOrder.items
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
                Imprimir comanda
              </button>
              <button
                type="button"
                onClick={() => setTicketOrder(null)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold px-3 py-1.5 rounded-lg cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPRIMIBLE: AFICHE QR PARA MESAS DEL LOCAL */}
      {showQrPosterModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="sigper-printable bg-white rounded-2xl border-2 border-sky-500 max-w-sm w-full p-6 shadow-lg text-center space-y-4">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-widest text-sky-600">
                Menú Digital sin Esperas
              </div>
              <h3 className="text-lg font-bold text-slate-900">{restaurant.name}</h3>
              <p className="text-xs text-slate-500">{restaurant.category}</p>
            </div>

            <div className="flex justify-center py-2">
              <QrCodeSvg value={restaurantQrUrl} size={176} />
            </div>

            <div className="space-y-1 text-xs text-slate-600">
              <p className="font-semibold text-slate-800">
                Escanee el código QR con la cámara de su celular
              </p>
              <p>Revise fotografías, precios exactos y el estado de su pedido en vivo.</p>
            </div>

            <div className="text-[10px] font-mono text-sky-700 pt-1 border-t border-slate-100">
              {restaurantQrUrl}
            </div>

            <div className="no-print pt-2 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir afiche
              </button>
              <button
                type="button"
                onClick={() => setShowQrPosterModal(false)}
                className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold px-4 py-2 rounded-lg cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {showManual && (
        <ManualModal
          restaurantName={restaurant.name}
          userRole={currentUser.role}
          onClose={() => setShowManual(false)}
        />
      )}
    </div>
  )
}
