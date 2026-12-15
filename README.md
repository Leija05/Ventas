# MiPuesto — Punto de venta para puestos de comida

Sistema para negocios como puestos de burritos, tacos, tortas, antojitos o cualquier venta de comida:
ventas de mostrador, pedidos, gastos, inventario de insumos, tickets por WhatsApp/PDF, reportes y
un menú en línea para que los clientes hagan pedidos.

Cada negocio pone **su propio nombre, lema, WhatsApp y logo** desde la app (botón ⚙ en la web, Ajustes en el móvil).

Incluye **activación por token**: el sistema no funciona hasta que el comprador pega un token que solo tú puedes generar.

```
admmoney-backend/      API (FastAPI + MongoDB)
AdmMoneyPage/frontend/ Web (React + Vite)
AdmMoneyMovil/frontend/ App móvil (Expo / React Native)
herramientas_vendedor/ SOLO PARA TI: generador de tokens (no se lo entregues al cliente)
```

---

## Activación por token (para el vendedor)

Funciona con firmas digitales Ed25519: la **llave privada** se queda contigo y firma los tokens;
el sistema solo trae la **llave pública**, que únicamente sirve para verificar. Nadie puede fabricar un token
leyendo el código. Cada token queda ligado al **código de instalación** del cliente, así que no sirve en otra instalación.

**Interfaz gráfica:** ejecuta `python herramientas_vendedor/generar_licencia.py` sin argumentos. Ahí escribes el cliente y su código de instalación, eliges permanente o con vencimiento, y al presionar *Generar licencia* el token se muestra y se copia al portapapeles. También trae el botón para crear las llaves y el historial de ventas. (Requiere tkinter; en Linux: `sudo apt install python3-tk`.)

### 1. Una sola vez: crear tus llaves

```bash
pip install cryptography
python herramientas_vendedor/generar_licencia.py crear-llaves
```

- Crea tu llave privada en `~/.mipuesto_vendedor/llave_privada.pem` (fuera del proyecto). **Respáldala y no la compartas.**
- Escribe la llave pública en `admmoney-backend/app/core/public_key.py`. Haz commit de ese archivo y despliega el backend.

> Hazlo **antes** de entregar el proyecto: sin llave pública el sistema no se puede activar.

### 2. Por cada venta (ventana)

Ejecuta `python herramientas_vendedor/generar_licencia.py` sin argumentos:

1. Escribe el nombre del cliente y pega su **código de instalación** (el que ve en «Activa tu sistema»).
2. Elige el **plan**: Demo (7 días), Trimestral, Semestral, Anual o Permanente.
3. Presiona **Generar licencia**. Se copia solo el mensaje para el cliente, con el token incluido.

Desde la misma ventana puedes ver todos tus clientes con su estado (activa, por vencer, vencida, desactivada),
buscar, **renovar** (cambia de plan y la licencia anterior deja de valer), **desactivar / reactivar** y **eliminar**.
También funciona por línea de comandos (`token`, `listar`, `desactivar`, `reactivar`, `eliminar`; usa `--help`).

Todo se guarda en `~/.mipuesto_vendedor/` (llave privada, `clientes.json` y `revocados.json`).

### 3. Desactivar y eliminar licencias

Las licencias son tokens que el sistema del cliente verifica solo, así que para desactivarlas a distancia el servidor del
cliente consulta una lista de licencias desactivadas:

1. Al desactivar o eliminar, la herramienta actualiza `revocados.json` (solo identificadores, sin nombres de clientes).
2. Publica ese archivo en una dirección web tuya (por ejemplo, un archivo en GitHub o tu hosting).
3. En el servidor de cada cliente define `LICENSE_REVOCATION_URL` con esa dirección.

El servidor revisa la lista cada 10 minutos; si no puede consultarla, sigue con la última lista conocida. Sin esa URL
configurada, desactivar solo queda anotado en tu registro. Los planes con vencimiento caducan solos sin necesitar nada de esto.

### Si el cliente ve «Este servidor aún no está preparado para activarse»

El servidor del cliente no tiene tu llave pública. Abre el generador: la franja superior te dice si la llave del proyecto
coincide con la tuya. Presiona **Crear / sincronizar llave pública** y **redespliega el backend**, o bien pega tu llave
(botón **Copiar llave pública**) en la variable de entorno `LICENSE_PUBLIC_KEY` del servidor.

### Cosas a tener en cuenta

- Los tokens con `--dias` vencen solos; para renovar, genera otro con el mismo código.
- Si se borra la base de datos del cliente, su código de instalación cambia y necesita un token nuevo.
- La activación se valida en el servidor (cada instalación tiene su propio backend y base de datos). Quien tenga acceso al
  código fuente y a su servidor podría editarlo para quitar la verificación; esta protección frena el uso casual, no la
  modificación del código por un programador.

---

### Avisos a tu WhatsApp y transferencia

- **Transferencia:** el cliente escribe el nombre de su negocio y elige plan; se abre tu WhatsApp con el negocio, el plan y el monto ya escritos.
  Si defines `TRANSFER_INFO` (banco, CLABE, titular) esos datos también aparecen en su pantalla de espera.
- **Tarjeta:** al confirmarse el pago, el sistema te manda un WhatsApp con negocio, plan, monto y pedido (una sola vez por pago).
  Configura **uno** de estos proveedores en el servidor:
  - `CALLMEBOT_APIKEY` (gratis; activa tu número una vez en callmebot.com), o
  - `WHATSAPP_CLOUD_TOKEN` + `WHATSAPP_CLOUD_PHONE_ID` (+ `WHATSAPP_CLOUD_TEMPLATE` si quieres que llegue aunque no hayas hablado con ese número en 24 h).
  Sin proveedor el pago funciona igual, solo que no recibes el aviso. Para probar: `POST /api/license/admin/notify-test` con tu llave de administrador.

## Un solo servidor para todos tus clientes (multi-dispositivo)

Todos tus clientes usan **tu** servidor y **tu** base de datos. Cada dispositivo (navegador o celular) genera una llave secreta
al abrirse por primera vez y de ella sale su **código de instalación**. El código identifica a ese negocio: su licencia y todos sus datos
(ventas, productos, gastos, pedidos…) quedan separados de los demás. El código es público (se lo mandas a tu proveedor/a ti mismo);
la llave secreta nunca sale del dispositivo, así que conocer el código no permite ver datos.

- **Panel de administrador:** abre `https://TU-SERVIDOR/admin` y escribe tu `LICENSE_ADMIN_KEY`. Ves cada dispositivo, su licencia,
  ventas e ingresos, productos y compras, y puedes **desactivar o reactivar** una licencia al instante.
- **Desactivar desde la herramienta:** si configuraste el servidor en `generar_licencia.py`, «Desactivar» también bloquea al cliente en el servidor.
- Un negocio nuevo aparece en el panel cuando compra o activa su licencia.
- Cambiar de navegador o borrar los datos del sitio crea otro dispositivo (otro código); la licencia ligada al código anterior no se transfiere.
  La app móvil guarda la llave en el almacenamiento de la app: al reinstalarla también se genera un dispositivo nuevo.
- Datos que ya existían antes de este cambio (sin dueño) no aparecen en ningún negocio.

## Venta de licencias (tarjeta y WhatsApp)

El cliente elige su plan en la pantalla de activación y tiene dos caminos:

- **Pagar con tarjeta (Mercado Pago):** se abre el pago seguro; al aprobarse, el pedido pasa a «Pagado».
- **Pedir por WhatsApp:** se abre un chat contigo con el plan, el pedido y su código de instalación ya escritos.

En ambos casos la pantalla del cliente queda esperando. Tú abres `generar_licencia.py` → **Pedidos de compra**, eliges el pedido y
presionas **Generar y entregar**: el token se crea con tu llave privada y llega solo a la pantalla del cliente, que se activa sin pegar nada.
(Por línea de comandos: `servidor URL LLAVE`, `pedidos`, `entregar ID`.) La llave privada nunca sale de tu computadora.

Variables del servidor (ver `admmoney-backend/.env.example`): `SELLER_WHATSAPP`, `MP_ACCESS_TOKEN`, `PUBLIC_API_URL`, `FRONTEND_URL`,
`LICENSE_ADMIN_KEY` (la misma llave que escribes en «Pedidos de compra») y `LICENSE_PRICES` para cambiar precios (MXN).
Sin `MP_ACCESS_TOKEN` el botón de tarjeta queda desactivado y solo funciona WhatsApp. En Mercado Pago, el pago se confirma
consultando directamente su API (no se confía en el aviso recibido) y se verifica el monto.

## Instalación para un cliente

### Backend

1. Crea una base de datos en MongoDB (por ejemplo, un cluster gratuito en MongoDB Atlas).
2. Copia `admmoney-backend/.env.example` a `.env` y escribe tu `MONGO_URL`.
3. Instala y arranca:

```bash
cd admmoney-backend
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

También hay `render.yaml` para desplegar en Render (define `MONGO_URL` y `MONGO_DB` en el panel; no van en el código).

### Web

```bash
cd AdmMoneyPage/frontend
npm install
# VITE_API_URL=https://tu-backend  (en .env.local) si el backend no está en localhost:8000
npm run dev
```

### App móvil

```bash
cd AdmMoneyMovil/frontend
npm install
# EXPO_PUBLIC_API_URL=https://tu-backend  (en .env)
npx expo start
```

APK de Android: `exportar_apk_android.bat` o `compilar_apk_local.bat`.

---

## Personalización por negocio

- **Nombre, lema, WhatsApp, logo:** desde la app. Se reflejan en tickets PDF, mensajes de WhatsApp, resumen del día y menú en línea (`/menu`).
- **Productos:** se crean desde la pestaña *Productos & Almacén*, con sus insumos, costo y precio. No hay productos precargados.
- **Nombre de la app / ícono del teléfono:** `AdmMoneyMovil/frontend/app.json` (`name`) y los íconos en `assets/` y
  `android/app/src/main/res/`.
- **Colores:** `AdmMoneyMovil/frontend/src/theme/index.ts` y `AdmMoneyPage/frontend/src/styles/index.css`.

## Seguridad antes de vender

- La contraseña de MongoDB que estaba escrita en el código fue retirada, pero **sigue visible en el historial de Git**.
  Cámbiala en MongoDB Atlas.
- No subas archivos `.env` ni tu llave privada al repositorio.

## Reportes para el cliente

- **En la app** (Analítica → "Reportes"): Hoy, Semana, Mes o rango; ventas, gastos, utilidad, comparación contra el periodo anterior, productos top, métodos de pago y clientes. Se puede descargar PDF, compartir por WhatsApp, copiar o enviar por correo.
- **Automáticos**: el cliente captura su correo en Ajustes del negocio y activa *semanal* (lunes) y/o *mensual* (día 1). Requiere `SMTP_*` en el servidor.
- **Render gratis se duerme**: crea un cron externo diario (p. ej. cron-job.org) que llame `GET https://TU-SERVIDOR/api/license/admin/reports/run` con el header `X-Admin-Key: <LICENSE_ADMIN_KEY>`. Es idempotente: no duplica envíos.
