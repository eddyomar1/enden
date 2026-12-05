# Enden

Enden es un simulador de evolución para explorar cómo las decisiones, el ambiente y la herencia cambian un ecosistema. El escenario representa un planeta de 500.000 km² con tres islas continentales, Bruma, Junco y Nácar, y el mar que las rodea. El globo tiene un radio aproximado de 199,5 km. Puedes girarlo, acercarte a una isla y seleccionar individuos. En órbita se agrupan los organismos cercanos. Trece especies comparten el mundo.

## Cadenas tróficas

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
| Herencia | Un par de cromosomas simulados y cuatro loci por especie. Hay mutaciones en la descendencia de flora y fauna y recombinación en los animales. |
| Flora y química | Crecimiento, biomasa y reproducción. Las mordidas del herbívoro inducen una defensa en el brezo. La dosis que acumula el animal afecta su digestión y depende de su tolerancia heredada. |
| Observación | Globo 3D con ventanas flotantes, inspector de organismos, historial por especie y zona, bitácora y comparación entre una referencia y un experimento. Las gráficas guardan los últimos 360 días de simulación y la bitácora conserva tus intervenciones durante toda la partida. |

Cada especie tiene una masa y un tamaño promedio adultos de referencia. La ficha también estima la masa y el tamaño del individuo a partir de su crecimiento, su biomasa o su constitución. La opción **Tamaño real** dibuja los cuerpos en proporción al planeta. A gran distancia puedes activar los marcadores ampliados para localizar individuos.

La partida empieza en el día 0. Las trece especies fundadoras ocupan un radio de 48 km en la Costa de Bruma. La fauna y la flora terrestres empiezan en el Valle de Bruma y las especies marinas en las aguas cercanas a la profundidad apropiada. Las poblaciones se dispersan a medida que los animales exploran o buscan alimento y las plantas producen descendencia. Su estado vive en la memoria de la pestaña. Al recargar se inicia otro mundo con la semilla predeterminada. El botón de semilla permite repetir el estado inicial o crear otro. El modelo es lúdico y representa la química mediante concentraciones y reglas abstractas.

## Movimiento

El ritmo de marcha o nado de cada especie se combina con sus horas activas por día. La edad, la energía y el gen de movilidad ajustan el alcance individual. El inspector muestra el ritmo estimado, el alcance diario, la distancia del último día simulado y el recorrido acumulado desde la incorporación del animal al mundo. La flora permanece en su lugar y coloniza nuevas ubicaciones mediante su descendencia.

Los ritmos de las especies ficticias son parámetros de diseño inspirados en órdenes de magnitud observados en fauna. Los desplazamientos de campo varían según el individuo, el entorno y la frecuencia de medición. [Seguimiento GPS de ciervos](https://ica-proc.copernicus.org/articles/4/51/2021/) · [Seguimiento de movimientos de zorros](https://pmc.ncbi.nlm.nih.gov/articles/PMC9482768/)

## Reproducción y linaje

Cada animal tiene un sexo individual, macho o hembra, visible en el inspector y en Poblaciones. La reproducción requiere una hembra y un macho de la misma especie, maduros, próximos y con energía suficiente. La cría hereda un cromosoma simulado de cada uno. En Linaje puedes abrir las fichas de la madre y del padre.

Todas las plantas pueden reproducirse asexualmente aunque crezcan aisladas. Cada brote copia los dos cromosomas de su planta de origen, con posibilidad de mutaciones. Las visitas de fauna compatible duplican la probabilidad diaria de brotar cuando se cumplen los requisitos de madurez, biomasa, clima y espacio. El efecto dura 10 días simulados en tierra y 14 en el mar. Una nueva visita renueva el plazo. El inspector muestra la especie facilitadora, el tiempo restante y el último visitante. El ciervo favorece al brezo, la liebre al helecho, el pez cirujano a la hierba de marea y la tortuga a la cinta dorada y a la estrella salina.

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
