# DESIGN.md — Sistema Visual de Rainer Bikes

## 1. Dirección visual y tono
- **Estilo base:** Operativo moderno, limpio y de alta legibilidad (inspirado en herramientas POS/ERP actuales, adaptado a tienda y taller de bicicletas **Rainer Bikes**).
- **Prioridad:** Rapidez de lectura, jerarquía clara en montos, estados (pendiente, pagado, en taller, entregado, caja abierta/cerrada) y comodidad visual en jornadas largas.
- **Compatibilidad:** Diseñado *mobile-first* y adaptable a móvil (`320px–480px`), tablet (`768px–1024px`) y escritorio (`1280px+`).

## 2. Paleta de referencia y contraste
- Definir variables/tokens en `src/index.css` (evitar colores hardcodeados sueltos en páginas).
- **Superficies:** fondo principal claro o neutro oscuro consistente, tarjetas con bordes sutiles y contraste claro respecto al fondo.
- **Acento principal:** un color de marca definido para acciones primarias y foco activo.
- **Estados semánticos:** verde (completado / caja abierta / stock ok), ámbar (pendiente / stock bajo / en proceso), rojo (anulado / vencido / error / alerta).
- **Contraste:** texto y números críticos (totales, saldos, códigos) siempre con alto contraste; prohibido poner texto de bajo contraste encima de fotos o texturas sin overlay sólido/legible.

## 3. Tipografía y jerarquía
- Fuente principal limpia para UI y lectura rápida; tipografía tabular (`tabular-nums`) para precios, cantidades, subtotales, cajas y reportes para que los dígitos no "bailen" al cambiar.
- Jerarquía clara entre título de pantalla, subtítulo contextual y cuerpo: **no** abusar de micro-etiquetas en mayúsculas espaciadas encima de cada título ni de resaltar una palabra en otro color en cada encabezado.

## 4. Componentes, ergonomía y movimiento
- Botones y controles interactivos con tamaño cómodo (mínimo `40px–44px` de alto en zonas táctiles/operativas) y distinción clara entre acción primaria, secundaria y destructiva/anulación (evitar dos botones rellenos idénticos compitiendo).
- En móvil/tablet: evitar tablas horizontales incómodas cuando convenga usar tarjetas compactas o vistas adaptadas; sin desborde horizontal (`overflow-x` accidental).
- **Animaciones y microinteracciones:** sutiles, rápidas (`120ms–220ms`) y con propósito funcional (feedback al agregar ítem, cambio de estado o apertura de modal/drawer). Respetar `prefers-reduced-motion`.

## 5. Reglas anti-"AI slop" y verificación visual
- No meter adornos visuales sin función ni elementos repetitivos de relleno.
- No dejar estados vacíos (`empty states`) mudos o rotos: mostrar mensaje claro y acción siguiente útil.
- Al rediseñar o crear una vista:
  1. Revisar cómo se ve en ancho móvil, tablet y escritorio.
  2. Comprobar legibilidad, espaciados, alineación y estados de carga/vacío/error.
  3. Hacer una revisión crítica final como si fuera un usuario usando el sistema por primera vez.

## 6. Dirección visual operativa (criterio vigente)
- **Primero la tarea, luego el adorno:** Rainer es una herramienta de mostrador y taller usada durante jornadas largas. Cada pantalla debe responder con rapidez: qué ocurre, cuál es el dato importante y qué acción sigue.
- **Una jerarquía, no una colección de tarjetas:** separar grupos con espacio y títulos; reservar paneles para contenido que realmente necesita agruparse. Evitar tarjetas anidadas, sombras fuertes, brillos, degradados y contornos de color decorativos.
- **Color con significado:** el color de marca señala selección, foco y acción primaria. Verde, ámbar y rojo se usan para estados y riesgo; no colorear cada icono o monto solo para añadir variedad.
- **Lectura tranquila:** etiquetas en español natural y capitalización de frase; evitar microtexto y bloques enteros en mayúsculas. Montos, códigos y cantidades alineados con numerales tabulares.
- **Acciones sin ambigüedad:** una acción principal por zona; secundarias en estilo neutral; acciones destructivas separadas y confirmadas. Mantener el estado y la siguiente acción cerca del contenido que los explica.
- **Patrones previsibles:** encabezado de página, filtros, contenido y acciones conservan posición y ritmo entre módulos. En móvil se apilan de forma deliberada; no se encoge una pantalla de escritorio sin replantear sus prioridades.
- **Movimiento funcional:** feedback breve al pulsar, añadir o cambiar de estado; no animar todos los elementos al entrar ni usar movimiento para reemplazar una señal visual comprensible.
- **Alcance de revisión:** priorizar POS, caja, taller, inventario y clientes; revisar luego reportes, compras y configuración con la misma escala visual y sin alterar lógica del negocio.