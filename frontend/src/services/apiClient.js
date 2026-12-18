/**
 * Cliente HTTP REST preparado para la integración con el backend en Spring Boot.
 * Adjunta cabeceras de aislamiento multi-tenant (X-Tenant-ID) y token de sesión (Spring Security).
 */
const DEFAULT_API_BASE_URL =
  (typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_API_BASE_URL) ||
  'http://localhost:8080/api'

export async function apiRequest(
  endpoint,
  { method = 'GET', body = null, session = null, tenantId = '', timeoutMs = 6000 } = {}
) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  const headers = {
    Accept: 'application/json',
  }

  if (body !== null) {
    headers['Content-Type'] = 'application/json'
  }

  const effectiveTenant = tenantId || session?.restaurantId || ''
  if (effectiveTenant) {
    headers['X-Tenant-ID'] = effectiveTenant
  }

  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`
  }

  try {
    const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
    const response = await fetch(`${DEFAULT_API_BASE_URL}${cleanPath}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })

    const contentType = response.headers.get('content-type') || ''
    const payload = contentType.includes('application/json')
      ? await response.json()
      : null

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: payload?.message || `Error HTTP ${response.status}`,
      }
    }

    return { ok: true, status: response.status, data: payload }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      offline: true,
      error: err?.name === 'AbortError' ? 'Tiempo de espera agotado.' : 'Servicio backend no disponible.',
    }
  } finally {
    clearTimeout(timer)
  }
}

export const sigperApi = Object.freeze({
  login: (credentials) =>
    apiRequest('/auth/login', {
      method: 'POST',
      body: credentials,
      tenantId: credentials?.selectedRestId,
    }),
  getMenu: (restaurantId) =>
    apiRequest(`/restaurants/${encodeURIComponent(restaurantId)}/menu`, {
      tenantId: restaurantId,
    }),
  getOrders: (session, dateFilter = '') =>
    apiRequest(
      `/orders${dateFilter && dateFilter !== 'todas' ? `?date=${encodeURIComponent(dateFilter)}` : ''}`,
      { session }
    ),
  createOrder: (orderPayload) =>
    apiRequest('/orders', {
      method: 'POST',
      body: orderPayload,
      tenantId: orderPayload?.restaurantId,
    }),
  updateOrderStatus: (session, orderId, nextStatus) =>
    apiRequest(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: { status: nextStatus },
      session,
    }),
  getCampaigns: (restaurantId) =>
    apiRequest(`/restaurants/${encodeURIComponent(restaurantId)}/campaigns`, {
      tenantId: restaurantId,
    }),
})
