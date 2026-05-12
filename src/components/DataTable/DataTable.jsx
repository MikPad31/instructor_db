/**
 * DataTable
 * columns: Array<{ key: string, label: string }>
 * rows:    Array<object>
 * formatters: { [key]: (value, row) => string }
 */
export default function DataTable({ columns, rows, formatters = {} }) {
  return (
    <table>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {columns.map((c) => (
              <td key={c.key}>
                {formatters[c.key] ? formatters[c.key](r[c.key], r) : (r[c.key] ?? "")}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
