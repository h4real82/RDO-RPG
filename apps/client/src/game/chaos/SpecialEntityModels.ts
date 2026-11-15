import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  Vector3
} from 'three';

/**
 * Procedural PBR 3D Models for RDO-RPG Chaos Ecosystem (V5.0)
 * Generates robust Three.js models with guaranteed rendering, full PBR materials,
 * bone/socket attachments, and visual states.
 */
export class SpecialEntityModels {
  /**
   * 1. Gizmo (Cute Mogwai NPC)
   * Soft bi-color fur (warm brown & cream-white), oversized bat ears, glass eyes
   */
  public static createGizmo(): Group {
    const root = new Group();
    root.name = 'gizmo_root';

    // Materials
    const furBrown = new MeshStandardMaterial({ color: 0x7a431d, roughness: 0.85 });
    const furCream = new MeshStandardMaterial({ color: 0xf5eedb, roughness: 0.8 });
    const earSkin = new MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.65 });
    const eyeMat = new MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.1, metalness: 0.1 });
    const highlightMat = new MeshBasicMaterial({ color: 0xffffff });
    const noseMat = new MeshStandardMaterial({ color: 0x2e1a12, roughness: 0.5 });

    // Torso (stout oval)
    const torsoGeom = new SphereGeometry(0.32, 16, 12);
    torsoGeom.scale(1.0, 1.25, 0.9);
    const torso = new Mesh(torsoGeom, furBrown);
    torso.position.set(0, 0.45, 0);
    root.add(torso);

    // Cream belly patch
    const bellyGeom = new SphereGeometry(0.24, 16, 12);
    bellyGeom.scale(0.9, 1.1, 0.4);
    const belly = new Mesh(bellyGeom, furCream);
    belly.position.set(0, 0.42, 0.22);
    root.add(belly);

    // Head
    const headGeom = new SphereGeometry(0.34, 16, 14);
    headGeom.scale(1.2, 1.0, 1.05);
    const head = new Mesh(headGeom, furBrown);
    head.position.set(0, 0.82, 0.05);
    head.name = 'gizmo_head';
    root.add(head);

    // Face patch (cream)
    const faceGeom = new SphereGeometry(0.22, 16, 12);
    faceGeom.scale(1.1, 0.8, 0.4);
    const face = new Mesh(faceGeom, furCream);
    face.position.set(0, 0.78, 0.32);
    root.add(face);

    // Snout & cute nose
    const noseGeom = new SphereGeometry(0.045, 8, 8);
    const nose = new Mesh(noseGeom, noseMat);
    nose.position.set(0, 0.82, 0.45);
    root.add(nose);

    // Big dark eyes
    for (const side of [-1, 1]) {
      const eyeGeom = new SphereGeometry(0.075, 12, 12);
      const eye = new Mesh(eyeGeom, eyeMat);
      eye.position.set(side * 0.15, 0.87, 0.36);
      root.add(eye);

      // Specular eye highlight
      const hlGeom = new SphereGeometry(0.02, 6, 6);
      const hl = new Mesh(hlGeom, highlightMat);
      hl.position.set(side * 0.14 + 0.02, 0.89, 0.43);
      root.add(hl);
    }

    // Oversized Mogwai Ears
    for (const side of [-1, 1]) {
      const earGroup = new Group();
      earGroup.name = `gizmo_ear_${side < 0 ? 'l' : 'r'}`;
      earGroup.position.set(side * 0.35, 0.88, 0);
      earGroup.rotation.z = side * -0.45;
      earGroup.rotation.y = side * 0.25;

      // Outer fur
      const outerEarGeom = new ConeGeometry(0.22, 0.55, 12);
      outerEarGeom.scale(1.0, 1.0, 0.2);
      const outerEar = new Mesh(outerEarGeom, furBrown);
      outerEar.position.set(side * 0.18, 0.16, -0.02);
      earGroup.add(outerEar);

      // Inner pink skin
      const innerEarGeom = new ConeGeometry(0.18, 0.48, 12);
      innerEarGeom.scale(0.9, 0.9, 0.1);
      const innerEar = new Mesh(innerEarGeom, earSkin);
      innerEar.position.set(side * 0.17, 0.15, 0.02);
      earGroup.add(innerEar);

      root.add(earGroup);
    }

    // Four stubby furry legs & paws
    const legGeom = new CylinderGeometry(0.08, 0.1, 0.25, 8);
    for (const [x, z] of [
      [-0.18, 0.15],
      [0.18, 0.15],
      [-0.2, -0.15],
      [0.2, -0.15]
    ]) {
      const leg = new Mesh(legGeom, furBrown);
      leg.position.set(x, 0.125, z);
      root.add(leg);

      const pawGeom = new SphereGeometry(0.09, 8, 8);
      pawGeom.scale(1.0, 0.6, 1.3);
      const paw = new Mesh(pawGeom, furCream);
      paw.position.set(x, 0.05, z + 0.06);
      root.add(paw);
    }

    root.userData = {
      type: 'gizmo',
      height: 0.95,
      setComatose: (comatose: boolean) => {
        if (comatose) {
          root.rotation.z = Math.PI / 2;
          root.position.y = 0.25;
        } else {
          root.rotation.z = 0;
          root.position.y = 0;
        }
      }
    };

    return root;
  }

  /**
   * 2. Gremlin (Chaos Monster)
   * Olive-green scaly hide, jagged dorsal ridge, wide maw with fangs, claws, dynamite socket
   */
  public static createGremlin(): Group {
    const root = new Group();
    root.name = 'gremlin_root';

    // Materials
    const skinGreen = new MeshStandardMaterial({ color: 0x3d5a2d, roughness: 0.75 });
    const underbelly = new MeshStandardMaterial({ color: 0x567341, roughness: 0.7 });
    const spineMat = new MeshStandardMaterial({ color: 0x223617, roughness: 0.9 });
    const eyeMat = new MeshStandardMaterial({ color: 0xffe600, emissive: 0x775500, roughness: 0.2 });
    const fangsMat = new MeshStandardMaterial({ color: 0xfffae0, roughness: 0.3 });
    const dynamiteMat = new MeshStandardMaterial({ color: 0x991b1b, roughness: 0.5 });
    const fuseMat = new MeshStandardMaterial({ color: 0x475569, roughness: 0.8 });
    const sparkMat = new MeshBasicMaterial({ color: 0xf59e0b });

    // Torso (agile, hunched)
    const torsoGeom = new CylinderGeometry(0.24, 0.2, 0.65, 10);
    const torso = new Mesh(torsoGeom, skinGreen);
    torso.position.set(0, 0.55, -0.05);
    torso.rotation.x = 0.25; // hunched forward
    root.add(torso);

    // Lighter belly
    const bellyGeom = new SphereGeometry(0.22, 10, 8);
    bellyGeom.scale(0.8, 1.2, 0.3);
    const belly = new Mesh(bellyGeom, underbelly);
    belly.position.set(0, 0.52, 0.14);
    belly.rotation.x = 0.25;
    root.add(belly);

    // Dorsal Spines down back
    for (let i = 0; i < 5; i++) {
      const spineGeom = new ConeGeometry(0.04, 0.16, 4);
      const spine = new Mesh(spineGeom, spineMat);
      spine.position.set(0, 0.75 - i * 0.11, -0.2 - i * 0.02);
      spine.rotation.x = -0.7;
      root.add(spine);
    }

    // Head (wide, predatory reptilian)
    const headGeom = new SphereGeometry(0.3, 12, 10);
    headGeom.scale(1.3, 0.85, 1.2);
    const head = new Mesh(headGeom, skinGreen);
    head.position.set(0, 0.92, 0.12);
    head.name = 'gremlin_head';
    root.add(head);

    // Menacing wide jaw with needle fangs
    const lowerJawGeom = new BoxGeometry(0.32, 0.08, 0.35);
    const lowerJaw = new Mesh(lowerJawGeom, skinGreen);
    lowerJaw.position.set(0, 0.78, 0.24);
    root.add(lowerJaw);

    // Fangs (upper and lower rows)
    for (let i = -3; i <= 3; i++) {
      const fangGeom = new ConeGeometry(0.02, 0.07, 4);
      const upperFang = new Mesh(fangGeom, fangsMat);
      upperFang.position.set(i * 0.045, 0.83, 0.38 - Math.abs(i) * 0.02);
      upperFang.rotation.x = Math.PI;
      root.add(upperFang);

      const lowerFang = new Mesh(fangGeom, fangsMat);
      lowerFang.position.set(i * 0.045, 0.82, 0.38 - Math.abs(i) * 0.02);
      root.add(lowerFang);
    }

    // Glowing Sulfur Eyes
    for (const side of [-1, 1]) {
      const eyeGeom = new SphereGeometry(0.07, 8, 8);
      const eye = new Mesh(eyeGeom, eyeMat);
      eye.position.set(side * 0.22, 0.96, 0.28);
      root.add(eye);
    }

    // Pointed Spiked Ears
    for (const side of [-1, 1]) {
      const earGeom = new ConeGeometry(0.12, 0.45, 6);
      earGeom.scale(1.0, 1.0, 0.2);
      const ear = new Mesh(earGeom, skinGreen);
      ear.position.set(side * 0.45, 0.98, 0);
      ear.rotation.z = side * -1.1;
      ear.rotation.y = side * -0.3;
      root.add(ear);
    }

    // Long Clawed Arms
    for (const side of [-1, 1]) {
      const armGeom = new CylinderGeometry(0.06, 0.05, 0.45, 8);
      const arm = new Mesh(armGeom, skinGreen);
      arm.position.set(side * 0.34, 0.58, 0.05);
      arm.rotation.z = side * -0.4;
      arm.rotation.x = 0.5;
      root.add(arm);

      // Claw hand
      const handGeom = new BoxGeometry(0.1, 0.04, 0.14);
      const hand = new Mesh(handGeom, spineMat);
      hand.position.set(side * 0.42, 0.4, 0.22);
      root.add(hand);
    }

    // Right Hand Socket: Dynamite Stick
    const socketHandR = new Group();
    socketHandR.name = 'Socket_Hand_R';
    socketHandR.position.set(0.42, 0.4, 0.24);

    const stickGeom = new CylinderGeometry(0.04, 0.04, 0.32, 8);
    const stick = new Mesh(stickGeom, dynamiteMat);
    stick.rotation.z = 0.5;
    socketHandR.add(stick);

    const fuseGeom = new CylinderGeometry(0.008, 0.008, 0.1, 6);
    const fuse = new Mesh(fuseGeom, fuseMat);
    fuse.position.set(0.06, 0.18, 0);
    socketHandR.add(fuse);

    const sparkGeom = new SphereGeometry(0.02, 6, 6);
    const spark = new Mesh(sparkGeom, sparkMat);
    spark.position.set(0.06, 0.23, 0);
    socketHandR.add(spark);

    root.add(socketHandR);

    // Legs & Talons
    for (const side of [-1, 1]) {
      const thighGeom = new CylinderGeometry(0.09, 0.07, 0.35, 8);
      const thigh = new Mesh(thighGeom, skinGreen);
      thigh.position.set(side * 0.18, 0.32, -0.08);
      thigh.rotation.x = -0.4;
      root.add(thigh);

      const shinGeom = new CylinderGeometry(0.06, 0.05, 0.32, 8);
      const shin = new Mesh(shinGeom, skinGreen);
      shin.position.set(side * 0.18, 0.15, 0.05);
      shin.rotation.x = 0.4;
      root.add(shin);

      const footGeom = new BoxGeometry(0.12, 0.04, 0.22);
      const foot = new Mesh(footGeom, spineMat);
      foot.position.set(side * 0.18, 0.02, 0.1);
      root.add(foot);
    }

    root.userData = {
      type: 'gremlin',
      height: 1.15,
      speed: 9.5
    };

    return root;
  }

  /**
   * 3. Gordon Shumway (ALF)
   * Coarse brown fur, curved ridged snout, stout belly, cat hunter
   */
  public static createAlf(): Group {
    const root = new Group();
    root.name = 'alf_root';

    // Materials
    const furAlf = new MeshStandardMaterial({ color: 0x7c411d, roughness: 0.9 });
    const snoutMat = new MeshStandardMaterial({ color: 0x5c2f15, roughness: 0.75 });
    const eyeMat = new MeshStandardMaterial({ color: 0x111111, roughness: 0.1 });
    const hairMat = new MeshStandardMaterial({ color: 0x9a5628, roughness: 0.95 });

    // Round belly torso
    const torsoGeom = new SphereGeometry(0.42, 14, 12);
    torsoGeom.scale(1.05, 1.25, 1.1);
    const torso = new Mesh(torsoGeom, furAlf);
    torso.position.set(0, 0.58, 0);
    root.add(torso);

    // Head
    const headGeom = new SphereGeometry(0.36, 14, 12);
    headGeom.scale(1.0, 1.15, 1.0);
    const head = new Mesh(headGeom, furAlf);
    head.position.set(0, 1.15, 0.05);
    root.add(head);

    // Signature curved snout with horizontal ridges
    const snoutGroup = new Group();
    snoutGroup.position.set(0, 1.1, 0.32);

    const mainSnoutGeom = new CylinderGeometry(0.12, 0.18, 0.35, 10);
    mainSnoutGeom.scale(1.2, 0.9, 1.3);
    const mainSnout = new Mesh(mainSnoutGeom, snoutMat);
    mainSnout.rotation.x = Math.PI / 2.2;
    snoutGroup.add(mainSnout);

    // Snout ridges
    for (let i = 0; i < 4; i++) {
      const ridgeGeom = new CylinderGeometry(0.13 - i * 0.015, 0.13 - i * 0.015, 0.035, 10);
      const ridge = new Mesh(ridgeGeom, furAlf);
      ridge.position.set(0, 0.08 - i * 0.04, i * 0.08);
      ridge.rotation.x = Math.PI / 2.2;
      snoutGroup.add(ridge);
    }
    root.add(snoutGroup);

    // Eyes
    for (const side of [-1, 1]) {
      const eyeGeom = new SphereGeometry(0.05, 8, 8);
      const eye = new Mesh(eyeGeom, eyeMat);
      eye.position.set(side * 0.14, 1.26, 0.28);
      root.add(eye);
    }

    // Hair tuft on head
    const hairGeom = new ConeGeometry(0.12, 0.25, 8);
    const hair = new Mesh(hairGeom, hairMat);
    hair.position.set(0, 1.55, 0.02);
    hair.rotation.x = -0.3;
    root.add(hair);

    // Arms
    for (const side of [-1, 1]) {
      const armGeom = new CylinderGeometry(0.11, 0.09, 0.45, 8);
      const arm = new Mesh(armGeom, furAlf);
      arm.position.set(side * 0.45, 0.72, 0.05);
      arm.rotation.z = side * -0.3;
      root.add(arm);
    }

    // Stubby legs
    for (const side of [-1, 1]) {
      const legGeom = new CylinderGeometry(0.13, 0.12, 0.35, 8);
      const leg = new Mesh(legGeom, furAlf);
      leg.position.set(side * 0.22, 0.18, 0);
      root.add(leg);

      const footGeom = new BoxGeometry(0.18, 0.08, 0.28);
      const foot = new Mesh(footGeom, snoutMat);
      foot.position.set(side * 0.22, 0.04, 0.06);
      root.add(foot);
    }

    root.userData = {
      type: 'alf',
      height: 1.58,
      speed: 6.8
    };

    return root;
  }

  /**
   * 4. "Fuck You Care Bear"
   * Pastel plush bear with illuminated glowing neon-green middle finger chest emblem and beam
   */
  public static createCareBear(): Group {
    const root = new Group();
    root.name = 'care_bear_root';

    // Pastel turquoise/cyan plush
    const plushMat = new MeshStandardMaterial({ color: 0x5eead4, roughness: 0.85 });
    const whitePatch = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const neonGreen = new MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x16a34a,
      emissiveIntensity: 1.8,
      roughness: 0.2
    });
    const noseMat = new MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.4 });
    const eyeMat = new MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1 });

    // Round plush body
    const torsoGeom = new SphereGeometry(0.48, 16, 14);
    torsoGeom.scale(1.0, 1.15, 0.95);
    const torso = new Mesh(torsoGeom, plushMat);
    torso.position.set(0, 0.62, 0);
    root.add(torso);

    // Belly white patch
    const bellyGeom = new SphereGeometry(0.32, 16, 12);
    bellyGeom.scale(0.95, 1.05, 0.2);
    const belly = new Mesh(bellyGeom, whitePatch);
    belly.position.set(0, 0.6, 0.38);
    root.add(belly);

    // Neon Middle Finger Emblem on Chest
    const palmGeom = new BoxGeometry(0.12, 0.1, 0.03);
    const palm = new Mesh(palmGeom, neonGreen);
    palm.position.set(0, 0.58, 0.46);
    root.add(palm);

    // Middle finger (extended)
    const midFingerGeom = new BoxGeometry(0.04, 0.16, 0.03);
    const midFinger = new Mesh(midFingerGeom, neonGreen);
    midFinger.position.set(0, 0.69, 0.46);
    root.add(midFinger);

    // Curled side fingers
    for (const side of [-0.05, 0.05]) {
      const curlGeom = new BoxGeometry(0.035, 0.06, 0.035);
      const curl = new Mesh(curlGeom, neonGreen);
      curl.position.set(side, 0.61, 0.46);
      root.add(curl);
    }

    // Plush Head & Round Ears
    const headGeom = new SphereGeometry(0.38, 16, 14);
    const head = new Mesh(headGeom, plushMat);
    head.position.set(0, 1.25, 0.05);
    root.add(head);

    for (const side of [-1, 1]) {
      const earGeom = new SphereGeometry(0.13, 10, 10);
      const ear = new Mesh(earGeom, plushMat);
      ear.position.set(side * 0.32, 1.55, 0);
      root.add(ear);

      const innerGeom = new SphereGeometry(0.08, 8, 8);
      const inner = new Mesh(innerGeom, whitePatch);
      inner.position.set(side * 0.32, 1.55, 0.05);
      root.add(inner);
    }

    // Heart nose & eyes
    const noseGeom = new ConeGeometry(0.04, 0.06, 6);
    const nose = new Mesh(noseGeom, noseMat);
    nose.position.set(0, 1.22, 0.42);
    nose.rotation.x = Math.PI;
    root.add(nose);

    for (const side of [-1, 1]) {
      const eyeGeom = new SphereGeometry(0.05, 8, 8);
      const eye = new Mesh(eyeGeom, eyeMat);
      eye.position.set(side * 0.14, 1.32, 0.36);
      root.add(eye);
    }

    // Legs & Arms
    for (const side of [-1, 1]) {
      const armGeom = new CylinderGeometry(0.11, 0.09, 0.38, 8);
      const arm = new Mesh(armGeom, plushMat);
      arm.position.set(side * 0.45, 0.72, 0.08);
      arm.rotation.z = side * -0.5;
      root.add(arm);

      const legGeom = new CylinderGeometry(0.13, 0.11, 0.32, 8);
      const leg = new Mesh(legGeom, plushMat);
      leg.position.set(side * 0.22, 0.18, 0);
      root.add(leg);
    }

    // Volumetric Neon Middle-Finger Beam Cone
    const beamGeom = new ConeGeometry(2.4, 14.0, 16, 1, true);
    beamGeom.translate(0, -7.0, 0);
    beamGeom.rotateX(Math.PI / 2);

    const beamMat = new MeshBasicMaterial({
      color: 0x22c55e,
      transparent: true,
      opacity: 0.35,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false
    });

    const beamMesh = new Mesh(beamGeom, beamMat);
    beamMesh.position.set(0, 0.65, 0.45);
    beamMesh.name = 'middle_finger_beam';
    root.add(beamMesh);

    root.userData = {
      type: 'care_bear',
      height: 1.6,
      beam: beamMesh
    };

    return root;
  }

  /**
   * 5. GSG9 Tactical Operative
   * Modern tactical lawman with ballistic helmet, visor, Kevlar vest, MP5, and optional tactical shield
   */
  public static createGSG9Operative(role: 'shield_pointman' | 'assault_mp5' | 'support_flanker' = 'assault_mp5'): Group {
    const root = new Group();
    root.name = `gsg9_operative_${role}`;

    // Tactical Materials
    const uniformMat = new MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }); // Charcoal / Dark Navy
    const vestMat = new MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }); // Black Kevlar
    const helmetMat = new MeshStandardMaterial({ color: 0x020617, roughness: 0.4 });
    const visorMat = new MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      roughness: 0.1,
      metalness: 0.2
    });
    const patchMat = new MeshBasicMaterial({ color: 0xfacc15 }); // Gold POLIZEI badge
    const weaponMat = new MeshStandardMaterial({ color: 0x09090b, roughness: 0.3, metalness: 0.8 });
    const shieldGlassMat = new MeshStandardMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.5,
      roughness: 0.1
    });

    // Boots
    for (const side of [-1, 1]) {
      const bootGeom = new BoxGeometry(0.16, 0.18, 0.32);
      const boot = new Mesh(bootGeom, helmetMat);
      boot.position.set(side * 0.18, 0.09, 0.04);
      root.add(boot);

      const legGeom = new CylinderGeometry(0.11, 0.09, 0.75, 8);
      const leg = new Mesh(legGeom, uniformMat);
      leg.position.set(side * 0.18, 0.5, 0);
      root.add(leg);
    }

    // Torso with Kevlar Tactical Vest
    const torsoGeom = new BoxGeometry(0.52, 0.65, 0.34);
    const torso = new Mesh(torsoGeom, vestMat);
    torso.position.set(0, 1.15, 0);
    root.add(torso);

    // Front/Back POLIZEI Patch
    const patchGeom = new PlaneGeometry(0.24, 0.08);
    const patch = new Mesh(patchGeom, patchMat);
    patch.position.set(0, 1.25, 0.18);
    root.add(patch);

    // Arms
    for (const side of [-1, 1]) {
      const armGeom = new CylinderGeometry(0.09, 0.08, 0.62, 8);
      const arm = new Mesh(armGeom, uniformMat);
      arm.position.set(side * 0.34, 1.15, role === 'shield_pointman' && side < 0 ? 0.15 : 0.08);
      arm.rotation.x = 0.45;
      root.add(arm);
    }

    // Head & Ballistic Visor Helmet
    const headGeom = new SphereGeometry(0.18, 12, 10);
    const head = new Mesh(headGeom, uniformMat);
    head.position.set(0, 1.62, 0);
    root.add(head);

    const helmetGeom = new SphereGeometry(0.22, 12, 10);
    helmetGeom.scale(1.05, 1.0, 1.15);
    const helmet = new Mesh(helmetGeom, helmetMat);
    helmet.position.set(0, 1.68, -0.02);
    root.add(helmet);

    // Transparent Visor Shield
    const visorGeom = new CylinderGeometry(0.21, 0.21, 0.14, 12, 1, true, -Math.PI / 3, (2 * Math.PI) / 3);
    const visor = new Mesh(visorGeom, visorMat);
    visor.position.set(0, 1.62, 0.08);
    root.add(visor);

    // Weapon / Tactical Equipment
    if (role === 'shield_pointman') {
      // Ballistic Riot Shield
      const shieldGroup = new Group();
      shieldGroup.position.set(-0.25, 1.0, 0.45);

      const shieldGeom = new BoxGeometry(0.65, 1.35, 0.04);
      const shield = new Mesh(shieldGeom, helmetMat);
      shieldGroup.add(shield);

      const windowGeom = new BoxGeometry(0.38, 0.16, 0.05);
      const glass = new Mesh(windowGeom, shieldGlassMat);
      glass.position.set(0, 0.38, 0);
      shieldGroup.add(glass);

      root.add(shieldGroup);
    }

    // MP5 Submachine Gun in Right Hand
    const mp5Group = new Group();
    mp5Group.position.set(0.24, 1.05, 0.38);
    mp5Group.rotation.y = -0.15;

    const receiverGeom = new BoxGeometry(0.06, 0.12, 0.42);
    const receiver = new Mesh(receiverGeom, weaponMat);
    mp5Group.add(receiver);

    const barrelGeom = new CylinderGeometry(0.02, 0.02, 0.24, 8);
    barrelGeom.rotateX(Math.PI / 2);
    const barrel = new Mesh(barrelGeom, weaponMat);
    barrel.position.set(0, 0.02, 0.28);
    mp5Group.add(barrel);

    const magGeom = new BoxGeometry(0.035, 0.22, 0.08);
    const mag = new Mesh(magGeom, weaponMat);
    mag.position.set(0, -0.12, 0.08);
    mag.rotation.x = -0.2;
    mp5Group.add(mag);

    // Tactical Flashlight Cone
    const flashConeGeom = new ConeGeometry(0.9, 5.0, 12, 1, true);
    flashConeGeom.translate(0, -2.5, 0);
    flashConeGeom.rotateX(Math.PI / 2);
    const flashConeMat = new MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.25,
      blending: AdditiveBlending,
      side: DoubleSide,
      depthWrite: false
    });
    const flashCone = new Mesh(flashConeGeom, flashConeMat);
    flashCone.position.set(0, 0.02, 0.4);
    mp5Group.add(flashCone);

    root.add(mp5Group);

    root.userData = {
      type: 'gsg9_operative',
      role,
      height: 1.82,
      hp: 150
    };

    return root;
  }

  /**
   * 6. Destructible Horse Water Trough & Fence
   */
  public static createWaterTrough(): Group {
    const root = new Group();
    root.name = 'horse_water_trough';

    const woodMat = new MeshStandardMaterial({ color: 0x4a3525, roughness: 0.9 });
    const waterMat = new MeshStandardMaterial({
      color: 0x225566,
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.82
    });

    // Outer wooden trough box
    const troughGeom = new BoxGeometry(1.6, 0.65, 0.85);
    const trough = new Mesh(troughGeom, woodMat);
    trough.position.set(0, 0.325, 0);
    root.add(trough);

    // Water surface
    const waterGeom = new PlaneGeometry(1.48, 0.74);
    waterGeom.rotateX(-Math.PI / 2);
    const water = new Mesh(waterGeom, waterMat);
    water.position.set(0, 0.58, 0);
    root.add(water);

    // Wooden Fence Section behind the trough
    const fenceGroup = new Group();
    fenceGroup.name = 'fence_behind_trough';
    const postGeom = new CylinderGeometry(0.08, 0.08, 1.4, 8);
    for (const x of [-0.9, 0, 0.9]) {
      const post = new Mesh(postGeom, woodMat);
      post.position.set(x, 0.7, -0.65);
      fenceGroup.add(post);
    }
    const railGeom = new BoxGeometry(2.0, 0.1, 0.06);
    for (const y of [0.55, 1.05]) {
      const rail = new Mesh(railGeom, woodMat);
      rail.position.set(0, y, -0.65);
      fenceGroup.add(rail);
    }
    root.add(fenceGroup);

    return root;
  }
}
