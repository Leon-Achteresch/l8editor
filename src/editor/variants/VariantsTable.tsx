import { ID_COLUMN } from "./lib/parse-csv";
import { variantIssueLabel } from "./lib/variant-issue-label";
import type { VariantsTableProps } from "./types/variants";

export function VariantsTable({ table, plan }: VariantsTableProps) {
  const valueColumns = table.headers.map((name, index) => ({ name, index })).filter(column => column.name.trim().toLowerCase() !== ID_COLUMN);
  return (
    <div className="studio-scroll" tabIndex={0}>
      <table className="studio-table variants-table">
        <thead>
          <tr>
            <th scope="col">ID</th>
            {valueColumns.map(column => <th key={column.name} scope="col">{column.name}</th>)}
            <th scope="col">Ziel</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {plan.rows.map((row, rowIndex) => {
            const issues = [...row.errors, ...row.warnings];
            const state = row.errors.length ? "error" : row.warnings.length ? "warning" : "ok";
            return (
              <tr key={`${rowIndex}:${row.id}`} data-state={state}>
                <td>{row.id}</td>
                {valueColumns.map(column => <td key={column.name}>{table.rows[rowIndex]?.[column.index]}</td>)}
                <td title={row.output}>{row.output.split(/[\\/]/).pop()}</td>
                <td>{issues.length ? issues.map(variantIssueLabel).join(" · ") : "Bereit"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
