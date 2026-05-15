# Instructor Dashboard

React conversion of the Instructor Dashboard (multi-schema upload).
Supports the old LM export and the Dataverse GradesheetItem schema.
When deployed as a static site, the dashboard falls back to bundled data if the PowerApps runtime is not available.

## Project Structure

```
instructor-dashboard/
├── index.html                        # Loads Plotly + SheetJS from CDN
├── vite.config.js
├── package.json
└── src/
    ├── main.jsx                      # React entry point
    ├── App.jsx                       # Root component — composes everything
    ├── styles/
    │   └── global.css                # CSS variables, resets, shared layout
    ├── hooks/
    │   └── useDashboardData.js       # All state, filters, and derived values
    ├── utils/
    │   ├── dataUtils.js              # Pure helpers: toNumber, mean, normalizeName, etc.
    │   ├── fileReader.js             # Reads xlsx/csv via window.XLSX (SheetJS)
    │   └── schemaBuilders.js         # buildAppData, buildPredictionData, schema parsers
    └── components/
        ├── UploadCard/
        │   ├── UploadCard.jsx
        │   └── UploadCard.module.css
        ├── Filters/
        │   ├── Filters.jsx
        │   └── Filters.module.css
        ├── KpiGrid/
        │   ├── KpiGrid.jsx
        │   └── KpiGrid.module.css
        ├── PlotChart/
        │   ├── PlotChart.jsx         # Thin wrapper around window.Plotly.newPlot
        │   └── PlotChart.module.css
        ├── DataTable/
        │   └── DataTable.jsx         # Generic reusable table
        ├── ChartsSection/
        │   └── ChartsSection.jsx     # All 4 Plotly charts
        └── TablesSection/
            └── TablesSection.jsx     # Recent lessons + weak-area tables
```

## Getting Started

```bash
npm install
npm run dev
```

Build for production:
```bash
npm run build
```

## Notes

- **Plotly** and **SheetJS** are loaded from CDN in `index.html` — no npm packages needed for them. They are available as `window.Plotly` and `window.XLSX`.
- All schema parsing logic is in `src/utils/schemaBuilders.js`.
- All state and derived data live in `src/hooks/useDashboardData.js` — components are kept as pure as possible.
- CSS Modules are used per component; global variables and layout helpers are in `src/styles/global.css`.
- **Predictions** are generated automatically from the uploaded scores file using ONNX models served from `public/models`.
