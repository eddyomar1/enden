# Enden

Enden es un simulador de evolución para explorar cómo las decisiones, el ambiente y la herencia cambian un ecosistema. El escenario representa un planeta de 500.000 km² con tres islas continentales, Bruma, Junco y Nácar, y el mar que las rodea. Una unidad del mapa equivale a unos 0,962 km. Trece especies comparten el mundo.

## Cadenas tróficas

| Hábitat | Flora | Herbívoros | Carnívoros |
| --- | --- | --- | --- |
| Tierra | Brezo ámbar y helecho de agua | Ciervo de bruma y liebre del junco | Zorro serrano y lince de corona |
| Mar | Hierba de marea, cinta dorada y estrella salina | Pez cirujano celeste y tortuga de marea | Mero de arrecife y tiburón de plata |

El zorro caza liebres. El lince ocupa el nivel superior y puede cazar tanto al zorro como a los herbívoros. En el mar, el mero caza al pez cirujano y el tiburón puede cazar al mero y a los dos herbívoros. La flora marina crece en distintos rangos de profundidad. En el inspector puedes consultar la dieta y abrir la ficha de la última presa o del último depredador.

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

1. Selecciona un animal o una planta en el mapa. En **Rasgos** puedes ir al último organismo con el que interactuó. En **Linaje** puedes recorrer progenitores y descendientes. En **Genoma** puedes examinar y editar alelos simulados.
2. En **Comparar**, crea una rama de referencia antes de intervenir. Abre **Entorno**, selecciona el Valle de Bruma, prepara una sequía y aplica los cambios.
3. Avanza el reloj o elige la siguiente estación. Usa **Tierra** y **Mar** para filtrar organismos en el mapa. Prueba a cambiar la temperatura del agua en **Entorno → Mar de Enden**.
4. Vuelve a la comparación para consultar las dos ramas en el mismo día. En **Poblaciones** puedes inspeccionar las series históricas por zona e introducir fundadores. En **Bitácora** puedes volver a los organismos de un evento.

| Sistema | Primera versión |
| --- | --- |
| Tiempo | Paso por día, salto de estación, pausa y velocidades de 1×, 5× y 20×. La barra espaciadora alterna reproducción y pausa. |
| Ambiente | Lluvia y temperatura por zona terrestre, temperatura del agua, estaciones y un paso para la fauna terrestre entre Bruma y Junco. |
| Herencia | Un par de cromosomas simulados, cuatro loci por especie, recombinación, mutación y registro de progenitores. Los efectos del modelo usan valores normalizados. |
| Flora y química | Crecimiento, biomasa y reproducción. Las mordidas del herbívoro inducen una defensa en el brezo. La dosis que acumula el animal afecta su digestión y depende de su tolerancia heredada. |
| Observación | Mapa 2D, inspector de organismos, historial por especie y zona, bitácora y comparación entre una referencia y un experimento. Las gráficas guardan los últimos 360 días de simulación y la bitácora conserva tus intervenciones durante toda la partida. |

La partida empieza con 18 días de historia generados por el motor. Su estado vive en la memoria de la pestaña. Al recargar se inicia otro mundo con la semilla predeterminada. El botón de semilla permite repetir el estado inicial o crear otro. El modelo es lúdico y representa la química mediante concentraciones y reglas abstractas.

## Stack y estructura

- **React y TypeScript** para los controles y las vistas. La simulación usa TypeScript y datos serializables, de forma independiente de la interfaz.
- **Canvas 2D** para renderizar la cartografía procedural, los organismos y las gráficas a partir del estado de la partida.
- **Vite** para desarrollo y compilación estática. Los recursos visuales y las fuentes se incluyen en el sitio compilado. La sesión se ejecuta en el navegador, sin backend, base de datos ni almacenamiento local.

| Ruta | Función |
| --- | --- |
| `src/simulation/` | Motor por pasos, especies, genética, reglas ecológicas y geometría del mundo. |
| `src/components/` | Mapa, inspector, gráficas, bitácora y controles de experimentación. |
| `tests/` | Pruebas de determinismo, herencia, química y aislamiento entre ramas. |

## Evolución del proyecto

Los siguientes pasos contemplan dispersión de semillas por animales, polinización, más relaciones entre especies y escenarios guiados. La persistencia de partidas se podrá incorporar sobre el estado serializable del motor cuando el proyecto necesite una base de datos.

La licencia del proyecto se definirá antes de su publicación.
