<?php
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
$dev=is_file(__DIR__.'/public/api.php');
$envPath=getenv('HUMA_ENV_FILE')?:($dev?__DIR__.'/privado':__DIR__).'/.env';
$env=is_file($envPath)?parse_ini_file($envPath,false,INI_SCANNER_RAW):[];
$file=(getenv('HUMA_DATA')?:($env['HUMA_DATA']??($dev?__DIR__.'/privado':dirname($envPath).'/data'))).'/huma.sqlite';
if(!is_file($file))exit("Sin actividad todavía.\n");
$db=new PDO('sqlite:'.$file);
if (($argv[1]??'')==='fundador') {
    $q=$db->prepare('SELECT number,live FROM founders WHERE public_code=?');
    $q->execute([strtoupper(trim($argv[2]??''))]);
    echo json_encode($q->fetch(PDO::FETCH_ASSOC)?:null)."\n";
    exit;
}
if(($argv[1]??'')==='invitaciones'){
    $q=$db->query('SELECT min(name) nombre, lower(email) correo, sum(cents)/100.0 usd FROM donors WHERE live=1 GROUP BY lower(email)');
    echo json_encode($q->fetchAll(PDO::FETCH_ASSOC),JSON_PRETTY_PRINT|JSON_UNESCAPED_UNICODE)."\n";
    exit;
}
foreach([
'Total'=>"SELECT SUM(action='visit') visitas, COUNT(DISTINCT CASE WHEN action='play' THEN visitor END) jugadores, SUM(action='play') partidas, SUM(action='win') victorias FROM activity",
'Campañas'=>"SELECT day,source,campaign,SUM(action='visit') visitas, SUM(action='play') partidas, SUM(action='win') victorias FROM activity GROUP BY day,source,campaign ORDER BY day DESC",
'Mundos'=>"SELECT world,SUM(action='play') partidas,SUM(action='win') victorias FROM activity WHERE action!='visit' GROUP BY world",
'Aportes'=>"SELECT live,COUNT(*) aportes,COUNT(DISTINCT lower(email)) personas,SUM(cents)/100.0 usd FROM donors GROUP BY live"
] as $title=>$sql){
echo $title."\n";
foreach($db->query($sql) as $row)echo json_encode(array_filter($row,'is_string',ARRAY_FILTER_USE_KEY),JSON_UNESCAPED_UNICODE)."\n";
}

if ($db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='certificates'")->fetchColumn()) {
    echo "Certificados por entorno\n";
    $rows=$db->query('SELECT live,COUNT(DISTINCT number) fundadores,COUNT(*) certificados,
        COUNT(sent) aceptados_smtp, SUM(sent IS NULL) sin_enviar, SUM(described=0) stripe_pendiente
        FROM donors JOIN certificates USING(session) JOIN founders USING(live,email) GROUP BY live');
    foreach($rows->fetchAll(PDO::FETCH_ASSOC) as $row) echo json_encode($row)."\n";
}
