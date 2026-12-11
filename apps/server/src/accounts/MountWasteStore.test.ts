import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MountWasteStore, ensureMountWasteSchema } from './MountWasteStore';
import type { Database } from './AccountStore';

function adapter(pg: PGlite): Database {
  const query: Database['query'] = async (sql, values) => pg.query(sql, values);
  return { query, transaction: run => pg.transaction(tx => run({
    query: async (sql, values) => values?.length ? tx.query(sql, values) : (await tx.exec(sql)).at(-1) ?? { rows: [] },
  })) };
}

test('one room cleanup wins and a reopened database remembers the removed marker', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rdo-mount-waste-'));
  let pg = new PGlite(directory);
  try {
    const database = adapter(pg);
    await database.transaction(ensureMountWasteSchema);
    const store = new MountWasteStore(database);
    const marker = {
      id: '3c40eedf-7120-45a7-ac89-733cae955b87', ownerId: 'first-player',
      position: { x: -310, y: 117, z: -790 },
    };
    assert.equal(await store.add('private:w1', marker), true);
    assert.equal(await store.add('private:w1', marker), false);
    assert.equal((await store.list('private:w1')).length, 1);
    const removed = await Promise.all([store.clean('private:w1', marker.id), store.clean('private:w1', marker.id)]);
    assert.deepEqual(removed.sort(), [false, true]);
    await pg.close();
    pg = new PGlite(directory);
    const reopened = new MountWasteStore(adapter(pg));
    assert.deepEqual(await reopened.list('private:w1'), []);
    assert.equal(await reopened.add('private:w1', marker), false);
    assert.equal(await reopened.add('private:w2', marker), true);
  } finally {
    await pg.close();
    await rm(directory, { recursive: true, force: true });
  }
});
