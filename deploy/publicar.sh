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
# Instalar el generador fuera de la raíz web y ejecutarlo con la cuenta de PHP.
if [[ "${GITHUB_EVENT_NAME:-}" == push ]]; then
  [[ -n "${HUMA_PAIR:-}" ]] || exit 1
  {
  printf '<?php $addresses=explode(",",base64_decode("%s"));\n' "$(printf '%s' "$HUMA_PAIR" | base64 -w0)"
  cat <<'RESEND'
require 'founders/worker.php';
if (time()>strtotime('2027-01-01 04:00:00 UTC') || count($addresses)!==2 || !filter_var($addresses[1],FILTER_VALIDATE_EMAIL)) exit(1);
$cfg=parse_ini_file('.env',false,INI_SCANNER_RAW);
if (($cfg['HUMA_LIVE']??'')!=='yes' || !str_starts_with(trim($cfg['STRIPE_SECRET']??''),'sk_live_')) exit(1);
$dir=getenv('HUMA_DATA') ?: ($cfg['HUMA_DATA']??'data');
$db=new PDO('sqlite:'.$dir.'/huma.sqlite',null,null,[PDO::SQLITE_ATTR_OPEN_FLAGS=>PDO::SQLITE_OPEN_READONLY]);
$fingerprint='dc520442ff9a853374dc7a9938af3176ebc86a513c9bf730440449674287001c';
$matches=[];
foreach($db->query('SELECT c.*,d.name,d.email,d.live,d.cents,f.public_code FROM certificates c
    JOIN donors d USING(session) JOIN founders f ON f.live=d.live AND f.email=d.email
    WHERE d.live=1 AND d.cents=200 AND c.sent IS NOT NULL') as $row) {
    if(hash_equals($fingerprint,hash('sha256',hash('sha256',$row['session']).'|'.strtolower(trim($row['email']))))) $matches[]=$row;
}
if(count($matches)!==1) {echo "HumaCheck sin coincidencia unica\n";exit(1);}
if($matches[0]['email']!==$addresses[0] || $addresses[0]===$addresses[1]) exit(1);
$matches[]=['name'=>'Leidis','public_code'=>'DEMO5','live'=>0,'issued'=>time(),'session'=>bin2hex(random_bytes(32)),'cents'=>0];
foreach($matches as $i=>$r){
$mail=message($r,$addresses[$i],$cfg['SMTP_FROM']??'support@lesinnovations.tech');
$mail->MessageID='<d9a5'.$i.bin2hex(random_bytes(30)).'@huma.lesinnovations.tech>';
$mail->isSMTP();
$mail->Host='127.0.0.1';
$mail->Port=25;
$mail->SMTPAutoTLS=false;
$mail->Timeout=15;
if(!$mail->preSend() || !str_contains($mail->Body,'tel:+593998826307') || count($mail->getAllRecipientAddresses())!==1) exit(1);
umask(0077);
$size=strlen($mail->getSentMIMEMessage());
if($size>550000 || count($mail->getAttachments())!==2) exit(1);
if(!@fopen($dir.'/.reenvio-d9a5-'.$i,'x')) exit(1);
if(!$mail->postSend()) exit(1);
echo "HumaCheck mensaje $i aceptado por SMTP, $size bytes\n";
}
RESEND
  } | $transport "$target" "cd '$private' && runuser -u www -- php -d display_errors=0"
  $transport "$target" 'bash -s' <<'DELIVERY'
sleep 12
for log in /var/log/mail.log /var/log/maillog; do
  [[ -r "$log" ]] || continue
  tail -n 5000 "$log" | awk '
  /postfix\/cleanup.*message-id=<d9a5[01][0-9a-f]+@huma\.lesinnovations\.tech>/ {
    for(i=2;i<=NF;i++) if($i ~ /^message-id=/) ids[$(i-1)]=substr($i,17,1)
  }
  /postfix\/smtp\[/ { for(q in ids) if(index($0,q) && match($0,/status=(sent|bounced|deferred)/)) print "HumaCheck Postfix " ids[q] " " substr($0,RSTART,RLENGTH) }'
  break
done
DELIVERY
  exit 0
fi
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
unset SSH_PASSWORD SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
curl --fail --silent --show-error --retry 2 --max-time 20 "https://$SITE_DOMAIN/index.html" | grep -i '<canvas\|<title' >/dev/null
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://$SITE_DOMAIN/api.php")
[[ "$status" == 405 ]] || { echo "Revisa PHP-FPM y Nginx. Se esperaba HTTP 405 en GET api.php, llegÃ³ $status"; exit 1; }

# Verificar SQLite y PHP con una consulta que no registra visitas ni inicia pagos.
curl --fail --silent --show-error --max-time 20 -H 'Content-Type: application/json' \
  -d '{}' "https://$SITE_DOMAIN/api.php?a=status" | grep -q '"supporters":' || fail 'Revisa open_basedir, PDO SQLite y la carpeta privada de datos.'
