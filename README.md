# Enden 1.5

Enden es un simulador de evolución que se ejecuta en el navegador. En **Enden 1.5**, puedes girar un planeta oceánico 3D de 30.000 km², acercarte a sus regiones y seguir individualmente a los Blobs. En **Guía de campo → Nuevo mundo** puedes elegir también los escenarios anteriores, Orígenes y Archipiélago clásico, en el planeta de 500.000 km².

## La Sopa

El globo gira automáticamente. El botón **Rotación automática** pausa o retoma el giro desde la vista actual, y mover la cámara manualmente lo pausa. Activa **Seguir descendencia** en el inspector para saltar al descendiente vivo más cercano en generaciones cuando muera el seleccionado. Si esa rama termina, el inspector busca otra rama del linaje original.

La simulación comienza con entre **500 y 1500 Blobs**, según la semilla, con hembras y machos en cantidades casi iguales, repartidos entre la Sopa y dos bancos de biofilm. Cada zona comienza con una mezcla de ambos sexos. El límite de población, incluidas las crías en gestación, es de 1650 Blobs. El Blob usa dos huesos, una articulación y un ligamento para agitar la cola. En **Explorar anatomía** puedes girar el modelo, flexionar la cola y comparar un ejemplar con sus familiares. El genoma modifica las proporciones del cuerpo y la flexión que influye en su desplazamiento.

Las tres zonas de nutrición iniciales se desplazan entre **0,5 y 5 km por día**, cada una con rumbo y velocidad propios determinados por la semilla. Los Blobs que se encuentran dentro son arrastrados pasivamente por la misma corriente; la deriva se registra aparte y no consume energía de nado. También se contraen antes de desaparecer: la Sopa en el día 100 y los dos bancos de biofilm en los días 200 y 300. Después solo aparecen zonas generadas por cadáveres, con 500 días de espera desde su desaparición. La capa **Elementos** y las etiquetas del globo muestran las posiciones actuales. Al iniciar la gestación, se descuenta un 10 % de la energía máxima a la hembra y un 40 % al macho.

En **La Sopa**, si una hembra y un macho maduros y con energía suficiente se encuentran en un lugar a menos de 500 km de al menos diez cadáveres de Blob, intentan reproducirse sin la tirada habitual de fertilidad. Como el planeta de 30.000 km² tiene un diámetro máximo de unos 155 km, ese radio abarca el mundo completo: por ahora la condición cuenta los cadáveres de Blob disponibles en cualquier lugar del planeta. Tras la gestación de diez días, las crías entran en criptobiosis: no se mueven, no envejecen ni participan en interacciones hasta tocar una zona de nutrientes. Entonces despiertan y comienzan su vida activa.

Los Blobs de primera generación gastan **0,5 puntos de energía por kilómetro** nadado. A partir de la segunda generación el coste base es de **2 puntos por kilómetro**, ajustado por la cola y la anatomía. La Sopa tiene tres islas principales y seis islas menores alineadas de oeste a este cerca del ecuador. El **Archipiélago Ecuatorial** suma unos **100 km² de tierra** y se puede localizar desde **Ir a una región**. Los Blobs deben rodear las islas al nadar. Los genes del torso y la cola determinan juntos las proporciones del cuerpo. Una cola más larga deja menos espacio para almacenar energía, reduce hasta un 30 % el coste por kilómetro y aumenta la velocidad. Un torso más ancho acorta la cola, aumenta el mantenimiento y permite almacenar más energía, con **80 a 120 puntos** dentro del rango inicial de rasgos. La fuerza muscular también aumenta el mantenimiento, reduce hasta un 20 % el daño que queda después de aplicar la tolerancia al elemento y aumenta el tamaño lineal. Estos rasgos se heredan por recombinación y pueden mutar. El ancho del torso y el largo de la cola pueden superar el 100 %. La musculatura se mide en puntos sin tope y resulta del promedio de los alelos heredados, que pueden mutar. Por encima de ese valor, el crecimiento anatómico continúa con incrementos cada vez menores. En el inspector, la energía indica los puntos disponibles y la capacidad individual.

Las extremidades nuevas tienen tres propiedades heredables y mutables: **superficie membranosa**, **capacidad de apoyo** y **punta**. Su longitud, orientación, articulación y músculos determinan si funcionan como aletas, piernas, alas o aguijones; no hay un gen que elija directamente una forma final. Las aletas mejoran el nado. Dos extremidades con apoyo a lados opuestos permiten caminar por las islas y realizar un salto corto al huir de un Bite. Dos superficies alares suficientemente fuertes para la masa corporal permiten volar y cruzar tierra. Los aguijones elevan el daño y la defensa. Las membranas y el tejido adicional suman masa y resistencia al agua, y caminar o volar consume más energía por kilómetro que nadar. **Explorar anatomía** muestra las membranas y el papel de cada hueso, así como las capacidades resultantes. Esta es una primera aproximación funcional; el vuelo y los saltos usan reglas de desplazamiento, no aerodinámica ni física de articulaciones detallada.

Cada Blob tiene una tolerancia de 0 a 100 para cada elemento. Los fundadores tienen 70 para el biofilm y 100 para la Sopa. Si no la heredó, el primer contacto establece normalmente un valor de 0 o 1 según la semilla. Cada día adicional de contacto suma 0,25 puntos. La fracción de daño es `1 − tolerancia / 100`, así que a 100 no recibe daño. Las crías sexuales heredan el promedio de ambos progenitores por elemento. Si solo uno tuvo contacto, el valor del otro es su predisposición de 0 o 1.

Entre Blobs, la tolerancia depende de la compatibilidad genética de la pareja. Si supera el 69 %, ambos son inmunes al contacto entre sí. Si es igual o menor, el individuo con menor puntuación pierde 15 puntos de energía. Para calcular esa puntuación se da el mismo peso al promedio de sus rasgos genéticos y al promedio de sus tolerancias. Si empatan, ninguno recibe daño. El inspector muestra el contacto y su compatibilidad en **Tolerancias**.

Un Blob puede atacar a otro de su mismo sexo. La musculatura eleva tanto la probabilidad de atacar por encuentro elegible (hasta el 8 %) como el daño del ataque. El ataque deliberado se calcula aparte del daño por contacto y se registra en **Tolerancias** y **Bitácora**.

El territorio empieza en el lugar de la última reproducción. Un Blob con la musculatura máxima se queda a unos **30 km** de ese punto. Los menos musculosos buscan alimento a mayor distancia y pueden alejarse hasta **153 km** de su centro, la distancia máxima entre dos puntos del planeta primordial. Un Blob que intenta salir del territorio nada de vuelta hacia su centro.

Un Blob muerto deja un cadáver que permanece durante 100 días o hasta que lo coman cinco Blobs distintos. Cada comida aporta hasta 20 puntos de energía, dentro de la capacidad del comensal, y provoca 12 puntos de daño base antes de aplicar su tolerancia y resistencia muscular. Los cadáveres disponibles aparecen como cruces en el globo al acercarte y se pueden abrir desde **Poblaciones → Cadáveres**.

Las hembras de Blob tienen camadas de dos a ocho crías tras diez días de gestación. Durante ese periodo se mueven a la mitad de su velocidad y el padre tiene un 50 % de probabilidad de matar a un Bite adulto al entrar en contacto.

En las crías de Blob, la probabilidad de mutación por alelo duplica la tasa base. Con la tasa base del 10 %, tienen un 20 %. La permanencia prolongada en una misma zona de nutrientes aumenta la propensión a mutar de ese Blob al reproducirse.

### Nutrientes por descomposición

Al desaparecer cualquier cadáver se programa una zona de nutrientes en su posición, tanto si terminó de descomponerse como si fue consumido. La zona aparece **500 días después de la desaparición del cadáver**. Los cadáveres de Bite aportan 50 puntos de energía. Los de Blob aportan tantos puntos como la capacidad máxima de energía de ese individuo. Si dos zonas activas se tocan, se fusionan: sus reservas restantes se suman y reciben un 10 % adicional. La zona resultante abarca un área mayor.

Cada zona admite como máximo 2000 puntos. Si una nueva reserva o una fusión supera ese límite, se divide en dos zonas con la mitad de los puntos cada una. Si una mitad todavía supera 2000, se vuelve a dividir. Las zonas resultantes no pueden volver a fusionarse con ninguna otra y derivan en direcciones opuestas. Todas las zonas nacidas de cadáveres se desplazan entre 10 y 150 km por día, con velocidad y rumbo determinados por la semilla de la simulación.

Los Blobs descuentan de la reserva lo que absorben y la zona se contrae conforme se consume. El biofilm también dificulta la adhesión de los Bites mientras la zona está activa. Una zona se dispersa como máximo a los 300 días de aparecer, con una reducción gradual en los últimos cien días. Puedes ver el saldo y el radio en **Poblaciones → Zonas de nutrientes por descomposición**, o localizarla desde **Ir a una región** en el globo.

Un Blob que permanezca dentro de **la misma** zona de nutrientes, incluida una de las tres iniciales, durante 15 días consecutivos aumenta su masa corporal un 0,25 %. Cada nuevo bloque de 15 días repite el crecimiento sin límite. También aumentan su salud máxima, su salud actual, la capacidad y los puntos actuales de energía, así como su probabilidad de mutación al reproducirse. A cambio, disminuyen gradualmente su velocidad y el daño que inflige a otros seres. Cambiar de zona o salir de todas reinicia el conteo de días; el crecimiento adquirido permanece, pero no se hereda directamente.

Los **18 g** del panel son la masa adulta de referencia de la especie, no un máximo. El panel de población muestra además la mayor masa actual de un Blob vivo; cada ficha individual muestra su masa estimada, que incluye la herencia, las mutaciones y el crecimiento adquirido.

### Evolución anatómica de los Blobs

Los fundadores comparten dos huesos, una articulación y un músculo caudal. El genoma estructural indica cómo se conectan sus segmentos y dónde se ancla y se activa cada músculo. En cada reproducción pueden aparecer divisiones, duplicaciones, conexiones nuevas, cambios de forma o pérdidas de piezas. Las crías sexuales pueden combinar segmentos y músculos de ambos padres. Las piezas heredadas conservan su identificador para poder seguirlas en el linaje.

El simulador estima cuánto empuje, resistencia y esfuerzo produce cada cuerpo a lo largo de un ciclo de nado. Esa estimación afecta la velocidad, la masa y el gasto de energía. Tener más piezas puede ayudar o dificultar el nado. El modelo usa una aproximación del nado y admite hasta 12 segmentos además del torso y 24 músculos por Blob.

En **Explorar anatomía** se puede recorrer el ciclo de nado, ver los músculos en **Rayos X** y comparar las piezas y el coste de traslado con un familiar. En **Bitácora → Anatomía** quedan registradas las mutaciones que aparecen al nacer. Para comparar partidas, crea una rama y desmarca **Permitir mutaciones anatómicas en los Blobs** en **Entorno**. Las piezas que ya existen se pueden seguir heredando.

### Hielo polar

Los casquetes de ambos polos se expanden en otoño e invierno, retroceden en primavera y se mantienen en su extensión mínima durante el verano. El frío consume energía cerca de los polos, con mayor intensidad cuanto más cerca esté el animal del extremo. La masa corporal aumenta la tolerancia. Los Blobs amortiguan más daño que los Bites adultos y nunca adquieren inmunidad. Los Bits son inmunes al frío durante la fase larvaria. Pierden esa protección al completar la metamorfosis y, como adultos, pueden morir por exposición al frío intenso. El inspector muestra la tolerancia individual y los puntos de energía que se perderían por día en la ubicación actual.

### Bit y Bite

La tolerancia de un Blob a las larvas empieza en 50 y aumenta con el contacto. Comer un Bit aporta hasta 60 puntos de energía y aplica 6 puntos de daño base, reducidos por la tolerancia y la resistencia muscular. Los Blobs musculosos pueden contraatacar a un Bite que vuele a menos de 220 m, con hasta un 25 % de probabilidad y un daño que aumenta con la fuerza. La musculatura y la longitud de la cola dan oportunidades independientes de esquivar la adhesión, de hasta 30 % y 35 %, respectivamente.

Un Blob se acerca a cadáveres cuando su hambre está por debajo del 50 %. Al comer un cadáver de Blob recupera energía y hasta la misma cantidad de puntos de vida, respetando su capacidad máxima y el daño que cause la tolerancia. Con hambre igual o superior al 50 %, procura apartarse de cadáveres cercanos. Cada Bit de una puesta aparece en el agua junto a la costa de una isla. Busca quedar a 100 km de otros Bits y de los Blobs cuando hay espacio; en áreas congestionadas, escoge el punto costero disponible que maximiza la separación. Las larvas frenan su deriva si esta las acercaría a menos de 100 km de otra larva.

El mundo empieza con **300 Bits** (larvas acuáticas y presa de los Blobs) junto a las orillas de las tres islas principales. Hay 150 hembras y 150 machos. Los primeros Bites adultos aparecen al completar la metamorfosis. La primera generación completa la metamorfosis en 200 días y parte de una autonomía de vuelo de 7 horas. Cada larva tiene un 30 % de probabilidad de morir antes de la metamorfosis, aparte de la depredación. Las larvas permanecen cerca de la puesta durante el primer 60 % de su desarrollo. A partir de ahí, las corrientes las transportan hacia zonas habitadas por Blobs. Un Blob puede cazar una larva por hasta 60 puntos de energía y comer cadáveres de Bites adultos. Cuando se agotan las tres fuentes iniciales, los Blobs amplían su búsqueda de larvas, cadáveres y zonas de nutrientes móviles.

El **Bite** adulto gasta un punto de energía por cada 5 km de vuelo. Un contraataque puede herirlo o matarlo, y los Blobs pueden comer su cadáver. Si logra adherirse a un Blob, lo acompaña, lo hiere y lo mata al décimo día si todavía vive. Después reserva y come el cadáver durante cinco días sin sufrir daño. Si el anfitrión muere antes, los cinco días empiezan desde su muerte. Si encuentra un cadáver que ya existía, empiezan al reservarlo. Los Blobs dejan pasar los cadáveres que están reservados.

Después de terminar de comer, un Bite puede buscar pareja. Cada puesta sexual produce entre uno y diez Bits al azar, con los mismos porcentajes de energía que usan los Blobs. La hembra busca primero un lugar cercano que respete su distancia preferida de **100–125 km a todos los Blobs vivos**. Si no encuentra sitio, espera cuatro días y vuelve a buscar con una distancia del 30 % de la preferida. Los adultos priorizan los cadáveres cercanos y tienen menos probabilidades de adherirse a una presa cuando escasean los Blobs. El límite de población de Bits y Bites es de 360 entre ambas etapas. Los genes y sus mutaciones determinan la maduración (185–215 días), la distancia preferida de puesta (100–125 km) y las horas consecutivas de vuelo (6–22). Después de una puesta, los progenitores vuelan por separado a la costa más cercana y permanecen 50 días en el agua. Durante ese tiempo los Blobs pueden comérselos por hasta 60 puntos de energía. Si sobreviven, vuelven a volar. El escenario puede producir extinciones según la semilla y las intervenciones.

## Orígenes

Dos colonias del mismo reptante ancestral parten de Bruma y Junco, separadas por mar. Un nadador ancestral ocupa las aguas de la Costa de Bruma y el **Axial de Nácar** empieza en la isla de Nácar. La flora terrestre y marina suministra alimento. El paso del bajío permite experimentar con la conexión entre Bruma y Junco. El escenario **Archipiélago clásico** está en **Guía de campo → Nuevo mundo**.

Cada criatura ancestral tiene dos cromosomas simulados y diez loci. Sus alelos heredados cambian el tamaño, la silueta, los apéndices, las antenas, la pigmentación y el patrón del lomo. También cambian cuánto explora, qué tan lejos busca alimento y si alterna entre pastoreo y caza. Las condiciones de cada zona favorecen unas combinaciones hereditarias sobre otras.

Para tener crías, dos individuos deben acercarse y cumplir los requisitos de sexo, madurez y energía. La similitud genética favorece la fecundación y una distancia genética de 22 % impide cruzarse. La distancia compara los alelos de ambos cromosomas y da más peso a la señal y al ritmo de cortejo. Un linaje recibe nombre de especie cuando mantiene durante al menos 24 días un grupo de cinco o más individuos, con adultos de ambos sexos y un representante de tercera generación o posterior, sin cruces genéticamente posibles que lo conecten al grupo de origen. Las especies se registran en **Poblaciones** y **Bitácora**. En **Genoma** puedes comparar cualquier criatura viva del escenario, un progenitor directo o los ejemplares conservados en el registro.

La semilla, los cambios de entorno, la tasa de mutaciones y el movimiento influyen en el momento de la separación. La simulación puede mostrar extinción o mantener grupos compatibles. Los valores son reglas de juego sobre genomas abstractos.

### Anatomía del Axial de Nácar

El Axial mide unos 10 cm de hocico a cola en la edad adulta. Su torso central sostiene la columna y las costillas. De él salen la cabeza, la cola y las extremidades articuladas. Además de los diez loci de las otras criaturas de Orígenes, tiene seis loci que modelan la segmentación, las costillas, la proyección axial, la forma de las articulaciones, el grosor de los huesos y la proporción entre los segmentos de las extremidades. Los alelos se recombinan durante el cruce. Cada alelo de esos seis loci tiene de partida un 4,5 % de probabilidad de mutar, frente al 10 % general de Orígenes.

Abre **Poblaciones → Especies y linajes → Axial de Nácar** y elige **Explorar anatomía** en el inspector. Puedes girar el modelo, alternar entre cuerpo, rayos X y esqueleto, y consultar la medida y los genes asociados a cada hueso. Cuando el ejemplar tenga familiares registrados, puedes comparar dos individuos a la misma escala y con el mismo ángulo.

## Cadenas tróficas del escenario clásico

| Hábitat | Flora | Herbívoros | Carnívoros |
| --- | --- | --- | --- |
| Tierra | Brezo ámbar y helecho de agua | Ciervo de bruma y liebre del junco | Zorro serrano y lince de corona |
| Mar | Hierba de marea, cinta dorada y estrella salina | Pez cirujano celeste y tortuga de marea | Mero de arrecife y tiburón de plata |

El zorro caza liebres. El lince ocupa el nivel superior y puede cazar tanto al zorro como a los herbívoros. En el mar, el mero caza al pez cirujano y el tiburón puede cazar al mero y a los dos herbívoros. La flora marina crece en distintos rangos de profundidad. En el inspector puedes consultar la dieta, abrir la ficha de la última presa o del último depredador y seguir al organismo en el globo.

## Ejecutar en local

Requiere Node.js 22.18 o superior de la rama 22, o Node.js 24 en adelante, y npm.

```sh
npm ci
npm run dev
```

Vite muestra en la terminal la dirección local del simulador. Para verificar y probar la compilación:

```sh
npm test
npm run build
npm run preview
```

La compilación genera un sitio estático en `dist/` con rutas relativas, apto para alojar bajo el subdirectorio de un repositorio de GitHub Pages.

## Primera partida

1. Acércate a un grupo del globo o abre **Organismos** para seleccionar un animal o una planta. En **Rasgos** puedes ir al último organismo con el que interactuó. En **Linaje** puedes recorrer progenitores y descendientes. En **Genoma** puedes examinar y editar alelos simulados.
2. En **Comparar**, crea una rama de referencia antes de intervenir. Abre **Entorno**, selecciona el Valle de Bruma, prepara una sequía y aplica los cambios.
3. Avanza el reloj o elige la siguiente estación. Usa **Tierra** y **Mar** para filtrar organismos en el mapa. Prueba a cambiar la temperatura del agua en **Entorno → Mar de Enden**.
4. Vuelve a la comparación para consultar las dos ramas en el mismo día. En **Poblaciones** puedes inspeccionar las series históricas por zona e introducir fundadores. En **Bitácora** puedes volver a los organismos de un evento.

| Sistema | Primera versión |
| --- | --- |
| Tiempo | Paso por día, salto de estación, pausa y velocidades de 1×, 5× y 20×. La barra espaciadora alterna reproducción y pausa. |
| Ambiente | Lluvia y temperatura por zona terrestre, temperatura del agua, estaciones y un paso para la fauna terrestre entre Bruma y Junco. |
| Herencia | Un par de cromosomas simulados. Orígenes usa diez loci para las criaturas ancestrales y dieciséis para el Axial. La flora y la fauna clásica usan cuatro. Hay mutación en la descendencia y recombinación en los animales. |
| Flora y química | Crecimiento, biomasa y reproducción. Las mordidas del herbívoro inducen una defensa en el brezo. La dosis que acumula el animal afecta su digestión y depende de su tolerancia heredada. |
| Observación | Globo 3D con ventanas flotantes, inspector de organismos, historial por especie y zona, bitácora y comparación entre una referencia y un experimento. Las gráficas guardan los últimos 360 días de simulación y la bitácora conserva tus intervenciones durante toda la partida. |

Cada especie tiene una masa y un tamaño promedio adultos de referencia. La ficha también estima la masa y el tamaño del individuo a partir de su crecimiento, su biomasa o su constitución. La opción **Tamaño real** dibuja los cuerpos en proporción al planeta. A gran distancia puedes activar los marcadores ampliados para localizar individuos.

La partida empieza en el día 0. En el escenario clásico, las trece especies fundadoras ocupan un radio de 48 km en la Costa de Bruma. Las poblaciones se dispersan a medida que los animales exploran o buscan alimento y las plantas producen descendencia. Su estado vive en la memoria de la pestaña. Al recargar se inicia Enden 1.5 con la semilla predeterminada. El modelo representa la química mediante concentraciones y reglas abstractas.

## Movimiento

El ritmo de marcha o nado de cada especie se combina con sus horas activas por día. La edad, la energía y el gen de movilidad ajustan el alcance individual. El inspector muestra el ritmo estimado, el alcance diario, la distancia del último día simulado y el recorrido acumulado desde la incorporación del animal al mundo. La flora permanece en su lugar y coloniza nuevas ubicaciones mediante su descendencia.

Los ritmos de las especies ficticias son parámetros de diseño inspirados en órdenes de magnitud observados en fauna. Los desplazamientos de campo varían según el individuo, el entorno y la frecuencia de medición. [Seguimiento GPS de ciervos](https://ica-proc.copernicus.org/articles/4/51/2021/) · [Seguimiento de movimientos de zorros](https://pmc.ncbi.nlm.nih.gov/articles/PMC9482768/)

## Reproducción y linaje

Cada animal tiene un sexo individual, macho o hembra, visible en el inspector y en Poblaciones. La cría hereda un cromosoma simulado de cada progenitor. En Linaje puedes abrir las fichas de la madre y del padre. En el escenario clásico, el cruce requiere dos individuos de la misma especie.

Todas las plantas pueden reproducirse asexualmente aunque crezcan aisladas. Cada brote copia los dos cromosomas de su planta de origen, con posibilidad de mutaciones. Las visitas de fauna compatible duplican la probabilidad diaria de brotar cuando se cumplen los requisitos de madurez, biomasa, clima y espacio. El efecto dura 10 días simulados en tierra y 14 en el mar. Una nueva visita renueva el plazo. En Orígenes, los reptantes y nadadores son los facilitadores de su hábitat. En el escenario clásico, el ciervo favorece al brezo, la liebre al helecho, el pez cirujano a la hierba de marea y la tortuga a la cinta dorada y a la estrella salina.

## Stack y estructura

- **React y TypeScript** para los controles y las vistas. La simulación usa TypeScript y datos serializables, de forma independiente de la interfaz.
- **WebGL 2** dibuja el globo con la cartografía procedural, y **Canvas 2D** dibuja los marcadores y las gráficas. Un Web Worker calcula la simulación fuera del hilo de la interfaz. El motor usa arcos de la esfera para medir distancias y calcular desplazamientos, con continuidad a través del meridiano que une la textura.
- **Vite** para desarrollo y compilación estática. Los recursos visuales y las fuentes se incluyen en el sitio compilado. La sesión se ejecuta en el navegador, sin backend, base de datos ni almacenamiento local.

| Ruta | Función |
| --- | --- |
| `src/simulation/` | Motor por pasos, especies, genética, reglas ecológicas y geometría del mundo. |
| `src/components/` | Mapa, inspector, gráficas, bitácora y controles de experimentación. |
| `tests/` | Pruebas de determinismo, herencia, química y aislamiento entre ramas. |

## Evolución del proyecto

Los siguientes pasos contemplan dispersión de semillas por animales, más relaciones entre especies y escenarios guiados. La persistencia de partidas se podrá incorporar sobre el estado serializable del motor cuando el proyecto necesite una base de datos.

La licencia del proyecto se definirá antes de su publicación.

### Características individuales

En **Rasgos → Características y herencia** se pueden consultar la salud, la velocidad, las reservas, los sentidos, el metabolismo y la conducta. Los multiplicadores se transmiten mediante la reproducción sexual o asexual y pueden mutar. El hambre, la sed, la salud actual y la energía se inicializan al nacer, y la edad se calcula desde el nacimiento. El simulador usa el tiempo de reacción para ponderar las decisiones dentro de un día simulado. En la flora, los sentidos representan respuestas del crecimiento y de la defensa, y la biomasa representa la reserva disponible.

La **intuición** de cada Blob es heredable y puede mutar. Aumenta la distancia a la que detecta Bites adultos. Cuando percibe uno, busca alimento cercano que quede más lejos de ese Bite y, si no encuentra un lugar seguro, nada en dirección contraria.

### Aplicación de escritorio

Instala dependencias con `npm install` y ejecuta `npm run desktop`. El comando descarga el ejecutable de Electron la primera vez y requiere conexión a Internet. Electron abre la misma simulación en una ventana local. En escritorio, la partida y su historial se guardan automáticamente en la carpeta de datos de Enden y se restauran al abrir de nuevo. `npm run dev` sigue disponible para trabajar desde el navegador.

Las series de población se conservan. Cuando una ficha individual lleva más de 500 días muerta, la simulación elimina su detalle y conserva, por cada bloque de 500 días y especie, el ejemplar hembra y el macho más antiguos. En las plantas conserva el ejemplar asexual más antiguo. Las zonas de nutrientes se eliminan al agotarse o dispersarse, junto con sus anotaciones temporales. El globo reconstruye sus recursos cuando se restaura el contexto gráfico.
