/**
 * Deterministic Spine-style SVG bone driver for assets/carol-rig/carol_spine.svg.
 * Zero whole-sprite squash/stretch; drives only articulated <g id> nodes around data-pivot.
 */
export function parsePivot(el) {
  const raw = el?.getAttribute("data-pivot");
  if (!raw) return [256, 256];
  const [x, y] = raw.split(",").map(Number);
  return [Number.isFinite(x) ? x : 256, Number.isFinite(y) ? y : 256];
}

function setRotate(el, deg, tx = 0, ty = 0) {
  if (!el) return;
  const [px, py] = parsePivot(el);
  const parts = [];
  if (Math.abs(tx) > 0.01 || Math.abs(ty) > 0.01) {
    parts.push(`translate(${tx.toFixed(2)} ${ty.toFixed(2)})`);
  }
  if (Math.abs(deg) > 0.01) {
    parts.push(`rotate(${deg.toFixed(2)} ${px} ${py})`);
  }
  if (parts.length) el.setAttribute("transform", parts.join(" "));
  else el.removeAttribute("transform");
}

function setVisible(el, on) {
  if (!el) return;
  if (on) el.removeAttribute("display");
  else el.setAttribute("display", "none");
}

const CAROL_EYES = ["normal", "blink", "smug", "shock", "happy", "side-look", "squint", "deadpan", "wink", "starry"];
const CAROL_MOUTHS = ["smile", "open-small", "open-wide", "shock", "flat", "smirk", "grin"];
const CAROL_ARMS = ["hug", "wave", "point", "chin", "thumb", "grip-mic", "hold-sign"];
const CAROL_FX = ["sweat", "stress", "vein", "bang", "question", "rays", "heart"];
const CAROL_WEAR = {
  "slot-glasses": ["wear-sunglasses", "wear-black-frames"],
  "slot-headwear": ["wear-rank-one-crown"],
  "slot-whale-wear": ["whale-sunglasses", "whale-crown"],
};

/**
 * Apply deterministic bone pose at time t (seconds).
 * @param {SVGSVGElement} svgRoot
 * @param {object} opts
 */
export function applyCarolSpinePose(svgRoot, opts = {}) {
  const {
    t = 0, gazeX = 0, gazeY = 0,
    emotion = "normal",         // Legacy alias for eye.
    eye = emotion,
    armPose = "hug",
    speakingRms = 0,
    blink = ((t % 4.8) + 4.8) % 4.8 >= 4.66,
    mouth = opts.restMouth ?? (eye === "shock" ? "shock" : "smile"),
    fx = "none",
    glasses = false,
    headwear = "none",
    whaleWear = "none",
    signText = "",
  } = opts;

  const q = (id) => svgRoot.querySelector(`#${id}`);
  const speaking = speakingRms > 0.16;

  // Gentle organic breathing & speech articulation (no whole-sprite squash!)
  const breatheY = Math.sin(t * 2.1) * 1.8;
  const headNod = Math.sin(t * 1.9) * 2.2 + (speaking ? Math.sin(t * 8.2) * 1.5 * speakingRms : 0);
  const hairSway = headNod * 0.52 + Math.sin(t * 1.9 - 0.35) * 1.0;
  const ahogeSpring = Math.sin(t * 1.9 - 0.55) * 7.2 + (speaking ? Math.cos(t * 8.2) * 4.5 * speakingRms : 0);
  const whaleTailWag = Math.sin(t * 4.2) * 8.5 + (speaking ? Math.sin(t * 9.0) * 3.0 * speakingRms : 0);

  setRotate(q("rig-root"), 0, 0, breatheY);
  setRotate(q("hair-back"), hairSway + gazeX * 3, gazeX * 3, gazeY * 3);
  setRotate(q("head-group"), headNod + gazeX * 6, gazeX * 6, gazeY * 5);
  setRotate(q("ahoge"), ahogeSpring + gazeX * 6);
  setRotate(q("whale-group"), Math.sin(t * 1.6) * 0.8, 0, Math.sin(t * 2.1 - 0.25) * 1.2);
  setRotate(q("whale-tail"), whaleTailWag);

  const activeArm = CAROL_ARMS.includes(armPose) ? armPose : "hug";
  for (const pose of CAROL_ARMS) setVisible(q(`arm-left-${pose}`), activeArm === pose);
  setVisible(q("arm-right-hug"), true);
  setVisible(q("arm-right-wave"), false);
  setVisible(q("arm-right-point"), false);

  const leftArmDeg = {
    hug: Math.sin(t * 1.8) * 1.6,
    wave: Math.sin(t * 10.5) * 11,
    point: -4 + Math.sin(t * 3.8) * 3.5,
    chin: headNod * 0.48,
    thumb: Math.sin(t * 2.6) * 2.7,
    "grip-mic": Math.sin(t * 2.1) * 1.8,
    "hold-sign": Math.sin(t * 1.6) * 1.1,
  }[activeArm];
  setRotate(q("arm-left"), activeArm === "hug" ? leftArmDeg : 0);
  setRotate(q("arm-left-back"), activeArm === "hug" ? 0 : leftArmDeg);
  setRotate(q("arm-right"), -Math.sin(t * 1.8) * 1.4);

  const label = q("sign-text");
  if (label && activeArm === "hold-sign") {
    const text = Array.from(String(signText ?? "").trim()).slice(0, 4).join("") || "可试玩";
    if (label.textContent !== text) label.textContent = text;
  }

  let eyeState = CAROL_EYES.includes(eye) ? eye : "normal";
  if (blink && !["wink", "shock", "happy", "blink"].includes(eyeState)) eyeState = "blink";
  for (const state of CAROL_EYES) setVisible(q(`eyes-${state}`), eyeState === state);

  let mouthState = CAROL_MOUTHS.includes(mouth) ? mouth : "smile";
  if (speaking) mouthState = speakingRms > 0.45 ? "open-wide" : "open-small";
  for (const state of CAROL_MOUTHS) setVisible(q(`mouth-${state}`), mouthState === state);

  const fxSlot = q("slot-fx");
  const showFx = CAROL_FX.includes(fx);
  setVisible(fxSlot, showFx);
  for (const state of CAROL_FX) setVisible(q(`fx-${state}`), fx === state);
  setRotate(fxSlot, showFx ? Math.sin(t * 4) * 1.65 : 0, 0,
    showFx ? Math.sin(t * 5.3) * 0.85 + Math.sin(t * 9.1) * 0.35 : 0);

  const activeWear = {
    "slot-glasses": glasses === true ? "wear-sunglasses" : `wear-${glasses}`,
    "slot-headwear": `wear-${headwear}`,
    "slot-whale-wear": `whale-${whaleWear}`,
  };
  for (const [slot, variants] of Object.entries(CAROL_WEAR)) {
    const active = activeWear[slot];
    setVisible(q(slot), variants.includes(active));
    for (const variant of variants) setVisible(q(variant), variant === active);
  }
}

/** Apply a catalog pose. Stage and evidence cues are consumed by the director. */
export function applyCarolPreset(svgRoot, catalog, presetName, overrides = {}) {
  const presets = catalog?.presets ?? {};
  const preset = Object.hasOwn(presets, presetName) ? presets[presetName] : presets["平稳播榜"];
  applyCarolSpinePose(svgRoot, {
    eye: preset?.eye ?? catalog?.defaults?.eye,
    restMouth: preset?.restMouth ?? catalog?.defaults?.restMouth,
    armPose: preset?.arm ?? catalog?.defaults?.arm,
    fx: preset?.fx,
    glasses: preset?.wearGlasses,
    headwear: preset?.wearHeadwear,
    whaleWear: preset?.wearWhale,
    signText: preset?.signText,
    ...overrides,
  });
}
