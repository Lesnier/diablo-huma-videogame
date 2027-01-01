<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
// Desde el directorio privado del VPS. Nunca imprimir datos personales en Actions.
$env = parse_ini_file('.env', false, INI_SCANNER_RAW);
$file = (getenv('HUMA_DATA') ?: ($env['HUMA_DATA'] ?? 'data')).'/huma.sqlite';
if (!$env || !is_file($file)) {
    fwrite(STDERR, "HumaCheck datos no disponibles\n");
    exit(1);
}
$db = new PDO('sqlite:'.$file, null, null, [
    PDO::SQLITE_ATTR_OPEN_FLAGS => PDO::SQLITE_OPEN_READONLY,
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
]);
$db->exec('PRAGMA query_only=ON');
$found = false;
if ($db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='certificates'")->fetchColumn()) {
    $q = $db->prepare('SELECT issued, sent, attempts, described, d.email
        FROM donors d JOIN certificates USING(session)
        WHERE live=1 AND cents=200 AND issued>=? ORDER BY issued DESC LIMIT 5');
    $q->execute([time()-86400]);
    foreach ($q as $row) {
        $found = true;
        printf("HumaCheck webhook registrado hace %d min, destino distinto del contacto=%s, SMTP=%s, reintentos=%d, descripcion Stripe=%s\n",
            intdiv(time()-(int)$row['issued'],60),
            strcasecmp(trim($row['email']), 'lesinnov@gmail.com') ? 'si' : 'no',
            $row['sent'] ? 'aceptado' : 'pendiente', $row['attempts'],
            $row['described'] ? 'actualizada' : 'pendiente');
    }
}
if (!$found) echo "HumaCheck sin aportes reales de USD 2 registrados en 24 horas\n";

function stripeRead(string $path, string $key): array {
    $ch = curl_init('https://api.stripe.com/v1/'.$path);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_TIMEOUT=>15, CURLOPT_USERPWD=>$key.':']);
    $result = json_decode((string)curl_exec($ch), true);
    $status = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    if ($status !== 200 || !isset($result['data'])) {
        echo "HumaCheck consulta Stripe no disponible HTTP $status\n";
        return [];
    }
    return $result;
}
$key = trim($env['STRIPE_SECRET']??'');
if (!str_starts_with($key,'sk_live_') || ($env['HUMA_LIVE']??'')!=='yes') exit(1);
$hooks = stripeRead('webhook_endpoints?limit=100',$key);
if ($hooks) {
    $matched = false;
    foreach ($hooks['data'] as $hook) {
        if ($hook['url'] !== 'https://huma.lesinnovations.tech/api.php?a=hook') continue;
        $matched = true;
        $events = $hook['enabled_events'];
        printf("HumaCheck destino de produccion activo=%s, Checkout completado habilitado=%s\n",
            $hook['status']==='enabled'?'si':'no',
            array_intersect(['*','checkout.session.completed'],$events)?'si':'no');
    }
    if (!$matched) echo "HumaCheck destino exacto ausente en pagina de endpoints\n";
}
$sessions = stripeRead('checkout/sessions?'.http_build_query(['created'=>['gte'=>time()-86400],'limit'=>100]),$key);
if ($sessions) {
    $pending = 0;
    $lookup = $db->prepare('SELECT 1 FROM donors WHERE session=?');
    foreach ($sessions['data'] as $s) {
        if (!$s['livemode'] || $s['mode']!=='payment' || $s['status']!=='complete' ||
            $s['payment_status']!=='paid' || $s['currency']!=='usd' || $s['amount_total']!==200 ||
            ($s['metadata']['game']??'')!=='huma-v1') continue;
        $lookup->execute([$s['id']]);
        if ($lookup->fetchColumn()) continue;
        $pending++;
        $candidate = $s;
        $email = trim($s['customer_details']['email']??'');
        printf("HumaCheck pago confirmado sin registro, correo valido y coincide con formulario=%s\n",
            filter_var($email,FILTER_VALIDATE_EMAIL) && !strcasecmp($email,trim($s['customer_email']??''))?'si':'no');
    }
    echo "HumaCheck pendientes en Stripe: $pending\n";
}
if (($argv[1]??'') !== 'recover') exit;
if (($pending??0)!==1 || ($sessions['has_more']??true) ||
    $candidate['created'] < strtotime('2026-12-31 01:00:10 UTC') ||
    $candidate['created'] > strtotime('2027-01-01 01:00:10 UTC') ||
    !filter_var($email,FILTER_VALIDATE_EMAIL) || strcasecmp($email,trim($candidate['customer_email']??'')) ||
    !strcasecmp($email,'lesinnov@gmail.com') || empty($candidate['payment_intent']) ||
    empty($candidate['metadata']['nombre']) || !str_starts_with($candidate['id'],'cs_live_') ||
    ($candidate['success_url']??'')!=='https://huma.lesinnovations.tech/?pago=ok') {
    echo "HumaCheck recuperacion omitida por validacion\n";
    exit(1);
}
require '/www/wwwroot/huma.lesinnovations.tech/fundadores.php';
$write = new PDO('sqlite:'.$file,null,null,[PDO::SQLITE_ATTR_OPEN_FLAGS=>PDO::SQLITE_OPEN_READWRITE]);
$write->exec('PRAGMA busy_timeout=4000');
recordContribution($write,$candidate,time());
echo "HumaCheck aporte recuperado para el proceso habitual de certificados\n";
