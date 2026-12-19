// Arcades on Acid token / coin / subtle fairground kit, blended with Acid Roulette audio settings.
import { createAoaAudio, mountFairgroundButton, mountVolumePill } from "./aoaFairground.js?v=aoa3";
import { getAudioContext, getAudioSettings, setMasterVolume, setLocalMuted, setMusicEnabled, unlockAudio } from "./sfx.js?v=r5";

export const aoa = createAoaAudio({
  storageKey: "ar_fairground_v2",
  fairDefault: true,
  fairVolDefault: 0.42,
  glassCollector: true,
  distantSiren: true,
  distantTill: true,
  getContext: () => getAudioContext(),
  isMuted: () => getAudioSettings().muted || getAudioSettings().volume <= 0.001,
  getVolume: () => getAudioSettings().volume,
});
export function setAoaSoundOn(_v) { /* driven by getAudioSettings() */ }
export function mountRouletteVolumePill(host) {
  return mountVolumePill(host, {
    getVolume: () => getAudioSettings().volume,
    setVolume: (v) => { unlockAudio(); setMasterVolume(v); aoa.setFairground({}); },
    isMuted: () => getAudioSettings().muted,
    setMuted: (m) => { unlockAudio(); setLocalMuted(m); aoa.setFairground({}); },
    getMusicOn: () => getAudioSettings().musicOn,
    setMusicOn: (on) => { unlockAudio(); setMusicEnabled(on); },
    musicLabel: "Casino lounge",
    aoa,
  });
}
aoa.attach();
export { mountFairgroundButton };
