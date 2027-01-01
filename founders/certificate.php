<?php
declare(strict_types=1);
use Dompdf\Dompdf;

function founderCode(array $row): string {
    if (empty($row['public_code'])) throw new RuntimeException('Código pendiente');
    return $row['public_code'];
}

function certificate(array $row): string {
    $pdf = new Dompdf(['isRemoteEnabled'=>false,'isPhpEnabled'=>false,'chroot'=>__DIR__]);
    $pdf->setPaper([0,0,840,560]);
    $path = is_file(__DIR__.'/huma.png') ? __DIR__.'/huma.png' : dirname(__DIR__).'/public/huma.png';
    $hero = base64_encode(file_get_contents($path));
    $code = founderCode($row);
    $raw = preg_replace('/\s+/u',' ',trim($row['name']));
    $font = $pdf->getFontMetrics()->getFont('DejaVu Sans','bold');
    $codeSize = min(19, 242*19/max(1,$pdf->getFontMetrics()->getTextWidth($code,$font,19)));
    $width = $pdf->getFontMetrics()->getTextWidth($raw,$font,32);
    $size = max(7,min(32, 32*450/max(1,$width)));
    $name = htmlspecialchars($raw,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
    $date = (new DateTimeImmutable('@'.$row['issued']))->setTimezone(new DateTimeZone('America/Guayaquil'));
    $month = explode(' ','enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre')[(int)$date->format('n')-1];
    $day = $date->format('j').' de '.$month.' de '.$date->format('Y');
    $test = $row['live'] ? '' : ' · MUESTRA DE PRUEBA';
    $pdf->loadHtml(<<<HTML
<!doctype html><html lang="es"><meta charset="utf-8"><style>
@page { margin:0 }
body {margin:0;font-family:"DejaVu Sans"; color:#142345;font-size:13pt}
div,img {position:absolute}
</style><body>
<div style="width:840pt;height:560pt;background:#132547"></div>
<div style="top:17pt;left:17pt;width:804pt;height:524pt;border:1pt solid #edb649"></div>
<div style="top:26pt;left:26pt;width:518pt;height:508pt;background:#fff8e8"></div>
<div style="left:65pt;top:58pt;font-size:11pt;font-weight:bold;letter-spacing:2pt;color:#a92a49">Les Innovations{$test}</div>
<div style="left:62pt;top:91pt;font-size:37pt;font-weight:bold">DIABLO HUMA</div>
<div style="left:66pt;top:149pt;font-size:12pt;letter-spacing:4pt;color:#9e3642">LOS TRES SOLES</div>
<div style="left:65pt;top:191pt;width:433pt;border-top:1pt solid #d8ae69"></div>
<div style="left:65pt;top:217pt;font-size:15pt;font-weight:bold">Certificado de la comunidad fundadora</div>
<div style="left:65pt;top:260pt;font-size:{$size}pt;font-weight:bold;white-space:nowrap;color:#a92a49">{$name}</div>
<div style="left:65pt;top:329pt;width:432pt;line-height:1.5">Gracias por apoyar el desarrollo de Diablo Huma y por ayudarnos a llevar los paisajes del Ecuador al mundo de los videojuegos.</div>
<div style="left:65pt;top:431pt;width:433pt;border-top:1pt solid #d8ae69"></div>
<div style="left:65pt;top:455pt;font-size:12pt;font-weight:bold">{$day}</div>
<div style="left:65pt;top:481pt;font-size:10pt">huma.lesinnovations.tech</div>
<div style="left:567pt;top:119pt;width:227pt;height:227pt;border-radius:50%;background:#f5ac34"></div>
<img style="left:542pt;top:49pt;width:268pt" src="data:image/png;base64,{$hero}">
<div style="left:544pt;top:440pt;width:268pt;text-align:center;color:#ffcc65;letter-spacing:2pt;font-size:10pt">CÓDIGO DE FUNDADOR</div>
<div style="left:544pt;top:459pt;width:268pt;text-align:center;color:#fff8e8;font-size:{$codeSize}pt;font-weight:bold">{$code}</div>
</body></html>
HTML,'UTF-8');
    $pdf->render();
    return $pdf->output();
}
