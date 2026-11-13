// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { BarAnimationController } from './BarAnimationController';

describe('BarAnimationController (H4R-134)', () => {
  describe('getServingConfig', () => {
    it('returns beer bottle serving without glass for beers', () => {
      const luebzer = BarAnimationController.getServingConfig('luebzer-pils');
      expect(luebzer.servingType).toBe('beer_bottle');
      expect(luebzer.bottleThumb).toContain('bottle_luebzer.png');
      expect(luebzer.bottleModel).toContain('bottle_luebzer.glb');
      expect(luebzer.soundCue).toContain('PLOPP');

      const heineken = BarAnimationController.getServingConfig('heineken-export');
      expect(heineken.servingType).toBe('beer_bottle');
      expect(heineken.bottleThumb).toContain('bottle_heineken.png');

      const wikueler = BarAnimationController.getServingConfig('wikueler-pils');
      expect(wikueler.servingType).toBe('beer_bottle');
      expect(wikueler.bottleThumb).toContain('bottle_wikueler.png');

      const paulaner = BarAnimationController.getServingConfig('paulaner-weissbier');
      expect(paulaner.servingType).toBe('beer_bottle');
      expect(paulaner.bottleThumb).toContain('bottle_paulaner.png');
    });

    it('returns whiskey tumbler and ice for Jack Daniels & Jim Beam', () => {
      const jack = BarAnimationController.getServingConfig('jack-daniels');
      expect(jack.servingType).toBe('whiskey_tumbler');
      expect(jack.bottleThumb).toContain('bottle_jack_daniels.png');
      expect(jack.glassThumb).toContain('glass_whiskey_tumbler.png');
      expect(jack.glassModel).toContain('glass_whiskey_tumbler.glb');
      expect(jack.soundCue).toContain('KLIRR-GLUCK');

      const beam = BarAnimationController.getServingConfig('jim-beam');
      expect(beam.servingType).toBe('whiskey_tumbler');
      expect(beam.bottleThumb).toContain('bottle_jim_beam.png');
      expect(beam.glassThumb).toContain('glass_whiskey_tumbler.png');
    });

    it('returns flaming goblet ritual for Absinth', () => {
      const absinth = BarAnimationController.getServingConfig('absinth-fee-verte');
      expect(absinth.servingType).toBe('flaming_absinth');
      expect(absinth.bottleThumb).toContain('bottle_absinth.png');
      expect(absinth.glassThumb).toContain('glass_absinth_flame.png');
      expect(absinth.soundCue).toContain('RATSCH-FWOOSH');
      expect(absinth.barkeeperNarration).toContain('Flamme');
    });

    it('requires safety goggles, gloves and hazard canister for Bleichmittel', () => {
      const bleach = BarAnimationController.getServingConfig('bleichmittel');
      expect(bleach.servingType).toBe('toxic_bleach');
      expect(bleach.bottleThumb).toContain('canister_bleach.png');
      expect(bleach.gearThumb).toContain('bartender_safety_gear.png');
      expect(bleach.barkeeperNarration).toContain('Schutzbrille');
      expect(bleach.barkeeperNarration).toContain('Gummihandschuhe');
    });

    it('returns shot glass for shots and schnaps', () => {
      const schnaps = BarAnimationController.getServingConfig('williams-christ');
      expect(schnaps.servingType).toBe('shot_glass');
      expect(schnaps.glassThumb).toContain('glass_shot_kurze.png');

      const mezcal = BarAnimationController.getServingConfig('meskal-wurm');
      expect(mezcal.servingType).toBe('shot_glass');
      expect(mezcal.bottleThumb).toContain('bottle_mezcal.png');
      expect(mezcal.barkeeperNarration).toContain('Maguey-Raupe');
    });
  });

  describe('calculateDrunkClumsiness', () => {
    it('calculates 0 sway and steady for sober outlaw (< 25%)', () => {
      const res = BarAnimationController.calculateDrunkClumsiness(10);
      expect(res.promille).toBe('0.35 ‰');
      expect(res.swayPx).toBe(0);
      expect(res.actionModifier).toBe('steady');
    });

    it('calculates light wobble for 25-49% intoxication', () => {
      const res = BarAnimationController.calculateDrunkClumsiness(35);
      expect(res.promille).toBe('1.23 ‰');
      expect(res.swayPx).toBe(4);
      expect(res.actionModifier).toBe('wobbly');
    });

    it('calculates clumsy stumble for 50-74% intoxication', () => {
      const res = BarAnimationController.calculateDrunkClumsiness(60);
      expect(res.promille).toBe('2.10 ‰');
      expect(res.swayPx).toBe(10);
      expect(res.stumbleChance).toBe(45);
      expect(res.actionModifier).toBe('clumsy');
    });

    it('calculates heavy sway and blackout risk for >= 75% intoxication', () => {
      const res = BarAnimationController.calculateDrunkClumsiness(90);
      expect(res.promille).toBe('3.15 ‰');
      expect(res.swayPx).toBe(18);
      expect(res.stumbleChance).toBe(75);
      expect(res.actionModifier).toBe('blackout');
    });
  });

  describe('getWettsaufenDrinkAssets', () => {
    it('provides valid asset paths for all Wettsaufen drink keys', () => {
      const beer = BarAnimationController.getWettsaufenDrinkAssets('beer');
      expect(beer.thumb).toContain('bottle_luebzer.png');
      expect(beer.model).toContain('bottle_luebzer.glb');

      const whiskey = BarAnimationController.getWettsaufenDrinkAssets('whiskey');
      expect(whiskey.thumb).toContain('bottle_jack_daniels.png');
      expect(whiskey.vesselThumb).toContain('glass_whiskey_tumbler.png');

      const moonshine = BarAnimationController.getWettsaufenDrinkAssets('moonshine');
      expect(moonshine.thumb).toContain('bottle_schnaps.png');
      expect(moonshine.vesselThumb).toContain('glass_shot_kurze.png');

      const mezcal = BarAnimationController.getWettsaufenDrinkAssets('mezcal');
      expect(mezcal.thumb).toContain('bottle_mezcal.png');
      expect(mezcal.vesselThumb).toContain('glass_shot_kurze.png');
    });
  });

  it('selects serving films by the configured bottle model', () => {
    expect(BarAnimationController.getServingVideoUrl('jack-daniels')).toBe(
      '/runtime/valentine/verified-scene/interiors/smithfields-saloon/drink-cinematics/bottle_jack_daniels.mp4'
    );
    expect(BarAnimationController.getServingVideoUrl('paulaner-hefe-bier')).toBe(
      BarAnimationController.getServingVideoUrl('paulaner-weissbier')
    );
  });
});
