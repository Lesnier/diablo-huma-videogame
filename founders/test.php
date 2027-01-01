<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli') exit;
require __DIR__.'/worker.php';
require dirname(__DIR__).'/public/fundadores.php';
$db = new PDO('sqlite::memory:');
$db->exec('CREATE TABLE donors(session TEXT PRIMARY KEY, created INTEGER, name TEXT, email TEXT, cents INTEGER, live INTEGER)');
function check(bool $ok): void { if(!$ok) throw new Exception('Falló prueba de certificados'); }
$session=['id'=>'cs_test_1','created'=>time(),'livemode'=>false,'amount_total'=>200,
    'metadata'=>['nombre'=>'Mónica & José'],'customer_details'=>['email'=>'Demo@example.com']];
recordContribution($db,$session,time());
recordContribution($db,$session,time());
$session['id']='cs_test_2';
$session['customer_details']['email']='demo@example.com';
recordContribution($db,$session,time());
$session['id']='cs_live_1';
$session['livemode']=true;
recordContribution($db,$session,time());
$session['id']='cs_live_2';
$session['customer_details']['email']='second@example.com';
recordContribution($db,$session,time());
check($db->query('SELECT COUNT(*) FROM certificates')->fetchColumn()===4);
check($db->query('SELECT number FROM founders ORDER BY live,number')->fetchAll(PDO::FETCH_COLUMN)===[1,1,2]);
assignCodes($db);
$codes=$db->query('SELECT public_code FROM founders ORDER BY live, number')->fetchAll(PDO::FETCH_COLUMN);
check(count(array_unique($codes))===3);
foreach ($codes as $code) check(preg_match('/^[A-Z0-9]{5}$/D',$code)===1);
$db->exec("UPDATE founders SET public_code='TEST-LUNA-AZUL-47' WHERE live=0");
assignCodes($db);
$codes[0]=$db->query('SELECT public_code FROM founders WHERE live=0')->fetchColumn();
check(preg_match('/^[A-Z0-9]{5}$/D',$codes[0])===1);
$db->exec("UPDATE founders SET public_code='DH-K7MR-4XPQ' WHERE live=1 AND number=1");
assignCodes($db);
check($db->query('SELECT public_code FROM founders WHERE live=1 AND number=1')->fetchColumn()==='DH-K7MR-4XPQ');
check(array_column(pendingCertificates($db,false,true),'public_code')===[$codes[0],$codes[0]]);
$db->exec('UPDATE certificates SET described=1');
check(count(pendingCertificates($db,false,false))===0);
check(count(pendingCertificates($db,false,true))===2);
$db->exec("UPDATE certificates SET issued=100 WHERE session='cs_test_1'");
check(array_column(pendingCertificates($db,false,true,null,101),'session')===['cs_test_2']);
check(count(pendingCertificates($db,false,true,null,100))===2);
check(count(pendingCertificates($db,false,false,null,100))===0);
check(count(pendingCertificates($db,true,true))===2);
check(count(pendingCertificates($db,false,true,'cs_test_1'))===1);
$db->exec("UPDATE certificates SET sent=1 WHERE session='cs_test_1'");
check(count(pendingCertificates($db,false,true,'cs_test_1'))===0);
$row=['name'=>'Mónica & José','public_code'=>$codes[0],'live'=>0,'issued'=>time(),'session'=>'cs_test_1'];
$mail=message($row,'test@example.com','support@lesinnovations.tech');
check($mail->preSend());
check($mail->From==='support@lesinnovations.tech' && !$mail->getReplyToAddresses());
check(str_contains($mail->Body,'No se realizó ningún cobro real'));
check(str_contains($mail->Body,$codes[0]));
check(str_contains($mail->getSentMIMEMessage(),'Diablo-Huma-'.$codes[0].'.pdf'));
check(str_starts_with($mail->getAttachments()[0][0],'%PDF'));
check(str_contains($mail->Body,'Mónica &amp; José'));
check(str_contains($mail->AltBody,'No se realizó ningún cobro real'));
check(str_contains($mail->getSentMIMEMessage(),'multipart/alternative'));
check(str_contains($mail->getSentMIMEMessage(),'Content-ID: <huma@lesinnovations.tech>'));
$live = pendingCertificates($db,true,true,'cs_live_2')[0];
$live['name'] = 'Sol <script>';
$mail = message($live,'test@example.com','support@lesinnovations.tech');
check($mail->preSend() && !str_contains($mail->Body,'<script>'));
check($mail->FromName==='Diablo Huma · Les Innovations');
foreach ([$mail->Body,$mail->AltBody] as $body) {
    foreach (['USD 2,00','Les Innovations','https://lesinnovations.tech','+593998826307',$live['public_code']] as $value)
        check(str_contains($body,$value));
}
echo "OK: numeración, reintentos, correo y adjunto PDF\n";
