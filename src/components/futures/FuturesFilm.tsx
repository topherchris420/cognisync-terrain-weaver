import { useRef } from "react";
import { Play, X } from "lucide-react";

const film = "/film/resonance.mp4";
const poster = "/film/resonance.webp";

export function FuturesFilm() {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  function watch() {
    const player = video.current;
    if (!dialog.current || !player) return;
    dialog.current.showModal();
    // Keep the film off the network until the visitor chooses to watch it.
    if (!player.hasAttribute("src")) player.src = film;
    // Native controls remain available if the browser requires another tap.
    void player.play().catch(() => {});
  }

  // Stop sound immediately, before the browser queues the dialog's close event.
  function closeFilm() {
    video.current?.pause();
    dialog.current?.close();
  }

  return (
    <>
      <button type="button" className="fl-watch" aria-haspopup="dialog" onClick={watch}>
        <span className="fl-preview">
          <img src={poster} width="1440" height="648" alt="" />
          <Play aria-hidden="true" size={18} fill="currentColor" />
        </span>
        <span>Watch Resonance<small>Vers3Dynamics · 32 seconds</small></span>
      </button>
      <dialog ref={dialog} className="fl-film" aria-labelledby="film-title" onCancel={closeFilm}>
        <header>
          <h2 id="film-title">Resonance</h2>
          <button type="button" aria-label="Close film" onClick={closeFilm}>
            <X aria-hidden="true" />
          </button>
        </header>
        <video ref={video} aria-labelledby="film-title" aria-describedby="film-description" controls playsInline preload="none" poster={poster} width="1440" height="648">
          <track kind="captions" src="/film/resonance.en.vtt" srcLang="en" label="English" />
        </video>
        <footer>
          <span>A film by Vers3Dynamics</span>
          <a href={film}>Open MP4</a>
        </footer>
        <span id="film-description" className="sr-only">
          A researcher turns a dial. Sand forms patterns, a fly lifts from his hand and a model city lights up.
          A double helix becomes a sound wave. An instrumental score accompanies the film without dialogue.
        </span>
      </dialog>
    </>
  );
}
