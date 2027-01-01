import { createContext, useContext, useMemo, type ReactNode } from "react";
import { PUBLICATIONS, READ_DEPTH } from "@/lib/futures/publications";
import type { SourceNote } from "@/lib/futures/types";

const Notes = createContext<ReadonlyMap<string, SourceNote>>(new Map());

export function SourceNotes({ notes, children }: { notes: SourceNote[]; children: ReactNode }) {
  const map = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  return <Notes.Provider value={map}>{children}</Notes.Provider>;
}

/** Links to what a statement rests on, and how closely a paper was read. */
export function Sources({ ids }: { ids: string[] }) {
  const notes = useContext(Notes);
  return (
    <span className="fl-sources">
      {ids.map((id) => {
        const paper = PUBLICATIONS[id];
        if (paper) {
          return (
            <span key={id}>
              <a href={paper.url}>{paper.cite}, {paper.year}</a>
              {paper.read !== "passages" && <> ({READ_DEPTH[paper.read].toLowerCase()})</>}
            </span>
          );
        }
        const note = notes.get(id);
        if (note) return <span key={id}><a href={`#source-${id}`}>{note.title}</a></span>;
        return <span key={id}><a href="#check">Worked out by this lab</a></span>;
      })}
    </span>
  );
}
