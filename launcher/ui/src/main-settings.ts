// Wendet Darstellungs-Einstellungen auf <html> an (Akzentfarbe, Effekte, Scanlines, Sound).
import { state } from "./state";
import { setSoundEnabled, setSoundVolume, setHoverSounds } from "./sound";

export function applySettings() {
  const s = state.settings;
  const root = document.documentElement;
  root.dataset.accent = s.accent;
  root.classList.toggle("reduce-fx", s.reduceFx);
  root.classList.toggle("no-scanlines", !s.scanlines);
  root.lang = s.lang;
  setSoundEnabled(s.sound);
  setSoundVolume(s.volume);
  setHoverSounds(s.hoverSounds);
}
