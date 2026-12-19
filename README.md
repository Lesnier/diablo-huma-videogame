# Diablo Huma · Los tres soles

La demo funciona sin compilación. Abre `public/index.html` para jugar o `public/personaje.html` para ver las animaciones y los tres bailes. Los aportes y estadísticas requieren PHP. Consulta [Publicacion.md](Publicacion.md) para el juego y la recaudación.

## Despliegue en aaPanel

Sustituye `demo.example.com` por el subdominio real en todos los pasos.

1. Crea el sitio en aaPanel con Nginx, HTTPS válido, PHP-FPM 8.2 o posterior, cURL y PDO SQLite. Configura la raíz del sitio en `/www/wwwroot/demo.example.com` y el índice preferido en `index.html`. Quita la página inicial de aaPanel si tiene preferencia. La API necesita que Nginx procese PHP. No uses una regla que devuelva index.html para api.php.
2. Usa un usuario SSH de despliegue sin privilegios de administrador, con permiso para actualizar los dos directorios del sitio. Instala rsync en el VPS y registra una clave pública exclusiva en authorized_keys de ese usuario. Guarda la privada en GitHub. Nunca subas la clave del administrador.
3. Crea el directorio privado junto al sitio. Si tu usuario de despliegue se llama deploy y PHP-FPM se ejecuta como www, ejecuta una vez como administrador en el VPS, adaptando los nombres. El usuario de despliegue también debe poder escribir en la raíz pública. Conserva la configuración de aaPanel y los permisos de otros sitios.

```bash
SITE=/www/wwwroot/demo.example.com
install -d -m 2750 -o deploy -g www "$SITE-private"
install -d -m 0700 -o www -g www "$SITE-private/data"
test -e "$SITE-private/.env" || install -m 0640 -o deploy -g www /dev/null "$SITE-private/.env"
```

4. Si aaPanel restringe PHP mediante open_basedir, incluye el directorio privado en la lista de rutas permitidas para este sitio. Por ejemplo, añade `:/www/wwwroot/demo.example.com-private/` sin quitar las demás rutas. No crees un sitio web ni un alias Nginx para ese directorio.
5. Configura [Settings → Secrets and variables → Actions](https://github.com/Lesnier/diablo-huma-videogame/settings/secrets/actions) en el repositorio. Usa valores de repositorio, sin comillas externas.

| Tipo | Nombre | Valor |
|---|---|---|
| Secret | SSH_HOST | IP v4 o nombre DNS del VPS, sin protocolo |
| Secret | SSH_USER | Usuario SSH autorizado, distinto de root |
| Secret | SSH_KEY | Clave privada de despliegue completa, multilínea, sin contraseña |
| Secret | SSH_KNOWN_HOSTS | Línea completa de known_hosts verificada para SSH_HOST y su puerto |
| Variable | SSH_PORT | Puerto SSH, por defecto 22 |
| Variable | SITE_DOMAIN | demo.example.com, sin https ni barras |
| Variable | DEPLOY_ENABLED | true cuando el sitio esté listo |

Para verificar SSH_KNOWN_HOSTS, consulta la clave pública del host desde la consola de confianza del VPS con `cat /etc/ssh/ssh_host_ed25519_key.pub`. Anteponle el valor de SSH_HOST seguido de un espacio, o `[host]:puerto` con puerto personalizado. Ejemplo de formato `203.0.113.10 ssh-ed25519 AAAA...`. No uses la clave de usuario como clave del servidor.

6. En [Actions](https://github.com/Lesnier/diablo-huma-videogame/actions) selecciona **Demo Diablo Huma** y **Run workflow** sobre main. A partir de entonces, cada push a main verifica el código y, con DEPLOY_ENABLED=true, publica el contenido de public/ directamente en la raíz del sitio. El servidor recibirá index.html, no public/index.html. El informe y la plantilla van al directorio privado. No se borran archivos del servidor, así que retira manualmente los obsoletos si cambias nombres. Comprueba el resultado de Actions y abre el sitio por HTTPS.

## Stripe

Edita en el **VPS** el archivo `/www/wwwroot/demo.example.com-private/.env`. Usa el formato de [.env.example](.env.example), sin espacios a los lados del signo igual. Para pruebas locales con el servidor PHP, usa `privado/.env` junto a la carpeta public. Las variables del proceso PHP tienen prioridad. La ruta absoluta HUMA_ENV_FILE permite usar otra ubicación.

```dotenv
HUMA_URL=https://demo.example.com
HUMA_LIVE=no
STRIPE_SECRET=sk_test_REEMPLAZAR
STRIPE_WEBHOOK=whsec_REEMPLAZAR
```

La clave secreta es la de la cuenta de Stripe. El secreto whsec_ corresponde al destino HTTPS `https://demo.example.com/api.php?a=hook` con eventos checkout.session.completed y checkout.session.async_payment_succeeded. Checkout alojado no requiere clave pública en el navegador. Nunca guardes secretos en config.js, public/, GitHub ni el chat. Antes de usar dinero real, prueba el pago y el webhook. Después cambia a la clave sk_live_, al secreto del destino de producción y a HUMA_LIVE=yes. Para habilitar el botón completa contacto en public/config.js con un correo público y revisa los términos de campaña.

En el VPS la base de datos se conserva en `/www/wwwroot/demo.example.com-private/data/huma.sqlite`. Para ver estadísticas ejecuta `php /www/wwwroot/demo.example.com-private/informe.php` como usuario con acceso a la base. Mantén copias de seguridad de data/ y del .env por separado. Usa PHP CLI de la misma versión con PDO SQLite.

Documentación de [Stripe](https://docs.stripe.com/keys-best-practices), [webhooks](https://docs.stripe.com/webhooks) y [secretos de Actions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets).
