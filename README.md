# SIGPER — Plataforma Web Multi-Tenant de Pedidos y Publicidad

Plataforma web orientada a pequeños y medianos establecimientos gastronómicos de Santo Domingo de los Tsáchilas para centralizar la recepción de pedidos remotos y en mesa mediante código QR, administrar el menú digital con fotografías y precios, y medir los pedidos generados por campañas promocionales con código QR propio.

## Estructura del Repositorio

El repositorio está organizado para mantener desacoplados el cliente web y la API del servidor:

```text
proyecto-sigper/
├── frontend/                  # Interfaz web en React 18, Vite y Tailwind CSS
│   ├── src/
│   │   ├── components/        # Vistas de ingreso, panel por roles, carta QR y manual
│   │   ├── constants/         # Estados de pedidos, roles, canales y límites de seguridad
│   │   ├── data/              # Catálogo inicial de establecimientos piloto
│   │   ├── security/          # Controles OWASP Top 10 (SHA-256, RBAC, XSS/CSV, integridad)
│   │   └── services/          # Lógica de dominio multi-tenant y cliente REST (apiClient.js)
│   └── tests/                 # Suite automatizada del plan de pruebas (CP-01 a CP-19 y OWASP)
└── backend/                   # Espacio reservado para el servicio API REST (Spring Boot + PostgreSQL)
```

## Módulos Principales

- **Autenticación y permisos por rol (`RF-01`):** control diferenciado para *Administrador* y *Cocina y Atención*, almacenamiento exclusivo de hashes `SHA-256` con sal y bloqueo preventivo frente a intentos repetidos.
- **Aislamiento Multi-Tenant (`RNF-01`) y LOPDP (`RNF-02`):** separación estricta de información entre establecimientos, minimización de datos de contacto y consentimiento explícito antes de registrar cada orden.
- **Menú digital optimizado (`RF-02`, `RNF-03`):** publicación, edición y control de disponibilidad (*Disponible* / *Agotado*), con compresión automática de imágenes a un máximo de `300 KB` para redes móviles.
- **Gestión de pedidos y seguimiento (`RF-03` a `RF-08`):** vista de lista y tablero de cocina en 3 columnas (*Recibido*, *En preparación*, *Listo para retirar*), filtro y exportación CSV por fecha, comanda imprimible, protección de idempotencia anti-duplicados y consulta en vivo del tiempo estimado por el comensal.
- **Códigos QR y campañas promocionales (`RF-07`, `RF-09`, `RF-12`):** generación y descarga en PNG del QR principal del restaurante (con afiche imprimible para mesas) y QR independiente por campaña con conteo separado de pedidos.
- **Respaldos firmados (`RNF-05`):** exportación y restauración de copias `.json` aisladas por restaurante con firma de integridad `SHA-256`.

## Ejecución del Frontend

```bash
cd frontend
npm install
npm run dev
```

La interfaz quedará disponible en `http://localhost:5173`.

## Ejecución de Pruebas Automatizadas

```bash
cd frontend
npm test
```

## Integración con Backend (Spring Boot)

1. Copiar `frontend/.env.example` a `frontend/.env` y ajustar `VITE_API_BASE_URL` (por defecto `http://localhost:8080/api`).
2. El cliente `frontend/src/services/apiClient.js` envía automáticamente el identificador `X-Tenant-ID` del restaurante activo y el encabezado `Authorization: Bearer <token>` para integrarse con **Spring Security**.

## Equipo del Proyecto

- **Universidad de las Fuerzas Armadas ESPE — Sede Santo Domingo**
- **Integrantes:** Jefferson Mejía, Noelia Mendoza
