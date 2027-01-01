import { RAIN_TESTS, SEA_TESTS, type RainIn, type SeaId, type Stress } from "@/lib/futures/model";

/** The same weather for every future. Shown by the table and again by the numbers. */
export function TestControls({ id, stress, onChange }: { id: string; stress: Stress; onChange: (stress: Stress) => void }) {
  const sea = SEA_TESTS.find((t) => t.id === stress.sea)!;
  const rain = RAIN_TESTS.find((t) => t.inches === stress.rainIn)!;
  return (
    <div className="fl-tests">
      <div>
        <label htmlFor={`${id}-sea`}>Water in the harbor</label>
        <select id={`${id}-sea`} value={stress.sea} aria-describedby={`${id}-sea-note`} onChange={(e) => onChange({ ...stress, sea: e.target.value as SeaId })}>
          {SEA_TESTS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <p id={`${id}-sea-note`}>{sea.detail}</p>
      </div>
      <div>
        <label htmlFor={`${id}-rain`}>Rain in the storm</label>
        <select id={`${id}-rain`} value={stress.rainIn} aria-describedby={`${id}-rain-note`} onChange={(e) => onChange({ ...stress, rainIn: Number(e.target.value) as RainIn })}>
          {RAIN_TESTS.map((t) => <option key={t.inches} value={t.inches}>{t.label}</option>)}
        </select>
        <p id={`${id}-rain-note`}>{rain.detail}</p>
      </div>
    </div>
  );
}
