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
# Instalar el generador fuera de la raíz web y ejecutarlo con la cuenta de PHP.
rsync -rtz --perms --chmod=D750,F640 --exclude='test.php' -e "$transport" founders/ "$target:$private/founders/"
rsync -rtz --perms --chmod=F640 -e "$transport" public/huma.png "$target:$private/founders/"
$transport "$target" "bash -s -- '$private'" <<'INSTALL'
set -eu
cd "$1"
php_bin=$(command -v php)
chgrp -R www founders
runuser -u www -- "$php_bin" -r '
require "founders/vendor/autoload.php";
$smtp = new PHPMailer\PHPMailer\SMTP();
if ($smtp->connect("127.0.0.1",25,5) && $smtp->hello("huma.lesinnovations.tech")) {
    echo "HumaCheck SMTP local disponible\n";
    $smtp->quit();
} else echo "HumaCheck comprobar SMTP externo\n";'
runuser -u www -- "$php_bin" -d display_errors=0 <<'DIAG'
<?php
$cfg=parse_ini_file('.env',false,INI_SCANNER_RAW);
$key=trim($cfg['STRIPE_SECRET']??'');
if(!str_starts_with($key,'sk_test_'))exit;
echo 'HumaCheck sandbox destino '.(filter_var($cfg['HUMA_TEST_EMAIL']??'',FILTER_VALIDATE_EMAIL)?'activo':'inactivo').PHP_EOL;
$db=new PDO('sqlite:'.($cfg['HUMA_DATA']??'data').'/huma.sqlite');
$db->exec('PRAGMA query_only=ON');
foreach($db->query("SELECT issued,described,sent,attempts,email LIKE '%@example.com' AS fixture FROM certificates JOIN donors USING(session) WHERE live=0 ORDER BY issued DESC LIMIT 6") as $r)
 printf("HumaCheck age_min=%d described=%d smtp=%d attempts=%d fixture=%d\n",(time()-$r['issued'])/60,$r['described'],!!$r['sent'],$r['attempts'],$r['fixture']);
$c=curl_init('https://api.stripe.com/v1/webhook_endpoints?limit=100');
curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>10,CURLOPT_USERPWD=>$key.':']);
foreach(json_decode((string)curl_exec($c),true)['data']??[] as $ep)
 if($ep['url']==='https://huma.lesinnovations.tech/api.php?a=hook')echo 'HumaCheck webhook '.($ep['status']==='enabled' && in_array('checkout.session.completed',$ep['enabled_events'])?'ok':'revisar').PHP_EOL;
DIAG
echo "HumaCheck cron $(systemctl is-active cron || systemctl is-active crond) postfix $(postqueue -p | tail -1 | grep -oE 'Mail queue is empty|[0-9]+ Requests?')"
runuser -u www -- "$php_bin" -d display_errors=0 founders/worker.php
printf '* * * * * www %s -d display_errors=0 %s/founders/worker.php\n' "$php_bin" "$1" > /etc/cron.d/diablo-huma-founders
chmod 644 /etc/cron.d/diablo-huma-founders
INSTALL
# No se borran archivos de aaPanel ni se sincronizan datos del VPS.
rsync -rtz --no-owner --no-group --omit-dir-times --chmod=F644,D755 --perms \
  --delay-updates --exclude='.*' --exclude='*.sqlite*' --exclude='*.pem' \
  -e "$transport" public/ "$target:$site/"
rsync -rtz --perms --chmod=F640 -e "$transport" informe.php .env.example "$target:$private/"
unset SSH_PASSWORD SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
curl --fail --silent --show-error --retry 2 --max-time 20 "https://$SITE_DOMAIN/index.html" | grep -i '<canvas\|<title' >/dev/null
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://$SITE_DOMAIN/api.php")
[[ "$status" == 405 ]] || { echo "Revisa PHP-FPM y Nginx. Se esperaba HTTP 405 en GET api.php, llegÃ³ $status"; exit 1; }

# Verificar SQLite y PHP con una consulta que no registra visitas ni inicia pagos.
curl --fail --silent --show-error --max-time 20 -H 'Content-Type: application/json' \
  -d '{}' "https://$SITE_DOMAIN/api.php?a=status" | grep -q '"supporters":' || fail 'Revisa open_basedir, PDO SQLite y la carpeta privada de datos.'
