# Configuración Segura con Cloudflare Workers y Google Sheets

## 1. Crear el Proxy en Cloudflare Workers (Gratis, 100,000 peticiones/día)
1. Entra a [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages** → **Create** → **Create Worker**.
2. Ponle nombre (ej. `tormer-api-proxy`) y haz clic en **Deploy**.
3. Haz clic en **Edit code**, borra el contenido y pega el código de `cloudflare-worker.js`. Haz clic en **Deploy**.
4. Ve a **Settings → Variables and Secrets → + Add** y agrega estas 4 variables como **Secret** (cifradas):
   - `TOR_APP_ID`: tu App ID de **Tormer System**
   - `TOR_API_KEY`: tu `ApplicationAccessKey` de **Tormer System**
   - `USR_APP_ID`: tu App ID de **Usuarios**
   - `USR_API_KEY`: tu `ApplicationAccessKey` de **Usuarios**
5. Copia la URL de tu Worker (ej. `https://tormer-api-proxy.tuusuario.workers.dev`).

## 2. Conectar la Web App (`FACTURAFEERETORMER`)
- En la pantalla de login (**Conectar AppSheet API**) o en **Config APIs / Empresa**, pega la URL del Worker en **URL del Proxy (Cloudflare Worker)**.
- Con eso ya **no necesitas** guardar los `App ID` ni las `API Key` en el navegador ni en GitHub.

## 3. Tabla `PermisosModulos` en Google Sheets / AppSheet (Permisos en cualquier dispositivo)
Para que los permisos ON/OFF y el control de stock funcionen en cualquier dispositivo sin depender del caché local:
1. En tu Google Sheet de **Tormer System**, crea una pestaña llamada **`PermisosModulos`** con estas columnas en la fila 1:
   - `UsuarioID` | `Modulos` | `ControlStock`
   *(Usa `UsuarioID` como **Key** en AppSheet y habilita `ADDS_AND_UPDATES`).*
2. En `PermisosModulos`:
   - Cada usuario guarda sus módulos permitidos separados por coma en `Modulos` (ej. `preventas,cotizaciones,clientes`).
   - La fila especial con `UsuarioID = __SYSTEM__` guarda `ControlStock = SI` o `NO`.
