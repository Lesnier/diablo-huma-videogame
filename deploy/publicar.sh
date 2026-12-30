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
# No se borran archivos de aaPanel ni se sincronizan datos del VPS.
rsync -rtz --no-owner --no-group --omit-dir-times --chmod=F644,D755 --perms \
  --delay-updates --exclude='.*' --exclude='*.sqlite*' --exclude='*.pem' \
  -e "$transport" public/ "$target:$site/"
rsync -rtz --perms --chmod=F640 -e "$transport" informe.php .env.example "$target:$private/"
# Diagnóstico de disponibilidad y configuración única del entorno de prueba.
$transport "$target" "cd '$private' && HUMA_RUN=$GITHUB_RUN_ID php -d display_errors=0 -d log_errors=0" <<'DIAG'
<?php
function stopTest($why){echo "StripeCheck $why\n";exit;}
umask(0077);
if(is_link('.env')||!is_file('.env'))stopTest('archivo');
$old=file_get_contents('.env');
$env=parse_ini_string($old,false,INI_SCANNER_RAW);
$key=trim($env['STRIPE_SECRET']??'');
if(!str_starts_with($key,'sk_test_')||rtrim(trim($env['HUMA_URL']??''),'/')!=='https://huma.lesinnovations.tech')stopTest('entorno');
if(str_starts_with(trim($env['STRIPE_WEBHOOK']??''),'whsec_'))stopTest('ya configurado');
$pattern='/^[ \t]*STRIPE_WEBHOOK[ \t]*=[^\r\n]*/m';
if(preg_match_all($pattern,$old)!==1)stopTest('formato');
$dest='https://huma.lesinnovations.tech/api.php?a=hook';
function callStripe($path,$post=null){
 global $key;
 $c=curl_init('https://api.stripe.com/v1/webhook_endpoints'.$path);
 curl_setopt_array($c,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_USERPWD=>$key.':']);
 if($post!==null)curl_setopt_array($c,[CURLOPT_POSTFIELDS=>http_build_query($post),CURLOPT_HTTPHEADER=>['Idempotency-Key: huma-sandbox-checkout-'.getenv('HUMA_RUN')]]);
 $data=json_decode((string)curl_exec($c),true);
 if(curl_getinfo($c,CURLINFO_RESPONSE_CODE)!==200||!is_array($data))stopTest('API '.curl_getinfo($c,CURLINFO_RESPONSE_CODE));
 return $data;
}
$list=callStripe('?limit=100');
if($list['has_more'])stopTest('revisar lista');
foreach($list['data'] as $ep)if(rtrim($ep['url'],'/')===$dest)stopTest('destino existente');
$backup=tempnam(getcwd(),'env-pre-test-');
if(file_put_contents($backup,$old)!==strlen($old))stopTest('backup');
$tmp=tempnam(getcwd(),'env-new-');
if(!chgrp($tmp,filegroup('.env'))||!chmod($tmp,0640))stopTest('permisos');
if(file_get_contents('.env')!==$old)stopTest('cambio concurrente');
$ep=callStripe('',['url'=>$dest,'description'=>'Diablo Huma - Checkout Sandbox','enabled_events'=>['checkout.session.completed','checkout.session.async_payment_succeeded']]);
if($ep['livemode']!==false||$ep['url']!==$dest||!preg_match('/^whsec_[a-zA-Z0-9]+$/D',$ep['secret']??''))stopTest('revisar destino');
$new=preg_replace($pattern,'STRIPE_WEBHOOK='.$ep['secret'],$old);
if(file_put_contents($tmp,$new)!==strlen($new)||parse_ini_file($tmp,false,INI_SCANNER_RAW)['STRIPE_WEBHOOK']!==$ep['secret']||file_get_contents('.env')!==$old)stopTest('revisar guardado');
if(!rename($tmp,'.env'))stopTest('archivo privado');
stopTest('sandbox configurado');
DIAG
unset SSH_PASSWORD SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
curl --fail --silent --show-error --retry 2 --max-time 20 "https://$SITE_DOMAIN/index.html" | grep -i '<canvas\|<title' >/dev/null
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://$SITE_DOMAIN/api.php")
[[ "$status" == 405 ]] || { echo "Revisa PHP-FPM y Nginx. Se esperaba HTTP 405 en GET api.php, llegÃ³ $status"; exit 1; }

# Verificar SQLite y PHP con una consulta que no registra visitas ni inicia pagos.
curl --fail --silent --show-error --max-time 20 -H 'Content-Type: application/json' \
  -d '{}' "https://$SITE_DOMAIN/api.php?a=status" | grep -q '"supporters":' || fail 'Revisa open_basedir, PDO SQLite y la carpeta privada de datos.'
