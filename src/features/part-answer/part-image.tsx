/** The drawings in public/drawings, by the name the API gives. */
export const DRAWINGS: Readonly<Record<string, string>> = {
  'brake-pad': 'brake pad',
  'brake-disc': 'brake disc and caliper',
  filter: 'filter cartridge',
  hose: 'hydraulic hose',
  fuse: 'blade fuse',
  relay: 'relay',
  motor: 'electric motor',
  'work-light': 'light',
  bearing: 'ball bearing',
  tyre: 'wheel with a tyre',
  seat: 'operator seat',
  'steering-wheel': 'steering wheel',
  track: 'rubber track',
  decal: 'decal',
};

/** What this kind of part looks like. Nothing when no drawing comes close. */
export function PartImage({ drawing }: { drawing: string | null }) {
  const name = drawing === null ? undefined : DRAWINGS[drawing];
  if (name === undefined) return null;
  return (
    <figure className="space-y-1.5">
      <img
        src={`/drawings/${drawing ?? ''}.svg`}
        alt={`Line drawing of a typical ${name}`}
        width={320}
        height={200}
        loading="lazy"
        decoding="async"
        className="h-28 w-full rounded-md border bg-[#f3f6f7] object-contain dark:hue-rotate-180 dark:invert-90"
      />
      <figcaption className="text-xs text-muted-foreground">
        Typical {name}. Not this exact part.
      </figcaption>
    </figure>
  );
}
