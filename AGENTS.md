# Project architecture
- Keep guide name matching and report organization selection in `src/lib/guiaFilters.ts` so filtering rules can be tested independently of rendering.
- Scope Dashboard organization selections to the active pension fund and use the same filtered summaries for the table and PDF export to prevent cross-fund selection leakage or mismatched totals.