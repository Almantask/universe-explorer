import { expect, it } from 'vitest';
import { StarNode, unpackNumbers, unpackStars, type StarIndex } from '../src';
import { readStarList } from './support';

// On its own, because it takes a while and other tests can run beside it.
it('every file of the fifty million stars can be read', { timeout: 120_000 }, () => {
  const index = JSON.parse(new TextDecoder().decode(readStarList('../stars-more/index.json'))) as StarIndex;
  const broken: string[] = [];
  let stars = 0;
  for (const node of StarNode.tree(index, 'd').byKey.values()) {
    if (node.count === 0) continue;
    try {
      node.words = unpackStars(readStarList(`../stars-more/${node.key}.bin`), node.count);
      unpackNumbers(readStarList(`../stars-more/ids/${node.key}.bin`), node.count, (i, out) => node.position(i, out));
      stars += node.count;
    } catch (error) {
      broken.push(`${node.key}: ${error}`);
    }
    node.words = null;
  }
  expect(broken).toEqual([]);
  expect(stars).toBe(index.nodes.d![1]);
});
