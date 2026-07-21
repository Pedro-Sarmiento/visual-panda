# Visual Panda

**pandas para todo el mundo, sin escribir código.**

Arrastra un CSV o un Excel, transforma tus datos con clics y descarga el resultado. Cada acción de la interfaz genera y ejecuta una línea real de [pandas](https://pandas.pydata.org/), y puedes ver y copiar el script completo en todo momento, así que también sirve para aprender pandas.

**Tus datos nunca salen de tu ordenador.** Todo se ejecuta en tu navegador gracias a [Pyodide](https://pyodide.org/) (CPython compilado a WebAssembly). No hay servidor, no hay subidas, no hay cuentas.

![Mesa de trabajo de Visual Panda: tabla filtrada, panel de pasos y código pandas generado](.github/captura.png)

## Qué puedes hacer

| Categoría | Operaciones |
| --- | --- |
| Filtrar y ordenar | Filtros por condición (igual, mayor, contiene, vacío…), ordenar, primeras/últimas filas, muestra aleatoria |
| Limpiar | Quitar filas vacías, rellenar vacíos (valor, cero, media, mediana), quitar duplicados, sustituir valores, limpiar texto |
| Analizar | Agrupar por varias columnas con varias métricas, tabla dinámica (pivot), contar valores, estadísticas (`describe`) |
| Combinar | Cruzar dos archivos por una columna común (como BUSCARV), unir columnas de texto |
| Calcular | Columnas calculadas, columnas condicionales (si… entonces…), acumulados, diferencias, % de cambio, redondeo |
| Tipos y fechas | Convertir a número, entero, texto, fecha, verdadero/falso o categoría; extraer año/mes/día/día de la semana |
| Modo experto | Escribe tu propia línea de pandas |

Además:

- Gráficos rápidos (barras, líneas, histograma) del resultado actual.
- Panel de código: el script pandas equivalente a tus pasos, listo para copiar.
- Recetas: guarda tus pasos como `.json` y reaplícalos a otro archivo (el informe del mes que viene, con un clic).
- Edita, reordena y elimina pasos; si un paso falla, ves el error de pandas y la tabla conserva el último resultado válido.
- Clic en cualquier celda para expandirla; arrastra el borde de las cabeceras para ensanchar columnas.
- Exporta a CSV o Excel con el nombre que elijas.

## Cómo ejecutarlo

Requisitos: Node.js 20 o superior y conexión a internet (el runtime de Python se descarga de CDN la primera vez).

```bash
git clone https://github.com/Pedro-Sarmiento/visual-panda.git
cd visual-panda
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) y arrastra tu archivo (o usa los datos de ejemplo). No hay variables de entorno ni servicios que configurar.

Para la versión de producción:

```bash
npm run build
npm start
```

La primera carga descarga el runtime de Python (unos 15 MB) desde CDN; después queda cacheado.

## Tests

```bash
npm test
```

92 tests (Vitest + React Testing Library) cubren la generación de código pandas, las recetas, los componentes de la interfaz y los casos límite (escapado de comillas, valores vacíos, tipos…).

## Cómo funciona

```
UI (Next.js + React + Tailwind)
   └─ cada paso del usuario  ──►  una línea de pandas (lib/operations.ts)
         └─ el pipeline completo se ejecuta en Pyodide (lib/pyodide.ts)
               └─ pandas corre en WebAssembly, dentro de tu navegador
```


- Los archivos se escriben en el sistema de ficheros virtual de Pyodide, así el código mostrado (`pd.read_csv("tu_archivo.csv")`) es exactamente el que se ejecuta.
- Excel se lee y se escribe con `openpyxl`, instalado bajo demanda desde PyPI vía micropip.

## Seguridad y privacidad

- Sin backend: la aplicación es 100 % estática; los datos se procesan en local y nunca se envían a ningún servidor.
- Los valores que escribes se insertan en el código Python como literales escapados (`JSON.stringify`), no se interpretan.
- El modo experto y las recetas pueden contener código pandas arbitrario que se ejecuta en tu navegador: al cargar una receta con código experto la aplicación pide confirmación. Carga solo recetas de personas en las que confíes.
- Pyodide se carga desde el CDN de jsDelivr con la versión fijada (`v0.26.4`).
- Riesgo aceptado conocido: `npm audit` señala un `postcss` antiguo empaquetado dentro de Next.js (solo se usa en build, sobre nuestro propio CSS; sin parche aguas arriba todavía).

## Stack

Next.js 16 · React 19 · Tailwind CSS 4 · Pyodide 0.26 (pandas + numpy + openpyxl) · Recharts · Lenis · Vitest

## Licencia

[MIT](LICENSE)
