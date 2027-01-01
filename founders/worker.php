<?php
declare(strict_types=1);
use PHPMailer\PHPMailer\PHPMailer;

if (PHP_SAPI !== 'cli') exit;
require __DIR__.'/vendor/autoload.php';
require __DIR__.'/certificate.php';
require __DIR__.'/correo.php';

require __DIR__.'/codigos.php';

function describePayment(array $row, string $key): void {
    if (!preg_match('/^pi_[A-Za-z0-9]+$/D',$row['intent']??'')) throw new RuntimeException('Intent');
    $code = founderCode($row);
    $ch = curl_init('https://api.stripe.com/v1/payment_intents/'.$row['intent']);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER=>true, CURLOPT_TIMEOUT=>15, CURLOPT_USERPWD=>$key.':',
        CURLOPT_HTTPHEADER=>['Idempotency-Key: huma-code-v4-'.$row['session']],
        CURLOPT_POSTFIELDS=>http_build_query([
            'description'=>'DIABLO HUMA | Fundador '.$code.' | Aporte al desarrollo',
            'metadata'=>['founder'=>$code]
        ])
    ]);
    $result = json_decode((string)curl_exec($ch),true);
    if (($result['metadata']['founder']??null)!==$code) throw new RuntimeException('Stripe');
}

function message(array $row, string $recipient, string $sender): PHPMailer {
    $code = founderCode($row);
    $mail = new PHPMailer(true);
    $mail->CharSet = 'UTF-8';
    $mail->setFrom($sender,'Diablo Huma · Les Innovations');
    $mail->MessageDate = (new DateTimeImmutable('now',new DateTimeZone('America/Guayaquil')))->format(DATE_RFC2822);
    // Responder directamente al remitente de soporte.
    $mail->Hostname = 'huma.lesinnovations.tech';
    $mail->Helo = $mail->Hostname;
    $mail->addAddress($recipient);
    $mail->MessageID = '<'.hash('sha256',$row['session']).'@huma.lesinnovations.tech>';
    $mail->Subject = $row['live'] ? '¡Ya eres parte de Diablo Huma! Tu certificado de fundador' : 'Diablo Huma · Certificado de prueba';
    $mail->isHTML(true);
    $mail->Encoding = PHPMailer::ENCODING_QUOTED_PRINTABLE;
    [$mail->Body,$mail->AltBody] = founderEmail($row);
    $mail->addStringAttachment(certificate($row),"Diablo-Huma-$code.pdf",'base64','application/pdf');
    $mail->addEmbeddedImage(__DIR__.'/huma-correo.jpg','huma@lesinnovations.tech','Diablo-Huma.jpg');
    return $mail;
}

function pendingCertificates(PDO $db, bool $live, bool $send, ?string $onlySession = null, int $since = 0): array {
    $q = $db->prepare('SELECT c.*,d.name,d.email,d.live,d.cents,f.public_code FROM certificates c
        JOIN donors d ON d.session=c.session JOIN founders f ON f.live=d.live AND f.email=d.email
        WHERE d.live=? AND (c.described=0 OR (c.sent IS NULL AND c.issued>=? AND CAST(? AS INTEGER)=1)) AND c.retry<=?
        AND (? IS NULL OR c.session=?) ORDER BY c.retry,c.issued LIMIT 10');
    $q->execute([(int)$live,$since,(int)$send,time(),$onlySession,$onlySession]);
    return $q->fetchAll(PDO::FETCH_ASSOC);
}

function processCertificates(PDO $db, array $cfg, ?string $onlySession = null): void {
    $key = trim($cfg['STRIPE_SECRET']??'');
    $live = str_starts_with($key,'sk_live_') && ($cfg['HUMA_LIVE']??'')==='yes';
    if (!$live && !str_starts_with($key,'sk_test_')) return;
    if (!$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='certificates'")->fetchColumn()) return;
    assignCodes($db);
    $sender = $cfg['SMTP_FROM']??'support@lesinnovations.tech';
    $local = empty($cfg['SMTP_HOST']);
    $smtp = !empty($cfg['SMTP_HOST']) && !empty($cfg['SMTP_USER']) && !empty($cfg['SMTP_PASSWORD']) && filter_var($sender,FILTER_VALIDATE_EMAIL);
    $send = ($local || $smtp) && ($live || filter_var($cfg['HUMA_TEST_EMAIL']??'', FILTER_VALIDATE_EMAIL));
    $since = $live ? 0 : (int)($cfg['HUMA_TEST_SINCE']??0);
    foreach (pendingCertificates($db,$live,$send,$onlySession,$since) as $row) {
        $id = $row['session'];
        $failed = false;
        if (!$row['described']) {
            try {
                describePayment($row,$key);
                $db->prepare('UPDATE certificates SET described=1 WHERE session=?')->execute([$id]);
                echo "HumaCheck descripción de Stripe actualizada con código privado asociado\n";
            } catch (Throwable $e) {
                $failed = true;
                error_log('Huma: actualización de Stripe pendiente');
            }
        }
        if ($send && !$row['sent'] && $row['issued'] >= $since) {
            try {
                $recipient = $live ? $row['email'] : $cfg['HUMA_TEST_EMAIL'];
                $mail = message($row,$recipient,$sender);
                $mail->isSMTP();
                if ($local) {
                    // El MTA del VPS acepta correo de su propia interfaz de bucle local.
                    $mail->Host = '127.0.0.1';
                    $mail->Port = 25;
                    $mail->SMTPAutoTLS = false;
                } else {
                    $mail->Host = $cfg['SMTP_HOST'];
                    $mail->Port = (int)($cfg['SMTP_PORT']??587);
                    $mail->SMTPSecure = $mail->Port===465 ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
                    $mail->SMTPAuth = true;
                    $mail->Username = $cfg['SMTP_USER'];
                    $mail->Password = $cfg['SMTP_PASSWORD'];
                }
                $mail->Timeout = 15;
                $mail->send();
                if (!$live) echo "HumaCheck certificado de prueba aceptado por SMTP\n";
                $db->prepare('UPDATE certificates SET sent=? WHERE session=?')->execute([time(),$id]);
            } catch (Throwable $e) {
                $failed = true;
                error_log('HumaCheck correo pendiente '.get_class($e).' código '.(int)$e->getCode());
            }
        }
        if ($failed) {
            $delay = min(21600,60*2**min(9,(int)$row['attempts']));
            $db->prepare('UPDATE certificates SET attempts=attempts+1,retry=? WHERE session=?')->execute([time()+$delay,$id]);
        }
    }
}

if (realpath($_SERVER['SCRIPT_FILENAME'])!==__FILE__) return;
umask(0077);
$envFile = getenv('HUMA_ENV_FILE') ?: dirname(__DIR__).'/.env';
$cfg = parse_ini_file($envFile,false,INI_SCANNER_RAW);
if ($cfg===false) exit(1);
$sandbox = dirname($envFile).'/.sandbox-mail';
if (str_starts_with(trim($cfg['STRIPE_SECRET']??''),'sk_test_') && is_file($sandbox)) {
    $routing = parse_ini_file($sandbox,false,INI_SCANNER_RAW);
    if (!empty($routing['HUMA_TEST_EMAIL']) && preg_match('/^[0-9]{10}$/D',$routing['HUMA_TEST_SINCE']??'')) {
        $cfg['HUMA_TEST_EMAIL'] = $routing['HUMA_TEST_EMAIL'];
        $cfg['HUMA_TEST_SINCE'] = $routing['HUMA_TEST_SINCE'];
    }
}
$dir = getenv('HUMA_DATA') ?: ($cfg['HUMA_DATA']??dirname($envFile).'/data');
if (!is_file($dir.'/huma.sqlite')) exit;
$lock = fopen($dir.'/certificates.lock','c');
if (!flock($lock,LOCK_EX|LOCK_NB)) exit;
$db = new PDO('sqlite:'.$dir.'/huma.sqlite');
$db->exec('PRAGMA busy_timeout=4000');
processCertificates($db,$cfg);
