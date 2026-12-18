import React, { useState } from 'react'
import {
  Store,
  Lock,
  Mail,
  UserCheck,
  UserPlus,
  ShoppingBag,
  ArrowRight,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react'

const PRESET_PASSWORDS = {
  admin: 'Sigper2026',
  operador: 'Cocina2026',
}

export default function LoginView({
  restaurants,
  users,
  onAuthenticate,
  onRegisterUser,
  onOpenCustomerMenu,
}) {
  const [mode, setMode] = useState('login')
  const [selectedRestId, setSelectedRestId] = useState(restaurants[0].id)
  const [selectedRolePreset, setSelectedRolePreset] = useState('admin')
  const [showPassword, setShowPassword] = useState(false)

  const defaultUser =
    users.find(
      (u) => u.restaurantId === restaurants[0].id && u.role === 'admin' && u.active !== false
    ) || users[0]

  const [email, setEmail] = useState(defaultUser.email)
  const [password, setPassword] = useState(PRESET_PASSWORDS.admin)
  const [error, setError] = useState('')
  const [infoMsg, setInfoMsg] = useState('')

  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [regRole, setRegRole] = useState('operador')

  const syncPresetCredentials = (restId, roleKey) => {
    const match = users.find(
      (u) => u.restaurantId === restId && u.role === roleKey && u.active !== false
    )
    if (match) {
      setEmail(match.email)
      setPassword(PRESET_PASSWORDS[roleKey] || '')
    }
    setError('')
    setInfoMsg('')
  }

  const handleRestaurantChange = (e) => {
    const id = e.target.value
    setSelectedRestId(id)
    if (mode === 'login') {
      syncPresetCredentials(id, selectedRolePreset)
    } else {
      setError('')
    }
  }

  const handleRolePresetChange = (roleKey) => {
    setSelectedRolePreset(roleKey)
    syncPresetCredentials(selectedRestId, roleKey)
  }

  const handleLoginSubmit = (e) => {
    e.preventDefault()
    setError('')
    setInfoMsg('')

    const result = onAuthenticate({
      email,
      password,
      selectedRestId,
    })

    if (!result.ok) {
      setError(result.error)
    }
  }

  const handleRegisterSubmit = (e) => {
    e.preventDefault()
    setError('')
    setInfoMsg('')

    const result = onRegisterUser({
      restaurantId: selectedRestId,
      name: regName,
      email: regEmail,
      password: regPassword,
      role: regRole,
    })

    if (!result.ok) {
      setError(result.error)
      return
    }

    const enteredPass = regPassword
    setRegName('')
    setRegEmail('')
    setRegPassword('')
    setMode('login')
    setSelectedRolePreset(result.user.role)
    setEmail(result.user.email)
    setPassword(enteredPass)
    setInfoMsg('Usuario registrado con contraseña cifrada (SHA-256). Ya puede iniciar sesión.')
  }

  const selectedRest = restaurants.find((r) => r.id === selectedRestId) || restaurants[0]

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <header className="bg-white border-b border-sky-100">
        <div className="max-w-6xl mx-auto px-4 h-15 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-sky-600 text-white font-bold flex items-center justify-center text-sm tracking-tight">
              SP
            </div>
            <div>
              <span className="font-bold text-slate-900 tracking-tight">SIGPER</span>
              <span className="hidden sm:inline text-xs text-slate-500 ml-2 border-l border-slate-200 pl-2">
                Plataforma Multi-Tenant de Pedidos y Publicidad
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenCustomerMenu(selectedRestId)}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200 px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Abrir carta de {selectedRest.name}</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 py-8">
        <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="bg-sky-600 px-6 py-5 text-white">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-100">
              Portal de Establecimientos · Santo Domingo
            </div>
            <h1 className="text-lg font-bold mt-0.5">
              {mode === 'login' ? 'Ingreso al panel operativo' : 'Registro de personal'}
            </h1>
            <p className="text-xs text-sky-100 mt-0.5">
              {mode === 'login'
                ? 'Acceso autenticado con control por rol y separación por local.'
                : 'Cree una cuenta asignada a un establecimiento y rol específico.'}
            </p>
          </div>

          <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError('')
              }}
              className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'border-sky-600 text-sky-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError('')
                setInfoMsg('')
              }}
              className={`py-2.5 flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'border-sky-600 text-sky-700 bg-white'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Registrar usuario
            </button>
          </div>

          <div className="p-6">
            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Establecimiento
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-sky-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={selectedRestId}
                      onChange={handleRestaurantChange}
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                    >
                      {restaurants.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rol de acceso
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleRolePresetChange('admin')}
                      className={`py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        selectedRolePreset === 'admin'
                          ? 'bg-sky-50 border-sky-500 text-sky-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Administrador
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRolePresetChange('operador')}
                      className={`py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        selectedRolePreset === 'operador'
                          ? 'bg-sky-50 border-sky-500 text-sky-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Cocina y Atención
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="usuario@restaurante.ec"
                      className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-800 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-9 py-2 text-sm rounded-lg border border-slate-300 text-slate-800 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {infoMsg && (
                  <div className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2">
                    {infoMsg}
                  </div>
                )}

                {error && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm py-2.5 rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  Ingresar al sistema
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Establecimiento asignado
                  </label>
                  <select
                    value={selectedRestId}
                    onChange={handleRestaurantChange}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-sky-500"
                  >
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nombre y apellido
                    </label>
                    <input
                      type="text"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Ej. Paola Moreira"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-800 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Rol operativo
                    </label>
                    <select
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-sky-500"
                    >
                      <option value="operador">Cocina y Atención</option>
                      <option value="admin">Administrador</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo corporativo
                  </label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="personal@restaurante.ec"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contraseña segura (mín. 8 caracteres, letras y números)
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Alfanumérica"
                      className="w-full pl-3 pr-9 py-2 text-sm rounded-lg border border-slate-300 text-slate-800 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm py-2.5 rounded-lg transition-colors cursor-pointer"
                >
                  Crear cuenta de usuario
                </button>
              </form>
            )}

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-sky-600" />
                Cumplimiento LOPDP · Datos aislados
              </span>
              <button
                type="button"
                onClick={() => onOpenCustomerMenu(selectedRestId)}
                className="font-semibold text-sky-700 hover:text-sky-800 underline cursor-pointer"
              >
                Vista comensal
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-3.5 text-center text-xs text-slate-400 border-t border-slate-200/60 bg-white">
        SIGPER · Plataforma Web de Gestión de Pedidos y Menú QR · Santo Domingo, Ecuador
      </footer>
    </div>
  )
}
