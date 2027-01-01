<?php
declare(strict_types=1);
ini_set('display_errors','0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex, nofollow');
function respond(int $status,array $body=[]): never {
    http_response_code($status);
    echo json_encode($body,JSON_THROW_ON_ERROR|JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
set_exception_handler(static function(Throwable $e){
    error_log('Huma panel '.get_class($e).' '.$e->getLine());
    respond(503);
});
if ($_SERVER['REQUEST_METHOD']!=='POST' || ($_SERVER['HTTP_X_HUMA_ADMIN']??'')!=='1'
    || !str_starts_with($_SERVER['CONTENT_TYPE']??'','application/json')
    || !in_array($_SERVER['HTTP_SEC_FETCH_SITE']??'same-origin',['same-origin','none'],true)) respond(403);
$input=json_decode((string)file_get_contents('php://input',false,null,0,2048),true);
if (!is_array($input)) respond(400);
$root=dirname(__DIR__);
$private=basename($root)==='public'?dirname($root).'/privado':$root.'-private';
$env=getenv('HUMA_ENV_FILE')?:$private.'/.env';
$cfg=is_file($env)?parse_ini_file($env,false,INI_SCANNER_RAW):[];
$dir=getenv('HUMA_DATA')?:($cfg['HUMA_DATA']??dirname($env).'/data');
$hashFile=$dir.'/.panel-hash';
$bootstrap=$dir.'/admin-inicial.txt';
$hash=is_file($hashFile)?trim((string)file_get_contents($hashFile)):'';
if ((!$hash && !is_file($bootstrap)) || !is_file($dir.'/huma.sqlite')) respond(503);
$setup=$hash==='';
if ($setup && ($input['action']??'')!=='login') respond(401,['setup'=>true]);
umask(0077);
session_name('HumaPanel');
if (!isset($_COOKIE['HumaPanel']) && ($input['action']??'')!=='login') respond(401);
session_save_path($dir);
$cookiePath='/'.basename(__DIR__).'/';
session_set_cookie_params(['lifetime'=>0,'path'=>$cookiePath,'secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
if (!session_start(['use_strict_mode'=>1,'use_only_cookies'=>1,'gc_maxlifetime'=>28800])) respond(503);
$now=time();
$op=$input['action']??'';
if ($op==='logout') {
    $_SESSION=[];
    session_destroy();
    setcookie('HumaPanel','',['expires'=>1,'path'=>$cookiePath,'secure'=>true,'httponly'=>true,'samesite'=>'Strict']);
    respond(200,['ok'=>true]);
}
$signature=hash('sha256',$hash);
if ($op==='login') {
    $db=new PDO('sqlite:'.$dir.'/huma.sqlite');
    $db->exec('PRAGMA busy_timeout=3000');
    $id=hash('sha256','panel|'.($_SERVER['REMOTE_ADDR']??''));
    $db->prepare('DELETE FROM throttle WHERE id=? AND expires<=?')->execute([$id,$now]);
    $db->prepare('INSERT INTO throttle VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET n=n+1')->execute([$id,$now+600]);
    $q=$db->prepare('SELECT n FROM throttle WHERE id=?');
    $q->execute([$id]);
    if ($q->fetchColumn()>6) respond(429);
    $q->closeCursor();
    if (!is_string($input['password']??null) || ($input['user']??'')!=='admin') respond(401,['setup'=>$setup]);
    if ($setup) {
        $code=trim((string)file_get_contents($bootstrap));
        if(strlen($code)!==24 || !is_string($input['code']??null) || !hash_equals($code,trim($input['code']))) respond(401,['setup'=>true]);
        $password=$input['password'];
        if(strlen($password)<12 || strlen($password)>72 || $password===$code || str_contains($password,"\0")) respond(422);
        $hash=password_hash($password,PASSWORD_DEFAULT);
        $out=@fopen($hashFile,'x');
        if(!$out)respond(409);
        if(fwrite($out,$hash)!==strlen($hash))respond(503);
        fclose($out);
        unlink($bootstrap);
        $signature=hash('sha256',$hash);
    } elseif(!password_verify($input['password'],$hash)) respond(401);
    $db->prepare('DELETE FROM throttle WHERE id=?')->execute([$id]);
    if (!session_regenerate_id(true)) respond(503);
    $_SESSION=['auth'=>$signature,'until'=>$now+28800];
    respond(200,['ok'=>true]);
}
if (($_SESSION['until']??0)<=$now || !hash_equals($signature,$_SESSION['auth']??'')) respond(401);
session_write_close();
if ($op!=='stats') respond(400);
$range=$input['range']??'7';
if (!in_array($range,['1','7','30','all'],true)) respond(400);
require_once __DIR__.'/metrics.php';
$db=new PDO('sqlite:'.$dir.'/huma.sqlite',null,null,[PDO::SQLITE_ATTR_OPEN_FLAGS=>PDO::SQLITE_OPEN_READONLY]);
$db->exec('PRAGMA busy_timeout=3000; PRAGMA query_only=ON');
$db->beginTransaction();
$data=metrics($db,$range,$now);
$db->commit();
respond(200,$data);
