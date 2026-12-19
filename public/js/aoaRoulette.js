// Arcades on Acid token / coin / subtle fairground kit, blended with the roulette sound switch.
import { createAoaAudio, mountFairgroundButton } from "./aoaFairground.js?v=aoa1";
let soundOn = true;
export const aoa = createAoaAudio({
  storageKey: "ar_fairground_v1",
  fairDefault: false,
  isMuted: () => !soundOn,
  getVolume: () => 1,
});
export function setAoaSoundOn(v) { soundOn = !!v; }
aoa.attach();
export { mountFairgroundButton };
