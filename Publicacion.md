# Diablo Huma · Guía de publicación

## Probar en un PC

Abre public/index.html con Chrome o Edge con WebGL habilitado. Las imágenes, fuentes y Three.js vienen incluidas. La demo funciona sin internet. En modo archivo no guarda estadísticas en el servidor ni acepta dinero. El avance queda en el navegador si permite almacenamiento local.

Usa WASD o flechas para correr, espacio dos veces para el salto doble con voltereta, J para girar en el suelo o en el aire, K para golpear y F para lanzar confeti tras recoger la flor. B cambia el baile y C la cámara. Arrastra para mirar alrededor, R para recuperar posición y Esc para ver la guía. En pantalla táctil usa la palanca y los botones. Si el juego se ve apretado, gira el teléfono.

* Quilotoa. Entra por el centro del muelle, mantén arriba y gira con izquierda y derecha. Cruza los ocho aros antes del pato rosa.
* Pailón. Durante la caída, controla la posición lateral. Desde la base, salta hacia las monedas. Pulsa de nuevo cerca del punto más alto y suelta la dirección al estar encima de la hoja. Cada aterrizaje seguro guarda un punto de retorno para esa partida.
* Cotopaxi. Llega al ala delta y avanza por el túnel. Arriba y abajo cambian la altura. Busca aros para recargar energía.
* Tras recuperar un sol, toca el contador en el mapa para equipar una habilidad. El progreso se guarda en cada navegador.

## Instalar en un subdominio

1. Instala PHP 8.2 o posterior con PDO SQLite y cURL, certificado HTTPS y almacenamiento persistente. Extrae el ZIP en una carpeta privada. Configura como raíz web **solo public/**. Deja informe.php y la base de datos fuera del directorio público. El juego no requiere npm ni compilación.
2. En aaPanel sigue [README.md](README.md). En el VPS se usa la carpeta hermana con sufijo -private y los datos en data/. En desarrollo local se usa privado/ junto a public/. HUMA_DATA es opcional.
3. Edita public/config.js para cambiar montos sugeridos y contacto público. No pongas claves en ese archivo. Revisa la información de la empresa, aviso de privacidad, condiciones de acceso anticipado, plazos, política de reembolso y datos de contacto antes de lanzar publicidad.
4. Para probar el servidor en local ejecuta desde la carpeta extraída `php -S 127.0.0.1:8080 -t public` y abre http://127.0.0.1:8080. Para recibir webhooks usa un entorno HTTPS de pruebas.

## Stripe Checkout alojado · Cuenta de EE. UU.

Se crea una sesión por aporte desde PHP. No necesitas crear cinco enlaces de pago ni introducir tu EIN en el código. El nombre, el correo y el importe viajan a Stripe. Se guarda el registro de acceso anticipado al llegar una confirmación firmada. La página de retorno no acredita pagos. El formulario admite desde 1 hasta 10.000 USD, con dos decimales como máximo.

1. Confirma con Stripe la admisión del modelo de recaudación con recompensa. Consulta [actividades restringidas](https://stripe.com/legal/restricted-businesses) y [Stripe Checkout](https://docs.stripe.com/checkout/fulfillment).
2. En el entorno de pruebas de Stripe crea un destino de eventos para **https://juego.tudominio.com/api.php?a=hook**. Sustituye el dominio. Selecciona checkout.session.completed y checkout.session.async_payment_succeeded. Usa el secreto de firma de ese destino.
3. Usa el .env privado descrito en README.md. Las variables de entorno de PHP tienen prioridad.

| Variable | Valor de prueba |
|---|---|
| HUMA_URL | https://juego.tudominio.com |
| STRIPE_SECRET | Clave privada de prueba sk_test_… |
| STRIPE_WEBHOOK | Secreto de firma whsec_… |
| HUMA_LIVE | no |
| HUMA_DATA | Opcional. Ruta privada de datos |

4. Configura contacto en config.js. Prueba un monto sugerido, uno personalizado y una cancelación. Confirma la entrega del evento en el panel de Stripe. Reenvía el mismo evento y verifica que se registra una vez. Comprueba el informe. El contador público cuenta solo correos únicos de aportes confirmados de producción. Las cantidades quedan en el informe privado.
5. Para publicar, crea el destino en producción, usa su nuevo secreto de firma, cambia a sk_live_… y configura HUMA_LIVE=yes. Si falta configurar los pagos, el formulario solo previsualiza los montos. El total es bruto y se actualiza al recargar el mapa o registrar actividad. Esta versión no concilia reembolsos, contracargos ni comisiones. Reconcílialos antes de comunicar cifras netas o enviar invitaciones.

## Medición y comunidad

Ejecuta `php informe.php` por terminal en la carpeta privada. Cuenta visitas, navegadores únicos que iniciaron partida, partidas y victorias por mundo y campaña, y aportes. Mundo 0 es Quilotoa, 1 Pailón y 2 Cotopaxi. Las visitas cuentan cargas de página y el identificador local puede cambiar al limpiar datos. Los registros de actividad son orientativos y pueden incluir bots. Las fechas del informe están en UTC.

Usa enlaces como `https://juego.tudominio.com/?utm_source=tiktok&utm_campaign=pato01` y cambia la fuente a meta para la otra campaña. No se han instalado píxeles publicitarios. No incluyas datos personales en las etiquetas. Establece un plazo de conservación para los registros.

Con `php informe.php invitaciones` obtienes JSON privado con nombre, correo e importe agrupado por correo de aportantes reales. Usa el mismo HUMA_DATA en terminal y en el sitio. No publiques la salida. La demo prepara la lista, el envío de correos queda pendiente para el lanzamiento.

## Alcance y créditos

Prototipo breve en Three.js con modelo articulado original basado en la ficha aportada, escenarios geométricos, efectos sintéticos y arte generado para el menú. La resolución interna se adapta al dispositivo con límite de 3840 × 2160. Revisa rendimiento con celulares físicos y el navegador integrado de cada red social antes de invertir en anuncios. Valida créditos y autorizaciones del arte base. Las licencias de Three.js, Nunito y Lilita One acompañan a los archivos públicos.
## Edición gráfica de los mundos

En el mapa o la partida abre **? → Calidad gráfica y FPS**. Los perfiles Ligera, Media, Alta y Ultra ajustan la resolución interna, las sombras, la cantidad de plantas y la distancia de dibujo. El contador se activa al entrar al mundo y recuerda la selección en este navegador. En la GTX 1050 de 4 GB empieza en Media. Prueba el descenso del Pailón con el contador visible antes de subir a Alta.

* Vivero.blend contiene 15 mallas fuente que usan un atributo de color por vértice llamado Pigmento, con oclusión precalculada. Mueve vértices en modo Edición para modificar su forma. Mantén los nombres y el atributo. Los cambios de posición, rotación y escala del objeto en el vivero no afectan al juego.
* Para exportar, mantén Vivero.blend junto a public/. Vuelve al modo Objeto, abre Scripting en Blender 4.3 y selecciona el texto integrado «Exportar al juego.py». Ejecutarlo reemplaza public/flora.js. Conserva una copia si realizaste cambios manuales. El exportador lee el color existente y no recalcula oclusión. Cada malla debe tener menos de 65.536 vértices y coordenadas locales entre -10,9 y 10,9.
* Los tres niveles se componen en public/paisajes.js y public/juego.js. El primero dispone la vegetación y genera el terreno y los materiales animados. El segundo mantiene la lógica de las pruebas, posiciones y controles. El atlas de superficies de public/atlas.js está integrado para permitir el juego local sin servidor. El personaje articulado se construye en public/huma.js con utilidades de public/modelo.js.
* Para alojar la demo basta con publicar el contenido de public/ y configurar el servidor como se explica arriba. Vivero.blend se usa únicamente durante la edición.




## Diablo Huma en 3D

Abre public/personaje.html en un navegador con WebGL para revisar la pose de portada, la espera, la carrera, el doble salto, los golpes, el giro y el baile. Arrastra para girar la vista y usa la rueda para acercarte. En el juego, pulsa K o toca el puño y repite durante el golpe para encadenar el siguiente. La pausa breve de impacto ocurre al romper una caja.

Diablo-Huma.blend contiene la versión de estudio para Blender 4.3 con 63 huesos. Selecciona la armadura «Diablo Huma» en el listado de objetos. En Dope Sheet elige Action Editor, selecciona una de las siete acciones y ajusta el final de la reproducción a su último fotograma. Trabaja a 30 fps. Para ver los huesos activa las superposiciones de la vista 3D. F12 renderiza la cámara del estudio.

Las piezas se articulan por hueso. La lana de estudio usa curvas y el navegador usa fibras de geometría ligera. La iluminación, las estelas y las partículas de juego se calculan en tiempo real. El archivo de Blender es una copia editable con las acciones grabadas. Los cambios que hagas allí no se transfieren automáticamente a Three.js. Para publicar el juego basta con actualizar los archivos de public y renovar la caché de tu sitio. Mantén el material de estudio y los informes fuera de la carpeta web.


### Materiales y animación en el navegador

Actualiza juntos los archivos public/huma.js, public/relieve.js, public/juego.js, public/personaje.html y public/index.html. El relieve de contacto se precalculó en la postura de reposo mediante 96 direcciones por vértice. Si modificas la topología, el orden de las piezas o la postura base, regenera esos datos o retira el script relieve.js de las dos páginas. El modelo también funciona sin esa capa de sombras.

La cámara baja (C o ◉) se acerca al detenerte a pie. Arrastra para mirar la cara. La calidad Media tiene 158 fibras por mechón exterior y la Alta tiene 236. En Ligera se usan 48. El nivel también afecta al escenario y a la resolución. Activa el contador de FPS para comparar el rendimiento en el dispositivo de destino.

La referencia de estudio en Blender conserva la versión original de la animación. La actualización de la marcha, las inercias del tejido y los materiales se aplica en Three.js. Movimiento.mp4 muestra esta versión en el visor y Huma-juego.jpg es una captura de Quilotoa con cámara baja.


### Animación del personaje

El juego y el visor comparten el controlador motion de public/huma.js. Usa public/juego.js para los tiempos de impacto, las condiciones de contacto y los controles. La animación de carrera incluye arranque y frenada en el visor. El salto del visor reduce la altura para que el personaje permanezca en el encuadre. El botón 1× permite revisar el movimiento a la mitad y a un cuarto de velocidad.

El giro de J ahora rompe cajas después del primer 14 % de la animación, cuando los brazos comienzan a extenderse. Pulsa K de nuevo durante un golpe para encadenar el puño contrario. La flexión al aterrizar depende de la velocidad vertical. Las pruebas a distintas frecuencias usaron pasos de tiempo simulados. Los 60 fps del video corresponden a la exportación del visor.

