// The external viewer is opt-in and contained in an opaque-origin iframe.
// No postMessage channel and no access to application records or coordinates supplied by visitors.
const toggle = document.getElementById("toggle");
const viewer = document.getElementById("viewer");
const placeholder = document.getElementById("placeholder");
let frame = null;
toggle.addEventListener("click", () => {
  if (frame) {
    frame.remove();
    frame = null;
    placeholder.hidden = false;
    toggle.textContent = "Load live 3D city";
    toggle.setAttribute("aria-expanded", "false");
    return;
  }
  frame = document.createElement("iframe");
  frame.title = "OpenCities 3D New York context";
  frame.setAttribute("sandbox", "allow-scripts");
  frame.referrerPolicy = "no-referrer";
  frame.allow = "camera 'none'; microphone 'none'; geolocation 'none'";
  frame.src = "./map.html";
  placeholder.hidden = true;
  viewer.appendChild(frame);
  toggle.textContent = "Close live 3D city";
  toggle.setAttribute("aria-expanded", "true");
});
// The downloadable review copy can hand off to the existing public app.
// On the app itself, relative links preserve the current deployment.
for (const link of document.querySelectorAll("[data-app]")) {
  if (location.protocol === "file:") link.href = "https://phaseroot.vercel.app" + link.dataset.app;
}
