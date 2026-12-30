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
# PHP-FPM debe poder leer la configuración privada y escribir las estadísticas.
$transport "$target" "bash -s -- '$site' '$private'" <<'CHECK'
set -eu
ini="$1/.user.ini"
private=$2
[ -f "$ini" ] || exit 0
[ ! -L "$ini" ] && [ ! -L "$private" ] || exit 1
pattern='^[[:space:]]*open_basedir[[:space:]]*='
grep -Eq "$pattern" "$ini" || exit 0
grep -E "$pattern" "$ini" | grep -Fq "$private/" && exit 0
# Solo modificar el formato simple de aaPanel. Conservar la lista de rutas existente.
[ "$(grep -Ec "$pattern" "$ini")" = 1 ]
grep -Eq "${pattern}[[:space:]]*/[a-zA-Z0-9./_:-]+$" "$ini"
grep -E "$pattern" "$ini" | grep -Fq "$1/"
umask 077
backup=$(mktemp "$private/ini-before-huma.XXXXXX")
cat "$ini" > "$backup"
locked=$(lsattr -d "$ini" | cut -d' ' -f1)
restore_lock() {
  case "$locked" in *i*) chattr +i "$ini";; esac
}
trap restore_lock EXIT
case "$locked" in *i*) chattr -i "$ini";; esac
if ! sed -E "/$pattern/s|$|:$private/|" "$backup" > "$ini" || ! grep -Fq "$private/" "$ini"; then
  cat "$backup" > "$ini"
  exit 1
fi
echo 'PHP: acceso limitado al directorio privado de la demo añadido.'
CHECK
# No se borran archivos de aaPanel ni se sincronizan datos del VPS.
rsync -rtz --no-owner --no-group --omit-dir-times --chmod=F644,D755 --perms \
  --delay-updates --exclude='.*' --exclude='*.sqlite*' --exclude='*.pem' \
  -e "$transport" public/ "$target:$site/"
rsync -rtz --perms --chmod=F640 -e "$transport" informe.php .env.example "$target:$private/"
unset SSH_PASSWORD SSH_ASKPASS SSH_ASKPASS_REQUIRE DISPLAY
curl --fail --silent --show-error --retry 2 --max-time 20 "https://$SITE_DOMAIN/index.html" | grep -i '<canvas\|<title' >/dev/null
status=$(curl -sS --max-time 20 -o /dev/null -w '%{http_code}' "https://$SITE_DOMAIN/api.php")
[[ "$status" == 405 ]] || { echo "Revisa PHP-FPM y Nginx. Se esperaba HTTP 405 en GET api.php, llegÃ³ $status"; exit 1; }
