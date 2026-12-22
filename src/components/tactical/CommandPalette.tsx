import { useEffect, useRef, useState } from "react";
import { useSensorOptics } from "@/lib/sensor-optics-context";
import { OPTIC_MODES, playTacticalSound, type SensorOpticMode } from "@/lib/sensor-optics";
import { PRESETS, type GeocodeResult } from "@/lib/geocode";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CloudRain, Eye, FileText, MapPin, Mic, MicOff, Search, Sliders, Volume2, type LucideIcon } from "lucide-react";

interface CommandPaletteProps {
  onSelectCity?: (preset: GeocodeResult & { zoom?: number }) => void;
  /** Left out until a place has been scanned, and so is the command. */
  onRunSimulation?: () => void;
  onExportPdf?: () => void;
}

interface Command {
  group: "Do" | "Map display" | "Go to";
  label: string;
  hint?: string;
  icon: LucideIcon;
  /** Other words people type or say for it. */
  also?: string;
  run: () => void;
}

const ALSO: Record<SensorOpticMode, string> = {
  NORMAL: "normal standard rgb satellite",
  NVG: "night vision nvg",
  FLIR: "flir thermal false color",
  CRT: "crt contrast",
  NOIR: "noir monochrome mono grayscale",
  IR: "ir infrared vegetation false color",
};

/** Words that say "do it" and nothing about what. */
const FILLER = /^(please|switch|change|set|go|fly|jump|move|take me|show|open|close|run|start|make|export|save|the|a|to|me|map|display)\s+/;

const words = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** A command matches when every word typed starts a word it is known by. */
export function matches(command: Pick<Command, "label" | "also">, query: string): boolean {
  let q = words(query);
  while (FILLER.test(q)) q = q.replace(FILLER, "");
  const known = words(`${command.label} ${command.also ?? ""}`).split(" ");
  return q.split(" ").every((word) => known.some((k) => k.startsWith(word)));
}

export function CommandPalette({ onSelectCity, onRunSimulation, onExportPdf }: CommandPaletteProps) {
  const { commandPaletteOpen, setCommandPaletteOpen, setMode, hudOpen, setHudOpen, soundEnabled, setSoundEnabled } = useSensorOptics();
  const [query, setQuery] = useState("");
  const [isListening, setIsListening] = useState(false);
  const recognition = useRef<{ start: () => void; stop: () => void } | null>(null);
  const [canListen, setCanListen] = useState(false);

  const commands: Command[] = [
    ...(onRunSimulation ? [{ group: "Do" as const, label: "Run the storm", also: "simulation simulate rain mm 50 50mm", icon: CloudRain, run: onRunSimulation }] : []),
    ...(onExportPdf ? [{ group: "Do" as const, label: "Save the PDF report", also: "dossier export", icon: FileText, run: onExportPdf }] : []),
    { group: "Do", label: hudOpen ? "Hide readouts" : "Show readouts", hint: "H", also: "hud heads up coordinates readouts", icon: Sliders, run: () => setHudOpen((v) => !v) },
    { group: "Do", label: soundEnabled ? "Turn sounds off" : "Turn sounds on", also: "audio mute", icon: Volume2, run: () => setSoundEnabled((v) => !v) },
    ...Object.values(OPTIC_MODES).map((m): Command => ({ group: "Map display", label: m.label, hint: m.shortcut, also: ALSO[m.id], icon: Eye, run: () => setMode(m.id) })),
    ...(onSelectCity ? PRESETS.map((city): Command => ({ group: "Go to", label: city.label, icon: MapPin, run: () => onSelectCity(city) })) : []),
  ];
  const found = query.trim() ? commands.filter((c) => matches(c, query)) : commands;

  const close = () => { setCommandPaletteOpen(false); setQuery(""); };
  const run = (command: Command) => { if (soundEnabled) playTacticalSound("click"); command.run(); close(); };

  // Speech arrives after the render that started it, so it needs the current commands.
  const heard = useRef<(text: string) => void>(() => {});
  heard.current = (text) => {
    const first = commands.find((c) => matches(c, text));
    if (first) run(first);
    else setQuery(text);
  };

  useEffect(() => {
    const w = window as unknown as Record<string, (new () => {
      lang: string;
      onresult: (e: { results: Array<Array<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    }) | undefined>;
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Recognition) return;
    const rec = new Recognition();
    rec.lang = "en-US";
    rec.onresult = (e) => { setIsListening(false); heard.current(e.results[0][0].transcript); };
    rec.onerror = () => setIsListening(false);
    rec.onend = () => setIsListening(false);
    recognition.current = rec;
    setCanListen(true);
  }, []);

  const toggleListening = () => {
    if (isListening) recognition.current?.stop();
    else recognition.current?.start();
    setIsListening(!isListening);
  };

  return (
    <Dialog open={commandPaletteOpen} onOpenChange={(open) => (open ? setCommandPaletteOpen(true) : close())}>
      <DialogContent className="gap-0 overflow-hidden rounded-sm p-0 sm:max-w-xl sm:rounded-sm">
        <DialogTitle className="px-5 pb-1 pt-4 text-lg font-semibold">Commands</DialogTitle>
        <DialogDescription className="px-5 pb-3 text-sm">Type part of a command, then press Enter.</DialogDescription>
        <div className="flex items-center gap-3 border-y border-border px-5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && query.trim() && found[0]) { e.preventDefault(); run(found[0]); } }}
            aria-label="Command"
            placeholder="Copenhagen, black and white, readouts"
            className="h-14 min-w-0 flex-1 bg-transparent text-base placeholder:text-muted-foreground focus-visible:outline-none"
            autoFocus
          />
          {canListen && (
            <button type="button" onClick={toggleListening} aria-pressed={isListening} aria-label={isListening ? "Stop listening" : "Speak a command"} className="grid h-10 w-10 shrink-0 place-items-center text-muted-foreground hover:text-foreground aria-pressed:text-primary">
              {isListening ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
            </button>
          )}
        </div>
        <div className="max-h-[360px] overflow-y-auto px-2 py-2">
          <p role="status" className={found.length ? "sr-only" : "px-3 py-4 text-muted-foreground"}>
            {found.length ? "" : `Nothing matches “${query.trim()}”. To find any other place, use the search box beside the map.`}
          </p>
          {(["Do", "Map display", "Go to"] as const).map((group) => {
            const items = found.filter((c) => c.group === group);
            return items.length > 0 && (
              <section key={group} aria-label={group} className="pb-2">
                <h3 className="px-3 py-2 text-sm text-muted-foreground">{group}</h3>
                {items.map((c) => (
                  <button key={c.label} type="button" onClick={() => run(c)} className={`flex min-h-10 w-full items-center gap-3 rounded-sm px-3 text-left hover:bg-muted ${query.trim() && c === found[0] ? "bg-muted" : ""}`}>
                    <c.icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="flex-1">{c.label}</span>
                    {c.hint && <kbd className="font-sans text-sm text-muted-foreground">{c.hint}</kbd>}
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
