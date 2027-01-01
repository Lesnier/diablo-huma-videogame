# Diablo Huma · Los tres soles

La demo funciona sin compilación. Abre `public/index.html` para jugar o `public/personaje.html` para ver las animaciones y los tres bailes. Los aportes y estadísticas requieren PHP. Consulta [Publicacion.md](Publicacion.md) para el juego y la recaudación.

## Despliegue en aaPanel


1. Crea el sitio en aaPanel con Nginx, HTTPS válido, PHP-FPM 8.2 o posterior, cURL y PDO SQLite. Configura la raíz del sitio en `/www/wwwroot/huma.lesinnovations.tech` y el índice preferido en `index.html`. Quita la página inicial de aaPanel si tiene preferencia. La API necesita que Nginx procese PHP. No uses una regla que devuelva index.html para api.php.
2. Instala rsync en el VPS. El flujo usa SSH con contraseña. Comprueba que el servidor admite ese método para el usuario elegido. Con root, protege la rama main y el entorno production porque la credencial da acceso administrativo.
3. Crea el directorio privado junto al sitio. Este ejemplo supone que el usuario SSH es root y que PHP-FPM se ejecuta como www.

```bash
SITE=/www/wwwroot/huma.lesinnovations.tech
install -d -m 2750 -o root -g www "$SITE-private"
install -d -m 0700 -o www -g www "$SITE-private/data"
test -e "$SITE-private/.env" || install -m 0640 -o root -g www /dev/null "$SITE-private/.env"
```

4. Si aaPanel restringe PHP mediante open_basedir, incluye el directorio privado en la lista de rutas permitidas para este sitio. Por ejemplo, añade `:/www/wwwroot/huma.lesinnovations.tech-private/` sin quitar las demás rutas. No crees un sitio web ni un alias Nginx para ese directorio.
5. Configura [Settings → Secrets and variables → Actions](https://github.com/Lesnier/diablo-huma-videogame/settings/secrets/actions) en el repositorio. Usa el entorno production o valores de repositorio, sin comillas externas.

| Tipo | Nombre | Valor |
|---|---|---|
| Secret | SSH_HOST | IP v4 o nombre DNS del VPS, sin protocolo |
| Secret | SSH_USER | root o usuario con escritura en ambas carpetas |
| Secret | SSH_PASSWORD | Contraseña SSH del usuario elegido |
| Secret | SSH_KNOWN_HOSTS | Línea completa de known_hosts verificada para SSH_HOST y su puerto |
| Variable | SSH_PORT | Puerto SSH, por defecto 22 |
| Variable | SITE_DOMAIN | huma.lesinnovations.tech, sin https ni barras |
| Variable | DEPLOY_ENABLED | true cuando el sitio esté listo |

Para verificar SSH_KNOWN_HOSTS, consulta la clave pública del host desde la consola de confianza del VPS con `cat /etc/ssh/ssh_host_ed25519_key.pub`. Anteponle el valor de SSH_HOST seguido de un espacio, o `[host]:puerto` con puerto personalizado. Ejemplo de formato `203.0.113.10 ssh-ed25519 AAAA...`. No uses la clave de usuario como clave del servidor.

6. En [Actions](https://github.com/Lesnier/diablo-huma-videogame/actions) selecciona **Demo Diablo Huma** y **Run workflow** sobre main. A partir de entonces, cada push a main verifica el código y, con DEPLOY_ENABLED=true, publica el contenido de public/ directamente en la raíz del sitio. El servidor recibirá index.html, no public/index.html. El informe y la plantilla van al directorio privado. No se borran archivos del servidor, así que retira manualmente los obsoletos si cambias nombres. Comprueba el resultado de Actions y abre el sitio por HTTPS.

## Panel privado

En producción se publica el panel únicamente en la ruta indicada por el secreto de despliegue `HUMA_PANEL_PATH` (un segmento de 8 a 48 caracteres). Ábrela por HTTPS con barra final. La ruta local de desarrollo es `/admin/`. En el primer despliegue el VPS crea `admin-inicial.txt` dentro de la carpeta privada de datos (por defecto `/www/wwwroot/huma.lesinnovations.tech-private/data/`). Lee el código en aaPanel y úsalo con el usuario `admin` para definir tu contraseña de 12 a 72 bytes. El código se consume al activar la cuenta. No lo copies en GitHub. La sesión dura hasta 8 horas. Tras seis intentos fallidos espera 10 minutos.

El panel consulta estadísticas agregadas cada 10 segundos con la pestaña visible. El historial antiguo está agrupado en días UTC. Las visitas nuevas se agrupan según la hora de Quito. Los aportes se cuentan por fecha de confirmación y se vinculan al origen y la campaña UTM presentes al iniciar Stripe. Los pagos anteriores sin esa relación aparecen sin atribución. La conversión se calcula por navegador, con visitas y acciones dentro del período elegido. Los pagos de prueba no se contabilizan.

## Stripe

Edita en el **VPS** el archivo `/www/wwwroot/huma.lesinnovations.tech-private/.env`. Usa el formato de [.env.example](.env.example), sin espacios a los lados del signo igual. Para pruebas locales con el servidor PHP, usa `privado/.env` junto a la carpeta public. Las variables del proceso PHP tienen prioridad. La ruta absoluta HUMA_ENV_FILE permite usar otra ubicación.

```dotenv
HUMA_URL=https://huma.lesinnovations.tech
HUMA_LIVE=no
STRIPE_SECRET=sk_test_REEMPLAZAR
STRIPE_WEBHOOK=whsec_REEMPLAZAR
```

La clave secreta es la de la cuenta de Stripe. El secreto whsec_ corresponde al destino HTTPS `https://huma.lesinnovations.tech/api.php?a=hook` con eventos checkout.session.completed y checkout.session.async_payment_succeeded. Checkout alojado no requiere clave pública en el navegador. Nunca guardes secretos en config.js, public/, GitHub ni el chat. Antes de usar dinero real, prueba el pago y el webhook. Después cambia a la clave sk_live_, al secreto del destino de producción y a HUMA_LIVE=yes. Para habilitar el botón completa contacto en public/config.js con un correo público y revisa los términos de campaña.

En el VPS la base de datos se conserva en `/www/wwwroot/huma.lesinnovations.tech-private/data/huma.sqlite`. Para ver estadísticas ejecuta `php /www/wwwroot/huma.lesinnovations.tech-private/informe.php` como usuario con acceso a la base. Mantén copias de seguridad de data/ y del .env por separado. Usa PHP CLI de la misma versión con PDO SQLite.

Documentación de [Stripe](https://docs.stripe.com/keys-best-practices), [webhooks](https://docs.stripe.com/webhooks) y [secretos de Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).

## Certificados de fundador

Al confirmar Stripe un aporte nuevo, la API asigna un número por correo normalizado y entorno. Cada sesión de Checkout genera una única solicitud. El consecutivo es privado. Cada fundador recibe un código aleatorio estable. Para consultar la correspondencia usa php informe.php fundador seguido del código. Los certificados llevan la fecha del evento de pago en Ecuador continental.

GitHub Actions instala en el VPS el proceso privado de correo. El servicio cron lo ejecuta cada minuto como www. Revisa los contadores con el informe privado. Un envío aceptado por SMTP todavía puede rebotar. Si el servidor falla después de aceptar un mensaje y antes de registrar el envío, el reintento podría repetirlo.

Por defecto se usa el servicio de correo local del VPS con support@lesinnovations.tech. Para usar un proveedor externo define SMTP_HOST, SMTP_PORT (587 con STARTTLS o 465 con TLS), SMTP_USER, SMTP_PASSWORD y SMTP_FROM en el archivo privado del servidor. En Sandbox, GitHub Actions instala en `.sandbox-mail` privado el secreto `HUMA_TEST_EMAIL` y la variable `HUMA_TEST_SINCE` del entorno production. Usa la fecha inicial en segundos Unix del pago, inclusive. Esta configuración tiene prioridad sobre `.env`. Solo se envían al buzón configurado los certificados pendientes desde esa fecha, independientemente del correo de Checkout. Si se omite el secreto y se vuelve a desplegar, rige `.env`, donde la fecha es opcional y por defecto se incluyen todos los pendientes. Deja el buzón vacío en ambos lugares para desactivar estos envíos. Los pagos reales envían al correo confirmado por Checkout.

Para probar localmente ejecuta `composer install --working-dir=founders` y `php founders/test.php`. Las pruebas usan SQLite en memoria y generan el correo sin enviarlo.
