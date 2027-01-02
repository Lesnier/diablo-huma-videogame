<?php
declare(strict_types=1);
require dirname(__DIR__).'/public/admin/metrics.php';
function verify(bool $ok): void { if (!$ok) throw new RuntimeException('Métricas incorrectas'); }
$db=new PDO('sqlite::memory:');
$now=strtotime('2027-01-02 02:00:00 UTC');
$db->exec("CREATE TABLE activity(day TEXT, action TEXT, world INTEGER, visitor TEXT, source TEXT, campaign TEXT);
    CREATE TABLE donors(session TEXT PRIMARY KEY,created INTEGER,name TEXT,email TEXT,cents INTEGER,live INTEGER)");
verify(metrics($db,'1',$now)['summary']['visits']===0);
$db->exec("INSERT INTO activity VALUES
    ('2027-01-01','visit',0,'a','meta','ec'),('2027-01-01','visit',0,'a','meta','ec'),
    ('2027-01-01','visit',0,'b','meta','ec'),('2027-01-01','play',0,'a','meta','ec'),
    ('2027-01-01','play',0,'a','meta','ec'),('2027-01-01','win',0,'a','meta','ec'),
    ('2027-01-01','win',0,'a','meta','ec'),('2026-12-25','visit',0,'z','','');
    INSERT INTO donors VALUES('a',$now,'Private','secret@example.org',200,1),('b',$now,'Private','secret@example.org',500,1),
    ('c',$now,'Test','test@example.org',50000,0)");
$old=metrics($db,'7',$now);
verify($old['summary']['visits']===3 && $old['summary']['converted']===0 && $old['legacy']);
verify(metrics($db,'all',$now)['summary']['visits']===4);
$db->exec("ALTER TABLE activity ADD COLUMN recorded INTEGER;
    UPDATE activity SET recorded=$now WHERE visitor='a';
    CREATE TABLE certificates(session TEXT,issued INTEGER,sent INTEGER);
    INSERT INTO certificates VALUES('a',$now,$now),('b',$now,NULL);
    CREATE TABLE attribution(session TEXT,visitor TEXT,source TEXT,campaign TEXT,started INTEGER);
    INSERT INTO attribution VALUES('a','a','meta','ec',$now),('d','b','meta','ec',$now)");
$data=metrics($db,'1',$now);
$s=$data['summary'];
verify($s['visitors']===2 && $s['players']===1 && $s['starters']===1 && $s['converted']===1 && $s['recent']===1);
verify($s['payments']===2 && $s['checkouts']===2 && $s['cents']===700 && $s['founders']===1 && $s['sent']===1);
verify($data['worlds'][0]['completions']===1 && $data['worlds'][0]['plays']===2);
verify($data['campaigns'][0]['cents']===200 && $data['campaigns'][1]['unknown']===1);
verify(!str_contains(json_encode($data),'secret@example.org'));
verify($data['supportOrigins']===[]);
$db->exec("ALTER TABLE activity ADD COLUMN support_ref TEXT;
    INSERT INTO activity(day,action,visitor,support_ref) VALUES
    ('2027-01-01','support','a','map:1'),('2027-01-01','support','a','map:2'),
    ('2027-01-01','support','a','play:3'),('2027-01-01','support','b','play:4'),
    ('2027-01-01','support','z',NULL),('2026-12-31','support','x','map:5')");
verify(array_sum(array_column(metrics($db,'1',$now)['supportOrigins'],'converted'))===0);
$db->exec("ALTER TABLE attribution ADD COLUMN support_ref TEXT;
    UPDATE attribution SET support_ref='play:3' WHERE session='a';
    UPDATE attribution SET support_ref='play:4' WHERE session='d';
    INSERT INTO attribution VALUES('c','b','','',$now,'play:4'),('b','a','','',$now,'play:3')");
$origins=array_column(metrics($db,'1',$now)['supportOrigins'],null,'origin');
verify(count($origins)===2 && $origins['map']['visitors']===1 && $origins['map']['converted']===0);
verify($origins['play']['visitors']===2 && $origins['play']['converted']===1);
verify($origins['play']['initiated']===2 && $origins['map']['initiated']===0);
verify(array_sum($data['sharing'])===0);
$db->exec("INSERT INTO activity(day,action,visitor,source,campaign) VALUES
    ('2027-01-01','share','a','meta','ec'),('2027-01-01','share','a','meta','ec'),
    ('2027-01-01','copy','b','',''),('2027-01-01','copy','b','',''),
    ('2027-01-01','visit','c','compartido','diablo_huma'),
    ('2027-01-01','visit','c','compartido','diablo_huma'),
    ('2027-01-01','play','c','compartido','diablo_huma'),
    ('2027-01-01','play','c','compartido','diablo_huma'),
    ('2027-01-01','visit','d','compartido','diablo_huma'),
    ('2027-01-01','play','d','meta','ec'),('2026-12-30','share','z','','')");
verify(metrics($db,'1',$now)['sharing']===['shared'=>1,'copied'=>1,'arrivals'=>2,'players'=>1]);
verify(metrics($db,'7',$now)['sharing']['shared']===2);
echo "OK métricas, hora de Quito, campañas y pagos reales\n";
