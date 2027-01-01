<?php
declare(strict_types=1);

// Cinco posiciones en base 36. Los ceros iniciales forman parte del código.
function newFounderCode(): string {
    return str_pad(strtoupper(base_convert((string)random_int(0,36**5-1),10,36)),5,'0',STR_PAD_LEFT);
}

// La correspondencia con el consecutivo existe exclusivamente en la base privada.
function assignCodes(PDO $db): void {
    $db->beginTransaction();
    try {
        // Serializar la reserva del código entre la descarga y el proceso de correo.
        $db->exec('UPDATE founders SET number=number WHERE 0');
        $columns = $db->query("PRAGMA table_info(founders)")->fetchAll(PDO::FETCH_COLUMN,1);
        if (!in_array('public_code',$columns,true)) {
            $db->exec('ALTER TABLE founders ADD COLUMN public_code TEXT');
            $db->exec('CREATE UNIQUE INDEX founders_code ON founders(public_code)');
            // Actualizar las descripciones anteriores sin reenviar ningún correo.
            $db->exec('UPDATE certificates SET described=0 WHERE intent IS NOT NULL');
        }
        // Renovar solo las pruebas del formato anterior, sin reenviar el PDF.
        $db->exec("UPDATE founders SET public_code=NULL WHERE live=0 AND public_code GLOB 'TEST-*'");
        if ($db->query('SELECT changes()')->fetchColumn()) {
            $db->exec('UPDATE certificates SET described=0 WHERE intent IS NOT NULL AND session IN
                (SELECT d.session FROM donors d JOIN founders f USING(live,email) WHERE d.live=0 AND f.public_code IS NULL)');
        }
        $put = $db->prepare('UPDATE OR IGNORE founders SET public_code=? WHERE live=? AND number=? AND public_code IS NULL');
        foreach ($db->query('SELECT live,number FROM founders WHERE public_code IS NULL')->fetchAll(PDO::FETCH_ASSOC) as $f) {
            for ($attempt=0; ; $attempt++) {
                if ($attempt>=100) throw new RuntimeException('No se pudo reservar el código');
                $code = newFounderCode();
                $put->execute([$code,$f['live'],$f['number']]);
                if ($put->rowCount()) break;
            }
        }
        $db->commit();
    } catch (Throwable $e) {
        $db->rollBack();
        throw $e;
    }
}
