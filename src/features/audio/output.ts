/** Gain over what the game mixes, before the limiter. */
const BOOST = 1.4;
/** Below this nothing is touched. Above it, peaks bend toward CEILING. */
const KNEE = 0.8;
const CEILING = 0.98;
/** How far over the top a peak can come and still be bent instead of cut. */
const REACH = 2;

/**
 * The limiter takes a few milliseconds to react, and a splash or a howl over a
 * song gets past it. This rounds those peaks so that none reaches the top.
 */
function softClip(context: BaseAudioContext) {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const value = (i / (curve.length - 1) * 2 - 1) * REACH;
    const size = Math.abs(value);
    curve[i] = size <= KNEE ? value : Math.sign(value) * (KNEE + (CEILING - KNEE) * Math.tanh((size - KNEE) / (CEILING - KNEE)));
  }
  const shaper = context.createWaveShaper();
  shaper.curve = curve;
  return shaper;
}

/**
 * Last stage of everything that sounds. It makes the game loud and holds the
 * peaks under the top, so that songs and effects together do not clip. Returns
 * where to connect: its gain is the volume of the player.
 */
export function createOutput(context: BaseAudioContext): GainNode {
  const volume = context.createGain();
  const boost = context.createGain();
  boost.gain.value = BOOST;
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 4;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.2;
  // The shaper only reads from -1 to 1: scaled down on the way in.
  const scale = context.createGain();
  scale.gain.value = 1 / REACH;
  volume.connect(boost).connect(limiter).connect(scale).connect(softClip(context)).connect(context.destination);
  return volume;
}
