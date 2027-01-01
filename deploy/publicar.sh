#!/usr/bin/env bash
set -euo pipefail
fail() { echo "::error::$1"; exit 1; }
missing=0
for name in DEPLOY_ENABLED SITE_DOMAIN SSH_PORT SSH_HOST SSH_USER SSH_PASSWORD SSH_KNOWN_HOSTS; do
  if [[ -z "${!name:-}" ]]; then
    echo "::error::Falta $name en production o en el repositorio"
    missing=1
  fi
done
(( missing == 0 )) || exit 1
[[ "${DEPLOY_ENABLED,,}" == true ]] || fail 'Publicación desactivada. DEPLOY_ENABLED debe ser true.'
[[ "$SITE_DOMAIN" == huma.lesinnovations.tech ]] || fail 'SITE_DOMAIN debe ser huma.lesinnovations.tech, sin https ni barras.'
[[ "$SSH_PORT" =~ ^[0-9]{1,5}$ && "$SSH_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ && "$SSH_USER" =~ ^[a-z_][a-z0-9_-]*$ ]] || fail 'Formato incorrecto en SSH_PORT, SSH_HOST o SSH_USER.'
site="/www/wwwroot/$SITE_DOMAIN"
private="$site-private"
target="$SSH_USER@$SSH_HOST"
umask 077
tmp=$(mktemp -d)
trap 'rm -f -- "$tmp/askpass" "$tmp/hosts"; rmdir -- "$tmp"' EXIT
cat > "$tmp/askpass" <<'ASKPASS'
#!/bin/sh
printf '%s\n' "$SSH_PASSWORD"
ASKPASS
chmod 700 "$tmp/askpass"
export SSH_ASKPASS="$tmp/askpass" SSH_ASKPASS_REQUIRE=force DISPLAY=:0
printf '%s\n' "$SSH_KNOWN_HOSTS" | tr -d '\r' > "$tmp/hosts"
unset SSH_KNOWN_HOSTS
transport="ssh -p $SSH_PORT -o PreferredAuthentications=password -o NumberOfPasswordPrompts=1 -o StrictHostKeyChecking=yes -o UserKnownHostsFile=$tmp/hosts -o ConnectTimeout=15"
$transport "$target" "test -d '$site' && test -w '$site' && test -d '$private' && test -w '$private' && command -v rsync" || fail 'Revisa SSH, la clave de host, rsync y permisos de escritura en las dos carpetas de aaPanel.'
if [[ "${HUMA_CHECK_ONLY:-}" == true ]]; then
  $transport "$target" 'bash -s' <<'LOG'
log=/www/wwwlogs/huma.lesinnovations.tech.log
if [[ -r "$log" ]]; then
  tail -n 50000 "$log" | awk '/"POST \/api.php\?a=hook HTTP\// && $9 ~ /^[0-9][0-9][0-9]$/ {s[++n]=$9} END {print "HumaCheck ultimas respuestas del hook"; for(i=n-4;i<=n;i++) if(i>0) print "HumaCheck HTTP " s[i]}'
else echo "HumaCheck registro HTTP no disponible"; fi
for mail in /var/log/mail.log /var/log/maillog; do
  [[ -r "$mail" ]] || continue
  tail -n 30000 "$mail" | awk '
    /postfix\/cleanup.*message-id=<[0-9a-f]+@huma\.lesinnovations\.tech>/ {
      for(i=2;i<=NF;i++) if($i ~ /^message-id=/) {q=$(i-1); state="en cola"}
    }
    q && index($0,q) && /postfix\/smtp\[/ && match($0,/status=(sent|bounced|deferred)/) {state=substr($0,RSTART,RLENGTH)}
    END {if(q) print "HumaCheck ultimo correo Huma en Postfix: " state}'
  break
done
LOG
  $transport "$target" "cd '$private' && runuser -u www -- php -d display_errors=0" < deploy/comprobar.php
  exit 0
fi
[[ "${HUMA_PANEL_PATH:-}" =~ ^[a-zA-Z0-9_-]{8,48}$ ]] || fail 'Revisa HUMA_PANEL_PATH.'
# Instalar el generador fuera de la raíz web y ejecutarlo con la cuenta de PHP.
rsync -rtz --perms --chmod=D750,F640 --exclude='test.php' -e "$transport" founders/ "$target:$private/founders/"
sha256sum founders/{worker.php,codigos.php,certificate.php,correo.php,huma-correo.jpg,huma-certificado.jpg} |
  $transport "$target" "cd '$private' && sha256sum -c -"
if [[ -n "${HUMA_TEST_EMAIL:-}" ]]; then
  [[ "$HUMA_TEST_EMAIL" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+$ && "$HUMA_TEST_SINCE" =~ ^[0-9]{10}$ ]] || fail 'Revisa el buzón y la fecha inicial de Sandbox.'
fi
printf 'HUMA_TEST_EMAIL=%s\nHUMA_TEST_SINCE=%s\n' "${HUMA_TEST_EMAIL:-}" "${HUMA_TEST_SINCE:-}" |
  $transport "$target" "cd '$private' && umask 077 && cat > .sandbox-mail.tmp && chgrp www .sandbox-mail.tmp && chmod 640 .sandbox-mail.tmp && mv -f .sandbox-mail.tmp .sandbox-mail"
$transport "$target" "bash -s -- '$private'" <<'INSTALL'
set -eu
cd "$1"
php_bin=$(command -v php)
chgrp -R www founders
runuser -u www -- "$php_bin" founders/admin-init.php
runuser -u www -- "$php_bin" -r '
require "founders/vendor/autoload.php";
$smtp = new PHPMailer\PHPMailer\SMTP();
if ($smtp->connect("127.0.0.1",25,5) && $smtp->hello("huma.lesinnovations.tech")) {
    echo "HumaCheck SMTP local disponible\n";
    $smtp->quit();
} else echo "HumaCheck comprobar SMTP externo\n";'
runuser -u www -- "$php_bin" -d display_errors=0 founders/worker.php
printf '* * * * * www %s -d display_errors=0 %s/founders/worker.php\n' "$php_bin" "$1" > /etc/cron.d/diablo-huma-founders
chmod 644 /etc/cron.d/diablo-huma-founders
INSTALL
# No se borran archivos de aaPanel ni se sincronizan datos del VPS.
rsync -rtz --no-owner --no-group --omit-dir-times --chmod=F644,D755 --perms \
  --delay-updates --exclude='/admin/' --exclude='.*' --exclude='*.sqlite*' --exclude='*.pem' \
  -e "$transport" public/ "$target:$site/"
rsync -rtz --no-owner --no-group --omit-dir-times --chmod=F644,D755 --perms \
  --delay-updates -e "$transport" public/admin/{index.html,panel.css,panel.js,api.php,metrics.php} "$target:$site/$HUMA_PANEL_PATH/"
panel="https://$SITE_DOMAIN/$HUMA_PANEL_PATH/"
curl -fsS --max-time 20 "$panel" | grep -q 'id="login"' || fail 'No se pudo abrir el panel.'
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' -H 'X-Huma-Admin: 1' -H 'Content-Type: application/json' -d '{"action":"stats"}' "${panel}api.php")
[[ "$status" == 401 ]] || fail 'Comprueba la autenticación del panel.'
# Retirar la instalación anterior sin redirigir a la ruta privada ni tocar la base de datos.
$transport "$target" "bash -s -- '$site' '$private'" <<'MIGRATE'
set -eu
old="$1/admin"
if [[ -d "$old" ]]; then
  [[ ! -L "$old" && -f "$old/index.html" && -f "$old/api.php" ]]
  grep -q 'id="login"' "$old/index.html"
  grep -q 'HumaPanel' "$old/api.php"
  [[ -z "$(find "$old" -mindepth 1 -maxdepth 1 ! -name index.html ! -name panel.css ! -name panel.js ! -name api.php ! -name metrics.php -print -quit)" ]]
  backup=$(mktemp -d "$2/panel-anterior.XXXXXXXX")
  mv -- "$old" "$backup/"
fi
MIGRATE
rsync -rtz --perms --chmod=F640 -e "$transport" informe.php .env.example "$target:$private/"
unset SSH_PASSWORD SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
curl --fail --silent --show-error --retry 2 --max-time 20 "https://$SITE_DOMAIN/index.html" | grep -i '<canvas\|<title' >/dev/null
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://$SITE_DOMAIN/api.php")
[[ "$status" == 405 ]] || { echo "Revisa PHP-FPM y Nginx. Se esperaba HTTP 405 en GET api.php, llegÃ³ $status"; exit 1; }

# Verificar SQLite y PHP con una consulta que no registra visitas ni inicia pagos.
curl --fail --silent --show-error --max-time 20 -H 'Content-Type: application/json' \
  -d '{}' "https://$SITE_DOMAIN/api.php?a=status" | grep -q '"supporters":' || fail 'Revisa open_basedir, PDO SQLite y la carpeta privada de datos.'
