import type { DrinkType } from '../../minigames/wettsaufen/WettsaufenRules';

export type ServingType =
  | 'beer_bottle'
  | 'whiskey_tumbler'
  | 'shot_glass'
  | 'flaming_absinth'
  | 'toxic_bleach';

export interface ServingConfig {
  servingType: ServingType;
  bottleName: string;
  bottleThumb: string;
  bottleModel: string;
  glassName?: string;
  glassThumb?: string;
  glassModel?: string;
  gearThumb?: string;
  soundCue: string;
  barkeeperNarration: string;
  cowboyNarration: string;
}

export class BarAnimationController {
  /**
   * Resolves serving parameters, 3D model paths and animation narratives for any saloon drink.
   */
  static getServingConfig(drinkId: string): ServingConfig {
    const id = drinkId.toLowerCase();

    // 1. BEER (Flaschen / Kronkorken / Direkt aus der Flasche getrunken)
    if (id.includes('luebzer')) {
      return {
        servingType: 'beer_bottle',
        bottleName: 'Lübzer Pils Flasche',
        bottleThumb: '/assets/drinks/bottle_luebzer.png',
        bottleModel: '/runtime/tripo/drinks/bottle_luebzer.glb',
        soundCue: '🍺 *PLOPP!* Kronkorken springt ab',
        barkeeperNarration: 'Der Barkeeper zieht eine eiskalte Braunglasflasche Lübzer Pils aus dem Eiskasten, setzt den Kapselheber an – *PLOPP!* – und schiebt die schäumende Flasche zielsicher über das glatte Thekenholz zu dir.',
        cowboyNarration: 'Du greifst die kühle Flasche am Hals, legst den Kopf in den Nacken und nimmst drei tiefe, herbe Züge. Das Prickeln löscht jeden Wüstenstaub!'
      };
    }
    if (id.includes('wikueler')) {
      return {
        servingType: 'beer_bottle',
        bottleName: 'Wiküler Pils Flasche',
        bottleThumb: '/assets/drinks/bottle_wikueler.png',
        bottleModel: '/runtime/tripo/drinks/bottle_wikueler.glb',
        soundCue: '🍺 *PLOPP!* Metallischer Kronkorken-Klick',
        barkeeperNarration: 'Ein Handgriff ins Regal: Der Barkeeper hebelt den roten Wiküler-Kronkorken ab und stellt dir die herbe Arbeiter-Halbe mit dampfendem Kältereduzierer vor die Brust.',
        cowboyNarration: 'Flasche an die Lippen, kräftiger Schluck! Ehrlich, kernig und erfrischend läuft das Bier die Kehle hinab.'
      };
    }
    if (id.includes('heineken')) {
      return {
        servingType: 'beer_bottle',
        bottleName: 'Heineken Export Flasche',
        bottleThumb: '/assets/drinks/bottle_heineken.png',
        bottleModel: '/runtime/tripo/drinks/bottle_heineken.glb',
        soundCue: '🍺 *ZISCH-KLACK!* Grüner Flaschendeckel fliegt',
        barkeeperNarration: 'Mit gekonntem Schwung befreit der Barkeeper die grüne Heineken-Flasche von der Halsfolie, öffnet den Verschluss und serviert kontinentale Frische.',
        cowboyNarration: 'Du hebst die grüne Flasche, trinkst genüsslich und wischst dir mit dem Ärmel den feinen Schaum von den Lippen.'
      };
    }
    if (id.includes('paulaner')) {
      return {
        servingType: 'beer_bottle',
        bottleName: 'Paulaner Hefe-Weissbier Flasche',
        bottleThumb: '/assets/drinks/bottle_paulaner.png',
        bottleModel: '/runtime/tripo/drinks/bottle_paulaner.glb',
        soundCue: '🍺 *PLOPP!* Weißbier-Flasche entkorkt',
        barkeeperNarration: 'Der Barkeeper schwenkt die Flasche kurz über Kopf für die feine Hefe, öffnet sie mit sattem Plopp und stellt das bayerische Brauwerk bereit.',
        cowboyNarration: 'Vollmundiger Antrunk direkt aus der Flasche. Hefe, Banane und Gewürznoten spenden neue Lebensgeister.'
      };
    }

    // 2. WHISKEY (Flasche + schwerer Tumbler mit Eiswürfeln)
    if (id.includes('jack-daniels')) {
      return {
        servingType: 'whiskey_tumbler',
        bottleName: 'Jack Daniel’s Old No. 7 Flasche',
        bottleThumb: '/assets/drinks/bottle_jack_daniels.png',
        bottleModel: '/runtime/tripo/drinks/bottle_jack_daniels.glb',
        glassName: 'Schwerer Whiskey-Tumbler mit Eis',
        glassThumb: '/assets/drinks/glass_whiskey_tumbler.png',
        glassModel: '/runtime/tripo/drinks/glass_whiskey_tumbler.glb',
        soundCue: '🥃 *KLIRR-GLUCK!* Eiswürfel & bernsteinfarbener Strahl',
        barkeeperNarration: 'Der Barkeeper lässt zwei massive Eiswürfel in einen schweren Kristallglas-Tumbler fallen, greift die eckige Jack-Daniels-Flasche und schenkt im 45°-Winkel zwei Fingerbreit feinsten Tennessee Whiskey ein.',
        cowboyNarration: 'Du hebst den kühlen Tumbler, schwenkst das Eis im bernsteinfarbenen Bourbon und nimmst einen kräftigen, rauchig-süßen Schluck. Das schwere Glas klackt satt auf den Tresen.'
      };
    }
    if (id.includes('jim-beam')) {
      return {
        servingType: 'whiskey_tumbler',
        bottleName: 'Jim Beam Bourbon Flasche',
        bottleThumb: '/assets/drinks/bottle_jim_beam.png',
        bottleModel: '/runtime/tripo/drinks/bottle_jim_beam.glb',
        glassName: 'Schwerer Whiskey-Tumbler mit Eis',
        glassThumb: '/assets/drinks/glass_whiskey_tumbler.png',
        glassModel: '/runtime/tripo/drinks/glass_whiskey_tumbler.glb',
        soundCue: '🥃 *KLIRR-GLUCK!* Eis & Eichenfass-Bourbon',
        barkeeperNarration: 'Der Barkeeper stellt einen dicken Whiskey-Becher auf die Theke, zieht den Drehverschluss der Jim-Beam-Flasche und gießt einen warm glänzenden Strahl Kentucky Bourbon ein.',
        cowboyNarration: 'Ein feuriger Schluck mit ausgeprägter Vanillenote wärmt deine Brust. Du stellst den leeren Tumbler zufrieden ab.'
      };
    }

    // 3. ABSINTH (Flammendes Ritual)
    if (id.includes('absinth')) {
      return {
        servingType: 'flaming_absinth',
        bottleName: 'Absinthe La Fée Verte Flasche',
        bottleThumb: '/assets/drinks/bottle_absinth.png',
        bottleModel: '/runtime/tripo/drinks/bottle_absinth.glb',
        glassName: 'Absinth-Kelch mit grüner Flamme',
        glassThumb: '/assets/drinks/glass_absinth_flame.png',
        glassModel: '/runtime/tripo/drinks/glass_absinth_flame.glb',
        soundCue: '🔥 *RATSCH-FWOOSH!* Zündholz entflammt smaragdgrüne Flamme',
        barkeeperNarration: 'Mit geheimnisvollem Blick gießt der Barkeeper smaragdgrünen Wermut-Absinth in einen verzierten Glaskelch. Er reißt ein Zündholz an und berührt die Oberfläche: *FWOOSH!* Eine hypnotische bläulich-grüne Flamme lodert auf!',
        cowboyNarration: 'Du pustest die tanzende Flamme mit sanftem Hauch aus und trinkst den noch warmen, hochprozentigen Wermut. Eine Welle inspirierender Hitze durchströmt deine Sinne!'
      };
    }

    // 4. BLEICHMITTEL (Gefahrgut & Sicherheitsausrüstung)
    if (id.includes('bleichmittel')) {
      return {
        servingType: 'toxic_bleach',
        bottleName: 'Baumarkt-Bleichmittel Kanister (5L Gefahrgut)',
        bottleThumb: '/assets/drinks/canister_bleach.png',
        bottleModel: '/runtime/tripo/drinks/canister_bleach.glb',
        glassName: 'Blechbecher / Schnapsglas',
        glassThumb: '/assets/drinks/glass_shot_kurze.png',
        gearThumb: '/assets/drinks/bartender_safety_gear.png',
        soundCue: '⚠️ *ZISCH-BLUBBER!* Ätzendes Gluckern & Warnsirene',
        barkeeperNarration: 'Der Barkeeper weicht mit geweiteten Augen zurück: „Bist du des Teufels?! Das Zeug ätzt Eisen durch!“ Er bückt sich, zieht hastig eine messingbeschlagene Schutzbrille über und streift dicke schwarze Gummihandschuhe an. Mit beiden Händen wuchtet er den rostigen Blechkanister mit Totenkopf-Symbol hoch und gießt vorsichtig zischende, giftig dampfende Lauge ein!',
        cowboyNarration: 'Du nimmst das Glas und kippst die ätzende Brühe hinunter. Deine Augen treten hervor, der Magen brennt wie ein Hochofen, die Welt flimmert neongelb – gereinigt bis auf die Knochen!'
      };
    }

    // 5. SCHNAPS & SHOTS (Williams, Kirsch, Marille, Jägermeister, Meskal, etc.)
    const isMezcal = id.includes('meskal');
    const isJager = id.includes('jaeger');
    return {
      servingType: 'shot_glass',
      bottleName: isMezcal ? 'Oaxacan Mezcal Flasche' : isJager ? 'Jägermeister Flasche' : 'Williams Birnenbrand Flasche',
      bottleThumb: isMezcal ? '/assets/drinks/bottle_mezcal.png' : isJager ? '/assets/drinks/bottle_jaegermeister.png' : '/assets/drinks/bottle_schnaps.png',
      bottleModel: isMezcal ? '/runtime/tripo/drinks/bottle_mezcal.glb' : isJager ? '/runtime/tripo/drinks/bottle_jaegermeister.glb' : '/runtime/tripo/drinks/bottle_schnaps.glb',
      glassName: 'Klassisches Kurzes Schnapsglas',
      glassThumb: '/assets/drinks/glass_shot_kurze.png',
      glassModel: '/runtime/tripo/drinks/glass_shot_kurze.glb',
      soundCue: '🥃 *KLACK!* Schnapsglas auf den Tresen geschlagen',
      barkeeperNarration: isMezcal
        ? 'Der Barkeeper knallt ein dickwandiges Stamperl auf die Theke, entkorkt die Mezcal-Flasche und schenkt ein – die eingelegte Maguey-Raupe landet mit einem leisen Plumps im Glas!'
        : 'Der Barkeeper lässt ein dickwandiges Schnapsglas auf den Tresen klacken, zieht zielsicher die Flasche aus dem Regal und gießt mit raschem Schwung einen eiskalten Shot ein.',
      cowboyNarration: isMezcal
        ? 'Du packst das Glas, wirfst den Kopf zurück und schluckst Mezcal samt Wurm in einem einzigen Zug! Ein feuriger Blitz zuckt durch deinen Körper.'
        : 'Shot gegriffen, Kopf in den Nacken – Ex und hopp! Der feurige Schnaps brennt wohltuend den Hals hinab.'
    };
  }

  static getServingVideoUrl(drinkId: string): string {
    const { bottleModel } = this.getServingConfig(drinkId);
    const filename = bottleModel.slice(bottleModel.lastIndexOf('/') + 1).replace(/\.glb$/, '.mp4');
    return `/runtime/valentine/verified-scene/interiors/smithfields-saloon/drink-cinematics/${filename}`;
  }

  /**
   * Translates intoxication percentage into Promille, clumsiness, and physical sway for Wettsaufen.
   */
  static calculateDrunkClumsiness(intoxicationPct: number): {
    promille: string;
    swayPx: number;
    stumbleChance: number;
    clumsinessLabel: string;
    actionModifier: 'steady' | 'wobbly' | 'clumsy' | 'blackout';
  } {
    const intox = Math.max(0, Math.min(100, intoxicationPct));
    const promilleVal = (intox * 0.035).toFixed(2);
    const promille = `${promilleVal} ‰`;

    if (intox < 25) {
      return {
        promille,
        swayPx: 0,
        stumbleChance: 5,
        clumsinessLabel: 'Nüchtern & Standfest',
        actionModifier: 'steady'
      };
    }
    if (intox < 50) {
      return {
        promille,
        swayPx: 4,
        stumbleChance: 20,
        clumsinessLabel: 'Leicht angetrunken (Hand zittert leicht)',
        actionModifier: 'wobbly'
      };
    }
    if (intox < 75) {
      return {
        promille,
        swayPx: 10,
        stumbleChance: 45,
        clumsinessLabel: 'Deutlich berauscht (Fehlgriff-Gefahr! Fast umgekippt)',
        actionModifier: 'clumsy'
      };
    }
    return {
      promille,
      swayPx: 18,
      stumbleChance: 75,
      clumsinessLabel: 'Schwer betrunken (Torkeln & Lallen vor dem K.O.)',
      actionModifier: 'blackout'
    };
  }

  /**
   * Maps Wettsaufen drink key to 3D model and serving assets.
   */
  static getWettsaufenDrinkAssets(drinkKey: DrinkType): {
    name: string;
    thumb: string;
    model: string;
    vesselThumb: string;
    vesselModel: string;
  } {
    switch (drinkKey) {
      case 'beer':
        return {
          name: 'Kühles Saloon-Pils',
          thumb: '/assets/drinks/bottle_luebzer.png',
          model: '/runtime/tripo/drinks/bottle_luebzer.glb',
          vesselThumb: '/assets/drinks/bottle_luebzer.png',
          vesselModel: '/runtime/tripo/drinks/bottle_luebzer.glb'
        };
      case 'whiskey':
        return {
          name: 'Rye Whiskey',
          thumb: '/assets/drinks/bottle_jack_daniels.png',
          model: '/runtime/tripo/drinks/bottle_jack_daniels.glb',
          vesselThumb: '/assets/drinks/glass_whiskey_tumbler.png',
          vesselModel: '/runtime/tripo/drinks/glass_whiskey_tumbler.glb'
        };
      case 'moonshine':
        return {
          name: 'Schwarzgebrannter Moonshine',
          thumb: '/assets/drinks/bottle_schnaps.png',
          model: '/runtime/tripo/drinks/bottle_schnaps.glb',
          vesselThumb: '/assets/drinks/glass_shot_kurze.png',
          vesselModel: '/runtime/tripo/drinks/glass_shot_kurze.glb'
        };
      case 'mezcal':
        return {
          name: 'Meskal mit Wurm',
          thumb: '/assets/drinks/bottle_mezcal.png',
          model: '/runtime/tripo/drinks/bottle_mezcal.glb',
          vesselThumb: '/assets/drinks/glass_shot_kurze.png',
          vesselModel: '/runtime/tripo/drinks/glass_shot_kurze.glb'
        };
    }
  }
}
