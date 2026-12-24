type ChainWalk = {
  /** The part, then each replacement in order. A missing target is included as the last id. */
  chain: string[];
  /** The part whose link is broken (see below), or null when the chain is valid. */
  brokenAt: string | null;
  cause: 'missing-target' | 'loop' | null;
};

/**
 * Follows the replacement links from `start`. A link to a part that does not exist breaks the
 * chain at the link's source. A loop breaks at the link that points to the loop's smallest part
 * id, so every part that runs into the same loop reports the same broken link.
 */
export function walkChain(
  links: ReadonlyMap<string, string>,
  partExists: (id: string) => boolean,
  start: string,
): ChainWalk {
  const chain = [start];
  const seen = new Set(chain);
  let current = start;
  for (;;) {
    const next = links.get(current);
    if (next === undefined) return { chain, brokenAt: null, cause: null };
    if (!partExists(next)) {
      return { chain: [...chain, next], brokenAt: current, cause: 'missing-target' };
    }
    if (seen.has(next)) {
      const cycle = chain.slice(chain.indexOf(next));
      const smallest = cycle.reduce((min, id) => (id < min ? id : min));
      const index = cycle.indexOf(smallest);
      const closer = cycle[(index - 1 + cycle.length) % cycle.length] ?? current;
      return { chain, brokenAt: closer, cause: 'loop' };
    }
    chain.push(next);
    seen.add(next);
    current = next;
  }
}
