import { describe, expect, it } from 'vitest';
import {
  HOTEL_BED, HOTEL_BED_ACT_SECONDS, hotelBedBeat, hotelBedCues, hotelBedRamp,
} from './HotelBedTimeline';

describe('hotel bed choreography timeline', () => {
  it('runs the act for ten to fifteen seconds', () => {
    expect(HOTEL_BED_ACT_SECONDS).toBeGreaterThanOrEqual(10);
    expect(HOTEL_BED_ACT_SECONDS).toBeLessThanOrEqual(15);
  });

  it('keeps the privacy mosaic over the bed for the whole act', () => {
    expect(hotelBedBeat(0).filter).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.filterOn + 1).filter).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.mount).filter).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.act).filter).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.yeehaw).filter).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.filterOff + 1).filter).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.done).filter).toBe(0);
  });

  it('undresses the cowboy before the jump and dresses him again after', () => {
    expect(hotelBedBeat(HOTEL_BED.pantsOff - .2).barePlayer).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.mount).barePlayer).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.act).barePlayer).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.pantsOn + .5).barePlayer).toBe(0);
  });

  it('undresses the lady before the act and keeps her covered again afterwards', () => {
    expect(hotelBedBeat(HOTEL_BED.skirtOff - .2).bareGuest).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.act).bareGuest).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.yeehaw).bareGuest).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.done).bareGuest).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.done).guestOpen).toBe(0);
  });

  it('jumps onto the mattress, thrusts rhythmically and climbs out again', () => {
    expect(hotelBedBeat(0).onBed).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.mount + .8).onBed).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.dismount + .9).onBed).toBe(0);
    const pulses = [0, .25, .5, .75].map(offset => hotelBedBeat(HOTEL_BED.act + offset).rhythm);
    expect(Math.max(...pulses)).toBeGreaterThan(.9);
    expect(Math.min(...pulses)).toBeLessThan(.1);
    expect(hotelBedBeat(HOTEL_BED.dismount).rhythm).toBe(0);
  });

  it('splits the act into missionary and doggy positions', () => {
    expect(hotelBedBeat(HOTEL_BED.act + 1).missionary).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.act + 1).doggy).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.flip + 1).missionary).toBeGreaterThan(0);
    expect(hotelBedBeat(HOTEL_BED.flip + 1).doggy).toBeGreaterThan(0);
    expect(hotelBedBeat(HOTEL_BED.yeehaw - .1).doggy).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.yeehaw - .1).hard).toBe(1);
  });

  it('shows the shout caption only around the YEEHA cue', () => {
    expect(hotelBedBeat(HOTEL_BED.yeehaw - .1).caption).toBe('');
    expect(hotelBedBeat(HOTEL_BED.yeehaw + .2).caption).toBe('YEEHA!');
    expect(hotelBedBeat(HOTEL_BED.yeehaw + 2).caption).toBe('');
  });

  it('throws the money only after the mosaic is gone', () => {
    expect(hotelBedBeat(HOTEL_BED.pay - .1).money).toBe(0);
    expect(hotelBedBeat(HOTEL_BED.pay + .1).money).toBeGreaterThan(0);
    expect(hotelBedBeat(HOTEL_BED.pay + 2).money).toBe(1);
    expect(hotelBedBeat(HOTEL_BED.pay).filter).toBe(0);
  });

  it('describes the script order with edge-triggered cues', () => {
    const order: string[] = [];
    let previous = 0;
    for (let time = 0; time <= HOTEL_BED.done + .5; time += .05) {
      for (const cue of hotelBedCues(previous, time)) order.push(cue);
      previous = time;
    }
    expect(order).toEqual([
      'filter-on', 'pants-off', 'skirt-off', 'mount', 'act', 'flip', 'yeehaw',
      'dismount', 'pants-on', 'filter-off', 'pay', 'leave', 'done',
    ]);
    expect(hotelBedCues(10, 10)).toEqual([]);
    expect(hotelBedCues(10, 5)).toEqual([]);
  });

  it('ramps linearly enough to drive smooth blends', () => {
    expect(hotelBedRamp(5, 5, 6)).toBe(0);
    expect(hotelBedRamp(6, 5, 6)).toBe(1);
    expect(hotelBedRamp(5.5, 5, 6)).toBeCloseTo(.5, 5);
    expect(hotelBedRamp(5, 5, 5)).toBe(1);
  });
});
