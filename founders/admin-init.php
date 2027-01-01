<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli') exit;
umask(0077);
$env=getenv('HUMA_ENV_FILE')?:dirname(__DIR__).'/.env';
$cfg=parse_ini_file($env,false,INI_SCANNER_RAW);
if($cfg===false)exit(1);
$dir=getenv('HUMA_DATA')?:($cfg['HUMA_DATA']??dirname($env).'/data');
if(!is_dir($dir) && !mkdir($dir,0700,true))exit(1);
$file=$dir.'/admin-inicial.txt';
if(is_file($dir.'/.panel-hash') || is_file($file))exit;
$code=rtrim(strtr(base64_encode(random_bytes(18)),'+/','-_'),'=');
$out=fopen($file,'x');
if(!$out || fwrite($out,$code."\n")!==25)exit(1);
fclose($out);
