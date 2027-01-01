<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json');
header('Cache-Control: no-store');
function reply(array $data=[],int $code=200):never{
    http_response_code($code); echo json_encode($data); exit;
}
set_exception_handler(function(Throwable $e){error_log('Huma API '.get_class($e));reply([],500);});
if($_SERVER['REQUEST_METHOD']!=='POST')reply([],405);
if(!str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json'))reply([],415);
$raw=file_get_contents('php://input',false,null,0,524289);
if(strlen($raw)>524288)reply([],413);
$d=json_decode($raw,true);
if(!is_array($d))reply([],400);
$a=$_GET['a']??'';
// El servidor web solo publica public/ (o su contenido en la raíz de aaPanel).
// En producción, el directorio privado es hermano de la raíz web.
$private=basename(__DIR__)==='public'?dirname(__DIR__).'/privado':__DIR__.'-private';
$envPath=getenv('HUMA_ENV_FILE')?:$private.'/.env';
$settings=is_file($envPath)?parse_ini_file($envPath,false,INI_SCANNER_RAW):[];
if($settings===false){error_log('Huma: configuración privada ilegible'); $settings=[];}
$setting=static function(string $name,string $default='')use($settings):string{
    $v=getenv($name);
    return trim((string)($v===false?($settings[$name]??$default):$v));
};
$key=$setting('STRIPE_SECRET');
$secret=$setting('STRIPE_WEBHOOK');
$url=rtrim($setting('HUMA_URL'),'/');
$live=str_starts_with($key,'sk_live_');
$ready=($live?$setting('HUMA_LIVE')==='yes':str_starts_with($key,'sk_test_'))&&str_starts_with($secret,'whsec_')&&preg_match('~^https://[a-z0-9.-]+$~i',$url);
$dir=$setting('HUMA_DATA',basename(__DIR__)==='public'?$private:dirname($envPath).'/data');
umask(0077);
if(!is_dir($dir)&&!mkdir($dir,0700,true)&&!is_dir($dir))reply([],503);
$db=new PDO('sqlite:'.$dir.'/huma.sqlite');
$db->exec('PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS activity(day TEXT, action TEXT, world INTEGER, visitor TEXT, source TEXT, campaign TEXT);
CREATE TABLE IF NOT EXISTS donors(session TEXT PRIMARY KEY, created INTEGER, name TEXT, email TEXT, cents INTEGER, live INTEGER);
CREATE TABLE IF NOT EXISTS throttle(id TEXT PRIMARY KEY,n INTEGER,expires INTEGER);');
if($a==='hook'){
    if(!$ready)reply([],503);
    $values=[];
    foreach(explode(',',$_SERVER['HTTP_STRIPE_SIGNATURE']??'') as $kv){
        $pair=explode('=',trim($kv),2);
        if(count($pair)===2)$values[$pair[0]][]=$pair[1];
    }
    $t=$values['t'][0]??'0';
    if(!ctype_digit($t)||abs(time()-(int)$t)>300)reply([],400);
    $expected=hash_hmac('sha256',$t.'.'.$raw,$secret);
    $ok=false;
    foreach($values['v1']??[] as $sig)if(hash_equals($expected,$sig))$ok=true;
    if(!$ok)reply([],400);
    $s=$d['data']['object']??[];
    if(in_array($d['type']??'',['checkout.session.completed','checkout.session.async_payment_succeeded'],true)
        &&($s['metadata']['game']??'')==='huma-v1'&&($s['payment_status']??'')==='paid'
        &&($s['currency']??'')==='usd'&&($s['livemode']??null)===$live&&$s['amount_total']>=100){
        require_once __DIR__.'/fundadores.php';
        recordContribution($db,$s,(int)($d['created']??$s['created']));
    }
    reply(['received'=>true]);
}
if($a==='status'){
    $count=$db->query("SELECT COUNT(DISTINCT lower(trim(email))) FROM donors WHERE live=1 AND trim(email)<>''")->fetchColumn();
    reply(['ready'=>(bool)$ready,'live'=>$live&&$ready,'supporters'=>(int)$count]);
}
if(!in_array($a,['visit','play','win','retry','support','pay','certificate'],true))reply([],404);
$minute=intdiv(time(),60);
$id=hash('sha256',($_SERVER['REMOTE_ADDR']??'').$minute.(in_array($a,['pay','certificate'],true)?$a:'v'));
$db->exec('DELETE FROM throttle WHERE expires < '.time());
$db->prepare('INSERT INTO throttle VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1')->execute([$id,time()+90]);
$q=$db->prepare('SELECT n FROM throttle WHERE id=?');$q->execute([$id]);
if($q->fetchColumn()>($a==='pay'?10:240))reply([],429);
if($a==='certificate'){
    $ref=$d['ref']??'';
    if(!is_string($ref)||!preg_match('/^[a-f0-9]{24}$/D',$ref))reply([],403);
    $token=$_COOKIE['__Host-huma-'.$ref]??'';
    if(!is_string($token)||!$token)reply([],403);
    require_once __DIR__.'/descargas.php';
    $row=downloadRow($db,$token,$live);
    if($row===null)reply([],403);
    if(!$row)reply(['pending'=>true],202);
    $lib=basename(__DIR__)==='public'?dirname(__DIR__).'/founders':$private.'/founders';
    if(empty($row['public_code'])){
        require_once $lib.'/codigos.php';
        assignCodes($db);
        $row=downloadRow($db,$token,$live);
        if(empty($row['public_code']))reply(['pending'=>true],202);
    }
    require_once $lib.'/certificate.php';
    if(($d['download']??false)!==true){
        require_once $lib.'/correo.php';
        reply(['available'=>true,'live'=>$live,'receipt'=>founderCopy($row,true),
            'purchase'=>$live ? ['id'=>$row['event_id'],'cents'=>(int)$row['cents']] : null]);
    }
    require_once $lib.'/vendor/autoload.php';
    $pdf=certificate($row);
    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="Diablo-Huma.pdf"');
    header('X-Content-Type-Options: nosniff');
    echo $pdf;
    exit;
}
$clean=fn($s)=>is_string($s)?substr(preg_replace('/[^a-zA-Z0-9_.-]/','',$s),0,64):'';
$uid=$clean($d['uid']??'');
$visitor=$uid?hash('sha256',$uid):null;
$source=$clean($d['source']??'');
$campaign=$clean($d['campaign']??'');
$refClick=$d['supportRef']??null;
if(!in_array($a,['pay','support'],true)||!is_string($refClick)||
    !preg_match('/^(map|play):[0-9]{1,10}(-[0-9]{1,10}){3}$/D',$refClick))$refClick=null;
function ensureColumn(PDO $db,string $table,string $column,string $type):void{
    $exists=fn()=>in_array($column,$db->query("PRAGMA table_info($table)")->fetchAll(PDO::FETCH_COLUMN,1),true);
    if(!$exists()){
        try { $db->exec("ALTER TABLE $table ADD COLUMN $column $type"); }
        catch(PDOException $e){ if(!$exists())throw $e; }
    }
}
if($a==='pay'){
    if(!$ready)reply([],503);
    $n=trim((string)($d['nombre']??''));$email=trim((string)($d['correo']??''));$amount=(string)($d['amount']??'');
    if(!preg_match('/^\d{1,5}(\.\d{1,2})?$/D',$amount)||!filter_var($email,FILTER_VALIDATE_EMAIL)||$n===''||strlen($n)>180)reply([],422);
    $cents=(int)round(100*(float)$amount);
    if($cents<100||$cents>1000000)reply([],422);
    $ref=bin2hex(random_bytes(12));
    $curl=curl_init('https://api.stripe.com/v1/checkout/sessions');
    curl_setopt_array($curl,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_USERPWD=>$key.':',
        CURLOPT_POSTFIELDS=>http_build_query(['mode'=>'payment','customer_email'=>$email,'metadata'=>['game'=>'huma-v1','nombre'=>$n],
        'payment_intent_data'=>['description'=>'DIABLO HUMA | Aporte al desarrollo','metadata'=>['game'=>'huma-v1']],
        'success_url'=>$url.'/?pago=ok&ref='.$ref,'cancel_url'=>$url.'/?pago=volver',
        'line_items'=>[['quantity'=>1,'price_data'=>['currency'=>'usd','unit_amount'=>$cents,'product_data'=>['name'=>'Diablo Huma · Aporte al desarrollo']]]]])]);
    $result=json_decode((string)curl_exec($curl),true);
    if(empty($result['url'])||empty($result['id']))reply([],502);
    require_once __DIR__.'/descargas.php';
    $token=bin2hex(random_bytes(32));
    bindCheckout($db,$result['id'],$token);
    if($live) {
        // No bloquear el pago si falla la medición interna.
        try {
            $db->exec('CREATE TABLE IF NOT EXISTS attribution(
                session TEXT PRIMARY KEY, visitor TEXT, source TEXT, campaign TEXT, started INTEGER)');
            ensureColumn($db,'attribution','support_ref','TEXT');
            $db->prepare('INSERT OR IGNORE INTO attribution(session,visitor,source,campaign,started,support_ref) VALUES(?,?,?,?,?,?)')
                ->execute([$result['id'],$visitor,$source,$campaign,time(),$refClick]);
        } catch(Throwable $e) { error_log('Huma: atribución no disponible'); }
    }
    setcookie('__Host-huma-'.$ref,$token,['expires'=>time()+172800,'secure'=>true,
        'path'=>'/','httponly'=>true,'samesite'=>'Lax']);
    reply(['url'=>$result['url'],'live'=>$live,'cents'=>$cents]);
}
ensureColumn($db,'activity','recorded','INTEGER');
ensureColumn($db,'activity','support_ref','TEXT');
$now=time();
$db->prepare('INSERT INTO activity(day,action,world,visitor,source,campaign,recorded,support_ref) VALUES(?,?,?,?,?,?,?,?)')
    ->execute([gmdate('Y-m-d',$now-18000),$a,(int)($d['world']??0),$visitor,$source,$campaign,$now,$refClick]);
reply(['ready'=>(bool)$ready,'live'=>$live&&$ready]);
