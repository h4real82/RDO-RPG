/**
 * Authored beat sheet for the Saints Hotel private room scene.
 *
 * The timeline is pure data + math so the choreography stays deterministic and
 * testable even though the actors, camera and mosaic renderer live in the
 * runtime. Times are seconds after the player reaches the foot of the bed.
 */
export type HotelBedPhase =
  | 'undress' | 'mount' | 'act' | 'climax' | 'dismount'
  | 'dress' | 'reveal' | 'pay' | 'leave' | 'afterglow';

export type HotelBedCue =
  | 'filter-on' | 'pants-off' | 'skirt-off' | 'mount' | 'act' | 'flip' | 'yeehaw'
  | 'dismount' | 'pants-on' | 'filter-off' | 'pay' | 'leave' | 'done';

/** Cue times. The act runs ~12.7 s and switches from missionary to doggy mid-way. */
export const HOTEL_BED = {
  filterOn: 0.25,
  pantsOff: 1.2,
  skirtOff: 2.0,
  mount: 3.0,
  act: 3.9,
  flip: 10.0,
  yeehaw: 16.6,
  dismount: 17.4,
  pantsOn: 19.1,
  filterOff: 20.3,
  pay: 21.4,
  leave: 23.4,
  done: 25.0,
} as const;

export const HOTEL_BED_ACT_SECONDS = HOTEL_BED.yeehaw - HOTEL_BED.act;
export const HOTEL_BED_FLIP_SECONDS = 2.4;

const CUES: readonly { cue: HotelBedCue; at: number }[] = [
  { cue: 'filter-on', at: HOTEL_BED.filterOn },
  { cue: 'pants-off', at: HOTEL_BED.pantsOff },
  { cue: 'skirt-off', at: HOTEL_BED.skirtOff },
  { cue: 'mount', at: HOTEL_BED.mount },
  { cue: 'act', at: HOTEL_BED.act },
  { cue: 'flip', at: HOTEL_BED.flip },
  { cue: 'yeehaw', at: HOTEL_BED.yeehaw },
  { cue: 'dismount', at: HOTEL_BED.dismount },
  { cue: 'pants-on', at: HOTEL_BED.pantsOn },
  { cue: 'filter-off', at: HOTEL_BED.filterOff },
  { cue: 'pay', at: HOTEL_BED.pay },
  { cue: 'leave', at: HOTEL_BED.leave },
  { cue: 'done', at: HOTEL_BED.done },
];

export interface HotelBedBeat {
  time: number;
  phase: HotelBedPhase;
  /** Opacity of the privacy mosaic (0 hidden, 1 fully covered). */
  filter: number;
  /** How undressed the cowboy is (0 jeans, 1 bare legs). */
  barePlayer: number;
  /** How undressed the lady is (0 dress, 1 bare legs). */
  bareGuest: number;
  /** Player seat weight; ramps up while he jumps onto the mattress. */
  onBed: number;
  /** Backward lean of the cowboy while he is on top. */
  recline: number;
  /** Rhythmic 0..1 pulse used for the act itself. */
  rhythm: number;
  /** Position blend: 0 = missionary on top, 1 = taking her from behind. */
  flip: number;
  /** 1 while the couple is in the missionary position. */
  missionary: number;
  /** 1 while the couple is in the doggy position. */
  doggy: number;
  /** 1 for the harder second half of the act. */
  hard: number;
  /** Bent and opened legs of the lady. */
  guestOpen: number;
  /** Rhythmic hip motion of the lady. */
  guestAct: number;
  /** Flight progress of the thrown banknotes. */
  money: number;
  caption: string;
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

/** Smooth 0..1 ramp between two authored times. */
export function hotelBedRamp(time: number, from: number, to: number): number {
  const span = to - from;
  if (!Number.isFinite(span) || Math.abs(span) < 1e-6) return time >= to ? 1 : 0;
  const value = clamp01((time - from) / span);
  return value * value * (3 - 2 * value);
}

function phaseAt(time: number): HotelBedPhase {
  if (time < HOTEL_BED.mount) return 'undress';
  if (time < HOTEL_BED.act) return 'mount';
  if (time < HOTEL_BED.yeehaw) return 'act';
  if (time < HOTEL_BED.dismount) return 'climax';
  if (time < HOTEL_BED.pantsOn) return 'dismount';
  if (time < HOTEL_BED.filterOff) return 'dress';
  if (time < HOTEL_BED.pay) return 'reveal';
  if (time < HOTEL_BED.leave) return 'pay';
  if (time < HOTEL_BED.done) return 'leave';
  return 'afterglow';
}

/** Sample the whole scene state at an authored time. */
export function hotelBedBeat(time: number): HotelBedBeat {
  const t = Number.isFinite(time) ? Math.max(0, time) : 0;
  // Faster, harder rhythm once they switch to the second position.
  const frequency = t < HOTEL_BED.flip ? 1.35 : 1.85;
  const actPulse = t >= HOTEL_BED.act && t < HOTEL_BED.yeehaw
    ? .5 + .5 * Math.sin((t - HOTEL_BED.act) * 2 * Math.PI * frequency)
    : 0;
  const onBed = hotelBedRamp(t, HOTEL_BED.mount, HOTEL_BED.mount + .7)
    * (1 - hotelBedRamp(t, HOTEL_BED.dismount, HOTEL_BED.dismount + .8));
  const flip = hotelBedRamp(t, HOTEL_BED.flip, HOTEL_BED.flip + HOTEL_BED_FLIP_SECONDS);
  return {
    time: t,
    phase: phaseAt(t),
    filter: hotelBedRamp(t, HOTEL_BED.filterOn, HOTEL_BED.filterOn + .45)
      * (1 - hotelBedRamp(t, HOTEL_BED.filterOff, HOTEL_BED.filterOff + .9)),
    barePlayer: hotelBedRamp(t, HOTEL_BED.pantsOff, HOTEL_BED.pantsOff + .45)
      * (1 - hotelBedRamp(t, HOTEL_BED.pantsOn, HOTEL_BED.pantsOn + .4)),
    bareGuest: hotelBedRamp(t, HOTEL_BED.skirtOff, HOTEL_BED.skirtOff + .5)
      * (1 - hotelBedRamp(t, HOTEL_BED.filterOff, HOTEL_BED.filterOff + .5)),
    onBed,
    recline: hotelBedRamp(t, HOTEL_BED.mount + .5, HOTEL_BED.act)
      * (1 - hotelBedRamp(t, HOTEL_BED.yeehaw, HOTEL_BED.dismount)) * .58,
    rhythm: actPulse,
    flip,
    missionary: 1 - flip,
    doggy: flip,
    hard: flip,
    guestOpen: hotelBedRamp(t, .6, 2.2) * (1 - hotelBedRamp(t, HOTEL_BED.filterOff, HOTEL_BED.filterOff + .6)),
    guestAct: actPulse,
    money: t < HOTEL_BED.pay ? 0 : hotelBedRamp(t, HOTEL_BED.pay, HOTEL_BED.pay + 1.8),
    caption: t >= HOTEL_BED.yeehaw && t < HOTEL_BED.yeehaw + 1.8 ? 'YEEHA!'
      : t >= HOTEL_BED.pay && t < HOTEL_BED.pay + 2.8 ? 'Du wirfst der Dame ein paar Geldscheine aufs Bett.'
      : '',
  };
}

/** All cues that crossed between two clock samples (edge triggered). */
export function hotelBedCues(previous: number, time: number): HotelBedCue[] {
  if (!Number.isFinite(previous) || !Number.isFinite(time) || time <= previous) return [];
  return CUES.filter(entry => previous < entry.at && time >= entry.at).map(entry => entry.cue);
}
