// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { Hud } from './Hud';

it('distinguishes missing terrain from a building obstacle', () => {
  const root = document.createElement('div');
  const hud = new Hud(root);
  const position = { x: 0, y: 0, z: 0 };
  const element = root.querySelector('aside span')!;

  hud.update(position, undefined, undefined, 0, 'terrain');
  expect(element.textContent).toContain('Gelände fehlt in dieser Richtung');
  hud.update(position, undefined, undefined, 0, 'obstacle');
  expect(element.textContent).toContain('Gebäude im Weg');
  expect(element.textContent).not.toContain('Gelände fehlt');
  hud.dispose();
});

it('keeps production readout player-facing and does not reannounce unchanged frames', () => {
  const root = document.createElement('div');
  const hud = new Hud(root, false);
  const detail = root.querySelector('aside span')!;
  const writes = new MutationObserver(() => {});
  writes.observe(detail, { childList: true, characterData: true, subtree: true });
  const position = {x:12,y:2,z:34};
  hud.update(position,undefined,{x:200,y:300},1595);
  expect(detail.textContent).toContain('Allein unterwegs');
  expect(detail.textContent).not.toContain('Quellinventur');
  expect(detail.textContent).not.toContain('X 12.0');
  const afterFirst = writes.takeRecords().length;
  hud.update(position,undefined,{x:200,y:300},1595);
  expect(afterFirst).toBeGreaterThan(0);
  expect(writes.takeRecords()).toHaveLength(0);
  writes.disconnect();
  hud.update(position,'Saloon',undefined,1595,'boundary');
  expect(detail.textContent).toContain('Saloon · F: Interagieren');
  expect(detail.textContent).toContain('Ortsgrenze erreicht');
  hud.dispose();
});

it('reserves the upper interior view for wall-mounted interaction prompts', () => {
  const root = document.createElement('div');
  const hud = new Hud(root, false);
  const element = root.querySelector('aside')!;
  hud.update({ x: 0, y: 0, z: 0 }, undefined, undefined, 0, undefined, 'Saloon � Erdgeschoss');
  expect(element.dataset.interior).toBe('true');
  hud.update({ x: 0, y: 0, z: 0 });
  expect(element.dataset.interior).toBe('false');
  hud.dispose();
});

it('keeps the debug map readout compact and does not rewrite stationary announcements', () => {
  const root = document.createElement('div');
  const hud = new Hud(root, true);
  const element = root.querySelector('aside')!;
  const detail = element.querySelector('span')!;
  const writes = new MutationObserver(() => {});
  writes.observe(detail, { childList: true, characterData: true, subtree: true });
  hud.update({ x: 1, y: 2, z: 3 }, undefined, { x: 4, y: 5 }, 1595);
  expect(detail.textContent).toContain('X 1.0');
  expect(detail.textContent).not.toContain('Quellinventur');
  expect(detail.textContent!.length).toBeLessThan(100);
  const count = writes.takeRecords().length;
  hud.update({ x: 1, y: 2, z: 3 }, undefined, { x: 4, y: 5 }, 1595);
  expect(count).toBeGreaterThan(0);
  expect(writes.takeRecords()).toHaveLength(0);
  writes.disconnect();
  expect(element.title).toContain('1595');
  expect(element.title).toContain('W A S D');
  hud.dispose();
});
