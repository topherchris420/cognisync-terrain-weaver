import { useMemo } from "react";
import { briefMath, formatMath, MATH_BOUNDARY } from "@/lib/agri/briefMath";
import type { FieldBrief } from "@/lib/agri/parkingFieldBrief";

/** Every step between the inputs and the brief, in the order an engineer would work them. */
export function BriefMath({ brief }: { brief: FieldBrief }) {
  const sections = useMemo(() => briefMath(brief), [brief]);
  return (
    <article className="field-sheet math-sheet" aria-labelledby="math-title">
      <p>Mannahatta field brief, the calculation</p>
      <h2 id="math-title">{brief.site.name}</h2>
      <p className="field-sheet-boundary">
        <strong>{MATH_BOUNDARY.split(". ")[0]}.</strong> {MATH_BOUNDARY.split(". ").slice(1).join(". ")}
      </p>
      <p className="field-sheet-note">These are the values behind the brief before it rounds them. Extra digits are for checking the arithmetic, not a claim of precision.</p>
      <table>
        <caption className="sr-only">Calculation steps for each option</caption>
        <thead>
          <tr>
            <th scope="col">Step</th>
            {brief.options.map((o) => (
              <th key={o.id} scope="col">{o.label}</th>
            ))}
            <th scope="col">How</th>
          </tr>
        </thead>
        {sections.map((section) => (
          <tbody key={section.title}>
            <tr className="field-sheet-group">
              <th scope="rowgroup" colSpan={4}>{section.title}</th>
            </tr>
            {section.rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.label}</th>
                {row.values.map((v, i) => (
                  <td key={i}>
                    {formatMath(v, row.unit)}
                    {["ft²", "in", "ft³"].includes(row.unit) && <small> {row.unit}</small>}
                  </td>
                ))}
                <td>{row.how}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </article>
  );
}
