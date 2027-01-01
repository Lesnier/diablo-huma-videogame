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
