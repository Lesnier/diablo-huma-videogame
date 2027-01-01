<?php
declare(strict_types=1);

// La primera escritura de la transacción serializa la asignación de números en SQLite.
function recordContribution(PDO $db, array $s, int $paidAt): void {
    $email = strtolower(trim($s['customer_details']['email'] ?? ''));
    $name = trim($s['metadata']['nombre'] ?? '');
    $live = (int)$s['livemode'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $name === '') {
        throw new RuntimeException('Faltan datos del aporte');
    }
    $db->beginTransaction();
    try {
        $insert = $db->prepare('INSERT INTO donors(session,created,name,email,cents,live)
            VALUES(?,?,?,?,?,?) ON CONFLICT(session) DO NOTHING');
        $insert->execute([$s['id'],$s['created'],$name,$email,$s['amount_total'],$live]);
        if ($insert->rowCount()) {
            $db->exec('CREATE TABLE IF NOT EXISTS founders(
                live INTEGER NOT NULL, email TEXT NOT NULL, number INTEGER NOT NULL,
                public_code TEXT UNIQUE, PRIMARY KEY(live,email), UNIQUE(live,number));
                CREATE TABLE IF NOT EXISTS certificates(
                session TEXT PRIMARY KEY, issued INTEGER NOT NULL, intent TEXT,
                described INTEGER DEFAULT 0, sent INTEGER, attempts INTEGER DEFAULT 0,
                retry INTEGER DEFAULT 0)');
            $db->prepare('INSERT INTO founders(live,email,number)
                SELECT ?,?,COALESCE(MAX(number),0)+1 FROM founders WHERE live=?
                ON CONFLICT(live,email) DO NOTHING')->execute([$live,$email,$live]);
            $db->prepare('INSERT INTO certificates(session,issued,intent) VALUES(?,?,?)')
                ->execute([$s['id'],$paidAt,$s['payment_intent']??null]);
        }
        $db->commit();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
}
