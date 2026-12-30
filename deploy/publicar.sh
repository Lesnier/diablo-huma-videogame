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
runuser -u www -- "$php_bin" -d display_errors=0 founders/worker.php
printf '* * * * * www %s -d display_errors=0 %s/founders/worker.php\n' "$php_bin" "$1" > /etc/cron.d/diablo-huma-founders
chmod 644 /etc/cron.d/diablo-huma-founders
INSTALL
# No se borran archivos de aaPanel ni se sincronizan datos del VPS.
rsync -rtz --no-owner --no-group --omit-dir-times --chmod=F644,D755 --perms \
  --delay-updates --exclude='.*' --exclude='*.sqlite*' --exclude='*.pem' \
  -e "$transport" public/ "$target:$site/"
rsync -rtz --perms --chmod=F640 -e "$transport" informe.php .env.example "$target:$private/"
# Diagnóstico de disponibilidad y prueba única autorizada del saludo SMTP.
$transport "$target" "cd '$private' && bash -se" <<'CHECK'
trap 'echo "HumaCheck error en línea $LINENO"' ERR
name=mail.lesinnovations.tech
old=$(postconf -xh smtp_helo_name)
echo "HumaCheck previo $old"
test "$old" = server.lesinnovations.tech || test "$old" = "$name"
echo "HumaCheck DNS externo ya verificado"
if [ "$old" != "$name" ]; then
  backup=$(mktemp /root/huma-postfix-main.XXXXXX)
  cat "$(postconf -h config_directory)/main.cf" > "$backup"
  baseline=0
  postfix check || baseline=$?
  echo "HumaCheck baseline=$baseline"
  postconf -e "smtp_helo_name = $name"
  check=0; reload=0; banner=0
  postfix check || check=$?
  effective=$(postconf -xh smtp_helo_name)
  echo "HumaCheck check=$check effective=$effective"
  if [[ "$check" = 0 || "$check" = "$baseline" ]] && [[ "$effective" = "$name" ]]; then
    postfix reload || reload=$?
    sleep 3
    timeout 12 bash -c 'exec 3<>/dev/tcp/127.0.0.1/25; read -r code line <&3; echo "HumaCheck SMTP $code"; test "${code:0:3}" = 220' || banner=$?
  else reload=1; fi
  echo "HumaCheck reload=$reload banner=$banner"
  if [[ "$reload" != 0 || "$banner" != 0 ]]; then
    journalctl -u postfix --no-pager -n 15 | grep -oE 'warning: [^:]{1,60}|fatal: [^:]{1,60}|error: [^:]{1,60}' | head -4 || true
    echo "HumaCheck reversión verificación de Postfix"
    cat "$backup" > "$(postconf -h config_directory)/main.cf"
    postfix reload
    exit 1
  fi
  sleep 4
fi
echo "HumaCheck EHLO $(postconf -xh smtp_helo_name)"
runuser -u www -- php -d display_errors=0 <<'PHP'
<?php
require 'founders/worker.php';
$db=new PDO('sqlite:data/huma.sqlite');
$db->exec('PRAGMA query_only=ON');
$row=$db->query("SELECT c.session,c.issued,d.live,d.name,f.public_code FROM certificates c JOIN donors d USING(session) JOIN founders f USING(live,email) WHERE d.live=0 AND d.email='fundador-huma-1@example.com' ORDER BY c.issued LIMIT 1")->fetch(PDO::FETCH_ASSOC);
if(!$row || !str_starts_with($row['public_code'],'TEST-'))exit(1);
$mail=message($row,'lesinnov@gmail.com','support@lesinnovations.tech');
$mail->MessageID='<prueba-ehlo-52675504900@huma.lesinnovations.tech>';
$mail->isSMTP();
$mail->Host='127.0.0.1';
$mail->Port=25;
$mail->SMTPAutoTLS=false;
$mail->Timeout=15;
$flag='data/prueba-ehlo-52675504900';
if(!file_exists($flag)){
  if(!fopen($flag,'x'))exit(1);
  $mail->send();
  echo "HumaCheck certificado aceptado por SMTP local\n";
}
PHP
CHECK
$transport "$target" "cd '$private' && bash -s" <<'MAILCHECK'
mid=prueba-ehlo-52675504900@huma.lesinnovations.tech
[ -n "$mid" ] || exit 1
logs() {
  if test -r /var/log/maillog; then tail -n 3000 /var/log/maillog;
  elif test -r /var/log/mail.log; then tail -n 3000 /var/log/mail.log;
  else journalctl --since '1 hour ago' --no-pager; fi
}
for n in 1 2 3 4 5 6; do
  queue=$(logs | grep -F "message-id=<$mid>" | sed -nE 's/.*: ([A-Za-z0-9]+): message-id=.*/\1/p' | tail -1)
  if [[ -n "$queue" ]]; then
    result=$(logs | grep -F ": $queue: " | grep -Fi 'to=<lesinnov@gmail.com>' | tail -1)
    if [[ -n "$result" ]]; then
      echo "HumaCheck $(echo "$result" | grep -oE 'relay=[a-zA-Z0-9.-]+|dsn=[0-9.]+|status=[a-z]+|[245][0-9][0-9] [245]\.[0-9]\.[0-9]+|timed out|refused|blocked|unauthenticated' | xargs)"
      if [ -r /var/log/rspamd/rspamd.log ]; then
        flags=$(grep -F "$mid" /var/log/rspamd/rspamd.log | grep 'rspamd_task_write_log' | tail -1 | grep -oE 'no action|add header|reject|[A-Z_0-9]{4,}\([0-9.-]+\)' | xargs)
        echo "HumaCheck Rspamd $flags"
      fi
      break
    fi
  fi
  sleep 5
done
MAILCHECK
unset SSH_PASSWORD SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
curl --fail --silent --show-error --retry 2 --max-time 20 "https://$SITE_DOMAIN/index.html" | grep -i '<canvas\|<title' >/dev/null
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://$SITE_DOMAIN/api.php")
[[ "$status" == 405 ]] || { echo "Revisa PHP-FPM y Nginx. Se esperaba HTTP 405 en GET api.php, llegÃ³ $status"; exit 1; }

# Verificar SQLite y PHP con una consulta que no registra visitas ni inicia pagos.
curl --fail --silent --show-error --max-time 20 -H 'Content-Type: application/json' \
  -d '{}' "https://$SITE_DOMAIN/api.php?a=status" | grep -q '"supporters":' || fail 'Revisa open_basedir, PDO SQLite y la carpeta privada de datos.'
