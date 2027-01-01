<?php
declare(strict_types=1);

function founderCopy(array $row, bool $inGame = false): array {
    $name = preg_replace('/\s+/u',' ',trim($row['name']));
    $code = founderCode($row);
    $title = $row['live'] ? '¡Ya eres parte de la comunidad fundadora!' : 'Certificado de prueba';
    $thanks = $row['live']
        ? '¡Gracias por tu aporte de USD '.number_format($row['cents']/100,2,',','.').'!'
        : 'No se realizó ningún cobro real. Este certificado es de prueba.';
    $story = 'Imagina que alguien al otro lado del mundo descubre el Quilotoa por primera vez jugando Diablo Huma. Cuando eso pase, podrás decir «¡Yo ayudé a crear este juego!».';
    $invite = '¿Qué rincón del Ecuador te gustaría explorar en el próximo nivel? '.
        ($inGame ? 'Cuéntanos en respuesta al correo de tu certificado.' : 'Responde a este correo y cuéntanos.').
        ' ¡Queremos diseñarlo con nuestra comunidad!';
    $guide = $row['live']
        ? ($inGame ? 'Guarda tu PDF.' : 'Guarda el certificado PDF adjunto.').
          ' Cuando lancemos el juego, ingresa este código para activar tus beneficios de fundador. Te avisaremos por correo cuando se abra el acceso anticipado.'
        : 'El PDF es una muestra. Este código de prueba no activa beneficios.';
    return compact('name','code','title','thanks','story','guide','invite');
}

function founderEmail(array $row): array {
    ['name'=>$name,'code'=>$code,'title'=>$title,'thanks'=>$thanks,'story'=>$story,
     'guide'=>$guide,'invite'=>$invite] = founderCopy($row);
    $text = "¡Hola, $name!\n\n$title\n$thanks\n\n$story\n\nTu código de fundador es $code.\n$guide\n\n$invite\n\nEquipo de Diablo Huma\nLes Innovations\nhttps://lesinnovations.tech\n+593998826307";
    $name = htmlspecialchars($name,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
    $code = htmlspecialchars($code,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
    $html = <<<HTML
<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Diablo Huma · Certificado de fundador</title>
<style>@media(max-width:480px){.pad{padding:22px!important}.brand{font-size:28px!important}.hero{width:100px!important}.title{font-size:24px!important}}</style>
</head><body style="margin:0;background:#f3efe6;font-family:Arial,sans-serif;color:#152747">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3efe6"><tr><td align="center" style="padding:18px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffaf0" style="max-width:580px;border-radius:18px;overflow:hidden;font-family:Arial,sans-serif;color:#152747">
<tr><td bgcolor="#142748" style="border-bottom:5px solid #ffb733">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td class="pad" style="padding:24px 0 24px 34px">
<div class="brand" style="font:900 38px/1.05 Arial,sans-serif;color:#ffcd4d;letter-spacing:-1px">DIABLO <span style="color:#fffaf0">HUMA</span></div>
<div style="color:#ffcd4d;font:bold 12px/1.6 Arial,sans-serif;letter-spacing:3px;margin-top:9px">LOS TRES SOLES</div></td>
<td width="30%" align="center" style="padding:8px 14px 6px 0"><img class="hero" src="cid:huma@lesinnovations.tech" width="135" alt="" style="display:block;height:auto"></td>
</tr></table></td></tr>
<tr><td class="pad" style="padding:28px 34px 24px;font-size:16px;line-height:1.5;overflow-wrap:anywhere">
<strong style="color:#a32943">¡Hola, $name!</strong>
<h1 class="title" style="font:bold 29px/1.12 Arial,sans-serif;margin:8px 0 16px;color:#142748">$title</h1>
<p style="margin:0 0 12px"><strong>$thanks</strong></p>
<p style="margin:0 0 20px">$story</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td align="center" bgcolor="#ffedb9" style="padding:15px 6px;border:2px dashed #d88b27;border-radius:14px">
<div style="color:#853224;font-size:12px;font-weight:bold;letter-spacing:1.5px">TU CÓDIGO DE FUNDADOR</div>
<div style="font:bold 30px/1.3 monospace;letter-spacing:3px;color:#142748;overflow-wrap:anywhere">$code</div>
</td></tr></table>
<p style="margin:16px 0 20px">$guide</p>
<p style="border-top:1px solid #e8d7b3;padding-top:18px;margin:0 0 16px">$invite</p>
<strong style="color:#a32943">Equipo de Diablo Huma</strong>
</td></tr>
<tr><td align="center" bgcolor="#142748" style="padding:18px 10px;color:#fffaf0;font-size:15px;line-height:1.8">
<strong style="color:#ffcd4d;font-size:17px">Les Innovations</strong><br>
<a style="color:#fffaf0" href="https://lesinnovations.tech">lesinnovations.tech</a> &nbsp;·&nbsp;
<a style="color:#fffaf0;white-space:nowrap" href="tel:+593998826307">+593998826307</a>
</td></tr></table></td></tr></table></body></html>
HTML;
    return [$html,$text];
}
