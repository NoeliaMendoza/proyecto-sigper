# SIGPER — Frontend Web (React + Vite + Tailwind CSS)

Cliente web *multi-tenant* de SIGPER para administración operativa de restaurantes y carta digital accesible mediante código QR desde teléfonos móviles sin necesidad de instalar aplicaciones nativas.

## Scripts Disponibles

Dentro de la carpeta `frontend/`:

| Comando | Descripción |
| :--- | :--- |
| `npm install` | Instala las dependencias del proyecto |
| `npm run dev` | Inicia el servidor de desarrollo en `http://localhost:5173` |
| `npm test` | Ejecuta la suite automatizada de pruebas funcionales (`CP-01` a `CP-19`) y controles OWASP |
| `npm run build` | Genera el paquete optimizado de producción en `frontend/dist/` |
| `npm run preview` | Sirve localmente la compilación de producción con cabeceras HTTP de seguridad |

## Variables de Entorno

Copie `.env.example` a `.env` para configurar la URL del backend en **Spring Boot**:

```env
VITE_API_BASE_URL=http://localhost:8080/api
```

## Organización Interna (`src/`)

- `constants/orderStates.js`: definición inmutable de roles, estados de pedido, canales habilitados y umbrales de seguridad.
- `security/owasp.js`: hashing `SHA-256` con sal, autorización RBAC + aislamiento multi-tenant, limitador de intentos de login, sanitización XSS/CSV y verificación de integridad de respaldos.
- `services/sigperService.js`: reglas puras del dominio de negocio desacopladas de la interfaz.
- `services/apiClient.js`: cliente HTTP REST con inyección automática de `X-Tenant-ID` y `Authorization: Bearer`.
- `components/`: vistas modulares de autenticación, panel administrativo por rol, carta digital QR, generador QR en PNG y manual operativo.
