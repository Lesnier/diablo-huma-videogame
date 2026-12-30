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
$db->exec('UPDATE certificates SET described=1');
check(count(pendingCertificates($db,false,false))===0);
check(count(pendingCertificates($db,false,true))===2);
check(count(pendingCertificates($db,true,true))===2);
check(count(pendingCertificates($db,false,true,'cs_test_1'))===1);
$db->exec("UPDATE certificates SET sent=1 WHERE session='cs_test_1'");
check(count(pendingCertificates($db,false,true,'cs_test_1'))===0);
$row=['name'=>'Mónica & José','number'=>1,'live'=>0,'issued'=>time(),'session'=>'cs_test_1'];
$mail=message($row,'test@example.com','support@lesinnovations.tech');
check($mail->preSend());
check(str_contains($mail->getSentMIMEMessage(),'Diablo-Huma-TEST-0001.pdf'));
check(str_starts_with($mail->getAttachments()[0][0],'%PDF'));
echo "OK: numeración, reintentos, correo y adjunto PDF\n";
