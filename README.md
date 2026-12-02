# Visual Panda

**pandas for everyone, no code required.**

Drop in a CSV or Excel file, transform your data with clicks and download the result. Every action in the interface generates and runs a real line of [pandas](https://pandas.pydata.org/), and you can view and copy the full script at any time, so it also works as a way to learn pandas.

**Your data never leaves your computer.** Everything runs in your browser thanks to [Pyodide](https://pyodide.org/) (CPython compiled to WebAssembly). No server, no uploads, no accounts.

![Visual Panda workbench: filtered table, steps panel and generated pandas code](.github/captura.png)

## What you can do

| Category | Operations |
| --- | --- |
| Filter and sort | Conditional filters (equals, greater than, contains, empty…), sorting, first/last rows, random sample |
| Clean | Drop empty rows, fill blanks (value, zero, mean, median), drop duplicates, replace values, clean text |
| Analyze | Group by several columns with several metrics, pivot tables, value counts, statistics (`describe`) |
| Combine | Join two files on a shared column (like VLOOKUP), concatenate text columns |
| Compute | Calculated columns, conditional columns (if… then…), cumulative sums, differences, % change, rounding |
| Types and dates | Convert to number, integer, text, date, boolean or category; extract year/month/day/weekday |
| Expert mode | Write your own line of pandas |

Also:

- Quick charts (bar, line, histogram) of the current result.
- Code panel: the pandas script equivalent to your steps, ready to copy.
- Recipes: save your steps as `.json` and reapply them to another file (next month's report, in one click).
- Edit, reorder and delete steps; if a step fails you see the pandas error and the table keeps the last valid result.
- Click any cell to expand it; drag header edges to widen columns.
- Export to CSV or Excel with the file name of your choice.

## Running it

Requirements: Node.js 20 or later and an internet connection (the Python runtime is downloaded from a CDN the first time).

```bash
git clone https://github.com/Pedro-Sarmiento/visual-panda.git
cd visual-panda
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and drop in your file (or use the sample data). There are no environment variables or services to configure.

For a production build:

```bash
npm run build
npm start
```

The first load downloads the Python runtime (about 15 MB) from a CDN; after that it is cached.

## Tests

```bash
npm test
```

92 tests (Vitest + React Testing Library) cover pandas code generation, recipes, UI components and edge cases (quote escaping, empty values, types…).

## How it works

```
UI (Next.js + React + Tailwind)
   └─ each user step  ──►  one line of pandas (lib/operations.ts)
         └─ the full pipeline runs in Pyodide (lib/pyodide.ts)
               └─ pandas runs in WebAssembly, inside your browser
```

- Files are written to Pyodide's virtual file system, so the code shown (`pd.read_csv("your_file.csv")`) is exactly the code that runs.
- Excel is read and written with `openpyxl`, installed on demand from PyPI via micropip.

## Security and privacy

- No backend: the app is 100% static; data is processed locally and never sent to any server.
- Values you type are inserted into the Python code as escaped literals (`JSON.stringify`), never interpreted.
- Expert mode and recipes can contain arbitrary pandas code that runs in your browser: when you load a recipe with expert code, the app asks for confirmation. Only load recipes from people you trust.
- Pyodide is loaded from the jsDelivr CDN with a pinned version (`v0.26.4`).
- Known accepted risk: `npm audit` flags an old `postcss` bundled inside Next.js (used only at build time, on our own CSS; no upstream fix yet).

## Stack

Next.js 16 · React 19 · Tailwind CSS 4 · Pyodide 0.26 (pandas + numpy + openpyxl) · Recharts · Lenis · Vitest

## License

[MIT](LICENSE)
