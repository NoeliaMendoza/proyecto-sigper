# SIGPER — Sistema de Gestión de Pedidos y Publicidad para Restaurantes

Plataforma web *multi-tenant* orientada a pequeños y medianos establecimientos gastronómicos de Santo Domingo de los Tsáchilas para centralizar la recepción de pedidos, administrar su menú digital con fotografías y precios, brindar seguimiento del estado y tiempo estimado al comensal, y medir los pedidos generados por campañas publicitarias con código QR propio.

---

## Información General del Proyecto

| Campo | Detalle |
| :--- | :--- |
| **Institución** | Universidad de las Fuerzas Armadas ESPE — Sede Santo Domingo |
| **Carrera** | Ingeniería en Tecnologías de la Información |
| **Asignatura** | Diseño y Evaluación de Proyectos (SII 2026) |
| **Proyecto** | SIGPER — Plataforma Web Multi-Tenant de Pedidos y Publicidad |
| **Integrantes (Grupo 4)** | Jefferson Mejía, Noelia Mendoza |
| **Docente** | Ing. Javier Cevallos |

---

## Arquitectura y Tecnologías

El sistema emplea una arquitectura cliente-servidor con aislamiento lógico de datos por establecimiento (*multi-tenant* por `restaurantId` / encabezado `X-Tenant-ID`):

| Capa / Componente | Tecnología | Propósito |
| :--- | :--- | :--- |
| **Interfaz Web (Frontend)** | React 18, Vite 6, Tailwind CSS 4 | Carta digital móvil/escritorio, panel administrativo por roles y códigos QR |
| **Backend API REST** | Java con Spring Boot | Lógica de negocio, persistencia transaccional y endpoints REST |
| **Autenticación y Roles** | Spring Security / Hash SHA-256 con sal | Control de acceso basado en roles (*Administrador* y *Cocina y Atención*) |
| **Base de Datos** | PostgreSQL | Almacenamiento relacional con separación por establecimiento |
| **Códigos QR** | Generación vectorial SVG y exportación PNG | Acceso directo al menú del local y trazabilidad por campaña promocional |
| **Calidad y Seguridad** | Node Test Runner + Controles OWASP Top 10 | Validación automatizada de requisitos funcionales, aislamiento e integridad |

---

## Estructura del Repositorio

```text
proyecto-sigper/
├── README.md                      # Documentación general del sistema
├── .gitignore                     # Reglas para entornos Node/Vite y Java/Spring Boot
├── frontend/                      # Aplicación cliente web (React + Tailwind CSS)
│   ├── README.md                  # Guía técnica específica del frontend
│   ├── .env.example               # Variables de entorno para conexión con la API REST
│   ├── index.html                 # Entrada HTML con política Content-Security-Policy (CSP)
│   ├── vite.config.js             # Configuración Vite y cabeceras HTTP de seguridad
│   ├── src/
│   │   ├── components/            # Vistas (LoginView, AdminDashboard, CustomerOrderView, QrCodeSvg, ManualModal)
│   │   ├── constants/             # Estados de pedidos, roles, canales y parámetros operativos
│   │   ├── data/                  # Catálogo base de los tres establecimientos piloto
│   │   ├── security/              # Primitivas OWASP Top 10 (SHA-256, RBAC, XSS/CSV, firmas)
│   │   └── services/              # Reglas de dominio y cliente HTTP REST (apiClient.js)
│   └── tests/
│       └── sigper.test.js         # Suite automatizada del Plan de Pruebas (CP) y OWASP
└── backend/                       # Servicio API REST (Spring Boot + Spring Security + PostgreSQL)
```

---

## Alcance Funcional Implementado

1. **Autenticación, Registro y Permisos por Rol (`RF-01`):**
   - Rol **Administrador**: gestión integral de pedidos, catálogo de productos, códigos QR, campañas publicitarias, personal autorizado y respaldos.
   - Rol **Cocina y Atención**: acceso restringido exclusivamente al módulo de recepción y preparación de pedidos (`0` pantallas ajenas habilitadas).
2. **Aislamiento Multi-Tenant y Cumplimiento LOPDP (`RNF-01`, `RNF-02`):**
   - Separación estricta de registros entre los establecimientos piloto (*Cevichería El Puerto*, *Asadero Los Tsáchilas* y *Cafetería Río Blanco*).
   - Minimización de datos personales del comensal (únicamente nombre y teléfono de contacto) con consentimiento explícito obligatorio previo al envío del pedido.
3. **Menú Digital Optimizado para Móviles (`RF-02`, `RNF-03`):**
   - Publicación, edición y control de disponibilidad (*Disponible* / *Agotado*).
   - Compresión automática en cliente de fotografías a un máximo de **300 KB** para apertura rápida con datos móviles.
   - Los productos agotados permanecen visibles en la carta sin botón de compra (`CP-05`).
4. **Recepción de Pedidos, Tablero de Cocina y Filtro por Fecha (`RF-03`, `RF-04`, `RF-08`):**
   - Modalidades de atención presencial con pago en local: **Código QR en local (Mesa)** y **Pedido remoto (Para retirar)**.
   - Vista intercambiable entre lista detallada y tablero de cocina en 3 columnas, impresión de comandas, filtro por fecha con exportación a **CSV** y control de idempotencia contra envíos duplicados por doble pulsación.
5. **Seguimiento en Vivo y Códigos QR por Campaña (`RF-05`, `RF-06`, `RF-07`, `RF-09`, `RF-12`):**
   - Consulta en tiempo real del progreso (*Recibido* → *En preparación* → *Listo para retirar*), tiempo estimado en minutos y comprobante digital imprimible.
   - Código QR propio por establecimiento (con afiche de mesa imprimible) y código QR descargable en PNG por campaña promocional con conteo independiente de pedidos generados.
6. **Respaldos Diarios y Manual Operativo (`RNF-05`, `RNF-07`):**
   - Exportación y restauración de copias `.json` verificadas mediante firma criptográfica `SHA-256`, además de manual operativo integrado en el panel.

---

## Seguridad Aplicada (OWASP Top 10)

- **A01 — Control de Acceso:** verificación centralizada de rol, pertenencia al establecimiento (`restaurantId`) y expiración de sesión antes de cada operación.
- **A02 — Criptografía:** derivación iterada `SHA-256` con sal única por usuario; cero contraseñas almacenadas en texto plano.
- **A03 — Prevención de Inyección y XSS:** sanitización de cadenas, validación estricta de esquemas de imagen (`https:` / `data:image`) y neutralización de fórmulas en exportaciones CSV.
- **A04 — Diseño Seguro:** recálculo obligatorio de precios desde el catálogo oficial, máquina de estados validada y bloqueo de idempotencia anti-duplicados.
- **A05 — Configuración de Seguridad:** política `Content-Security-Policy` y cabeceras HTTP (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`).
- **A07 — Autenticación:** bloqueo temporal automático frente a intentos fallidos repetidos y validación de fortaleza alfanumérica de contraseñas.
- **A08 — Integridad de Datos:** verificación de firma `SHA-256` al restaurar archivos de respaldo.
- **A09 — Registro y Monitoreo:** bitácora de auditoría por establecimiento para inicios de sesión, bloqueos de acceso cruzado, cambios de catálogo y respaldos.

---

## Instalación y Ejecución Rápida

### Requisitos Previos
- **Node.js** 20+ y **npm** 10+ (para `frontend/`)
- **JDK** 17+ y **Maven** / **PostgreSQL** 15+ (para `backend/`)

### 1. Clonar el repositorio
```bash
git clone https://github.com/NoeliaMendoza/proyecto-sigper.git
cd proyecto-sigper
```

### 2. Levantar el Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Abrir en el navegador: `http://localhost:5173`

### 3. Ejecutar Pruebas Automatizadas (Calidad CP y Seguridad OWASP)
```bash
cd frontend
npm test
```

### 4. Compilar para Producción
```bash
cd frontend
npm run build
```

---

## Contrato de Integración con el Backend (`Spring Boot`)

El módulo `frontend/src/services/apiClient.js` está configurado para comunicarse con `http://localhost:8080/api` (configurable mediante `VITE_API_BASE_URL` en `frontend/.env`), enviando `X-Tenant-ID` y `Authorization: Bearer <token>`:

| Método | Ruta REST | Descripción |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Autenticación de usuario por establecimiento y retorno de token/rol |
| `GET` | `/api/restaurants/{id}/menu` | Catálogo de productos visibles para la carta digital |
| `GET` | `/api/orders?date=YYYY-MM-DD` | Listado de pedidos aislado por restaurante y filtrado por fecha |
| `POST` | `/api/orders` | Registro de pedido con validación de catálogo e incremento de campaña QR |
| `PATCH` | `/api/orders/{id}/status` | Actualización de estado (*recibido*, *preparacion*, *listo*, *entregado*) |
| `GET` | `/api/restaurants/{id}/campaigns` | Campañas promocionales vigentes con su respectivo código QR |
