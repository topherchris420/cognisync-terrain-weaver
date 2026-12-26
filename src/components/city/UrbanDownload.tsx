import type { FieldBrief } from "@/lib/agri/parkingFieldBrief";
import { urbanStudy } from "@/lib/city/urban";

export function UrbanDownload({ brief, trees, source }: { brief: FieldBrief; trees: boolean; source?: string }) {
  function save() {
    const json = JSON.stringify(urbanStudy(brief, trees, source), null, 2);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    link.download = "mannahatta-urban.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <details className="field-costs urban-transfer">
      <summary>Take this lot to R.A.I.N. Urban Studio</summary>
      <p>The file includes exact coordinates, area, rain depth, both screening estimates and the tree sketch setting. Keep it private if the location is sensitive.</p>
      <p>In the R.A.I.N. Lab, choose Open Studio, then Urban Studio in the research commons. Choose this file to compare four speculative designs. Nothing uploads automatically.</p>
      <button type="button" className="demo-button" onClick={save}>Download study (.json)</button>
    </details>
  );
}
