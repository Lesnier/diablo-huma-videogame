<?php
declare(strict_types=1);

// Consultas agregadas. Ningún identificador de visitante, correo o sesión sale del servidor.
function metrics(PDO $db, string $range, int $now): array {
    $today=gmdate('Y-m-d',$now-18000);
    $has=static fn(string $name)=>(bool)$db->query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='$name'")->fetchColumn();
    $cert=$has('certificates');
    $attr=$has('attribution');
    $columns=$db->query('PRAGMA table_info(activity)')->fetchAll(PDO::FETCH_COLUMN,1);
    $clock=in_array('recorded',$columns,true);
    $from=$range==='all'?'1970-01-01':gmdate('Y-m-d',$now-18000-86400*((int)$range-1));
    $start=strtotime($from.' 00:00:00 -0500');
    $rows=static function(string $sql,array $args=[]) use($db): array {
        $q=$db->prepare($sql);
        $q->execute($args);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    };
    $stamp=$cert?'coalesce(c.issued,d.created)':'d.created';
    $payment=" FROM donors d ".($cert?'LEFT JOIN certificates c ON c.session=d.session ':'').
        ($attr?'LEFT JOIN attribution t ON t.session=d.session ':'')."WHERE d.live=1 AND $stamp>=CAST(? AS INTEGER)";
    $funds=$rows("SELECT COUNT(*) payments,COUNT(DISTINCT lower(trim(d.email))) founders,
        coalesce(sum(d.cents),0) cents,".($cert?'count(c.sent)':'0')." sent".$payment,[$start])[0];
    $fields="count(CASE WHEN action='visit' THEN 1 END) visits,
        count(DISTINCT CASE WHEN action='visit' THEN visitor END) visitors,
        count(DISTINCT CASE WHEN action='play' THEN visitor END) players,
        count(CASE WHEN action='play' THEN 1 END) plays,
        count(CASE WHEN action='win' THEN 1 END) wins,
        count(DISTINCT CASE WHEN action='support' THEN visitor END) support";
    $total=$rows("SELECT $fields FROM activity WHERE day>=?",[$from])[0]+$funds;
    // Solo cuentan partidas iniciadas desde el enlace marcado, no otras sesiones del mismo navegador.
    $sharing=$rows("SELECT count(DISTINCT CASE WHEN action='share' THEN visitor END) shared,
        count(DISTINCT CASE WHEN action='copy' THEN visitor END) copied,
        count(DISTINCT CASE WHEN action='visit' THEN visitor END) arrivals,
        count(DISTINCT CASE WHEN action='play' THEN visitor END) players
        FROM activity WHERE day>=? AND (action IN ('share','copy') OR
        (source='compartido' AND campaign='diablo_huma' AND action IN ('visit','play')))",[$from])[0];
    $total['today']=$rows("SELECT count(*) n FROM activity WHERE day=? AND action='visit'",[$today])[0]['n'];
    $total['recent']=$clock?$rows('SELECT count(DISTINCT visitor) n FROM activity WHERE recorded>=?',[$now-300])[0]['n']:0;
    $legacy=$clock?$rows('SELECT 1 FROM activity WHERE recorded IS NULL AND day>=? LIMIT 1',[$from]):[1];
    $days=$rows("SELECT day,$fields FROM activity WHERE day>=? GROUP BY day ORDER BY day",[$from]);
    $worlds=$rows("SELECT world,count(*) players,sum(won) completions FROM (
        SELECT world,visitor,max(action='win') won FROM activity
        WHERE day>=? AND action IN ('play','win') AND visitor IS NOT NULL
        GROUP BY world,visitor HAVING max(action='play')=1
        ) GROUP BY world",[$from]);
    $byWorld=array_column($worlds,null,'world');
    $worlds=[];
    foreach($rows("SELECT world,count(CASE WHEN action='play' THEN 1 END) plays,
        count(CASE WHEN action='win' THEN 1 END) wins FROM activity
        WHERE day>=? AND action IN ('play','win') AND world BETWEEN 0 AND 2
        GROUP BY world ORDER BY plays DESC",[$from]) as $w){
        $worlds[]=$w+($byWorld[$w['world']]??['players'=>0,'completions'=>0]);
    }
    // Las dos tasas usan la misma cohorte de visitantes del período.
    $paid=$attr?"SELECT t.visitor".$payment." AND t.visitor IS NOT NULL":"SELECT NULL AS visitor WHERE 0";
    $rates=$rows("WITH paid AS ($paid), cohort AS (
        SELECT visitor,max(action='play') played FROM activity
        WHERE day>=? AND visitor IS NOT NULL GROUP BY visitor HAVING max(action='visit')=1)
        SELECT coalesce(sum(played),0) starters,
        count(CASE WHEN visitor IN (SELECT visitor FROM paid) THEN 1 END) converted FROM cohort",
        $attr?[$start,$from]:[$from])[0];
    $total+=$rates;
    $total['checkouts']=$attr?$rows('SELECT count(*) n FROM attribution WHERE started>=?',[$start])[0]['n']:0;
    // Solo un pago real de la misma apertura y navegador convierte ese origen.
    $origins=[];
    if(in_array('support_ref',$columns,true)){
        $linked=$attr && in_array('support_ref',$db->query('PRAGMA table_info(attribution)')->fetchAll(PDO::FETCH_COLUMN,1),true);
        $confirmed=$linked?'SELECT t.visitor,t.support_ref'.$payment.' AND t.support_ref IS NOT NULL':
            'SELECT NULL visitor,NULL support_ref WHERE 0';
        $started=$linked?'SELECT visitor,support_ref FROM attribution WHERE support_ref IS NOT NULL AND started>=?':
            'SELECT NULL visitor,NULL support_ref WHERE 0';
        $origins=$rows("WITH confirmed AS ($confirmed), initiated AS ($started)
            SELECT substr(a.support_ref,1,instr(a.support_ref,':')-1) origin,
                count(DISTINCT a.visitor) visitors,count(DISTINCT i.visitor) initiated,count(DISTINCT p.visitor) converted
            FROM activity a LEFT JOIN confirmed p ON p.visitor=a.visitor AND p.support_ref=a.support_ref
            LEFT JOIN initiated i ON i.visitor=a.visitor AND i.support_ref=a.support_ref
            WHERE a.day>=? AND a.action='support' AND a.support_ref IS NOT NULL AND a.visitor IS NOT NULL
            GROUP BY origin",$linked?[$start,$start,$from]:[$from]);
    }
    $group=$attr?"coalesce(t.source,'') source,coalesce(t.campaign,'') campaign,t.session IS NULL unknown":
        "'' source,'' campaign,1 unknown";
    $campaigns=$rows("SELECT source,campaign,unknown,sum(visits) visits,
        count(DISTINCT CASE WHEN plays=1 THEN visitor END) players,sum(plays) plays,
        sum(wins) wins,sum(payments) payments,sum(cents) cents FROM (
        SELECT coalesce(source,'') source,coalesce(campaign,'') campaign,0 unknown,visitor,
        action='visit' visits,action='play' plays,action='win' wins,0 payments,0 cents
        FROM activity WHERE day>=? UNION ALL SELECT $group,NULL,0,0,0,1,d.cents".$payment."
        ) GROUP BY source,campaign,unknown ORDER BY visits DESC,payments DESC LIMIT 100",[$from,$start]);
    return ['at'=>$now,'today'=>$today,'from'=>$from,'legacy'=>(bool)$legacy,'summary'=>$total,
        'daily'=>$days,'worlds'=>$worlds,'campaigns'=>$campaigns,'supportOrigins'=>$origins,'sharing'=>$sharing];
}
