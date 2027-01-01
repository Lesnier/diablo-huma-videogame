<?php
declare(strict_types=1);

// La referencia de retorno solo selecciona la cookie. El permiso nunca viaja en la URL.
function bindCheckout(PDO $db, string $session, string $token): void {
    $db->exec('CREATE TABLE IF NOT EXISTS download_grants(
        digest TEXT PRIMARY KEY, session TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL)');
    $db->prepare('DELETE FROM download_grants WHERE expires<=?')->execute([time()]);
    $db->prepare('INSERT INTO download_grants VALUES(?,?,?)')
        ->execute([hash('sha256',$token),$session,time()+172800]);
}

// null = permiso no válido, [] = aún no hay confirmación de pago firmada.
function downloadRow(PDO $db, string $token, bool $live): ?array {
    if (!preg_match('/^[a-f0-9]{64}$/D',$token)) return null;
    $grant=$db->prepare('SELECT session FROM download_grants WHERE digest=? AND expires>?');
    $grant->execute([hash('sha256',$token),time()]);
    $session=$grant->fetchColumn();
    $grant->closeCursor();
    if (!$session) return null;
    $paid=$db->prepare('SELECT 1 FROM donors WHERE session=? AND live=?');
    $paid->execute([$session,(int)$live]);
    if (!$paid->fetchColumn()) return [];
    $paid->closeCursor();
    if (!in_array('public_code',$db->query('PRAGMA table_info(founders)')->fetchAll(PDO::FETCH_COLUMN,1),true)) return [];
    $select=$db->prepare('SELECT d.name,d.live,d.cents,c.issued,f.public_code
        FROM donors d JOIN certificates c USING(session)
        JOIN founders f ON d.live=f.live AND d.email=f.email WHERE d.session=? AND d.live=?');
    $select->execute([$session,(int)$live]);
    $row=$select->fetch(PDO::FETCH_ASSOC);
    if ($row && $live) $row['event_id']=hash('sha256','huma-purchase:'.$session);
    return $row ?: [];
}
