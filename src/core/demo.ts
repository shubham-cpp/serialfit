/** The demo walkthrough's fixed points (see `DEMO`). */
export type Demo = Readonly<{
  modelId: string;
  positionIds: readonly string[];
  breaks: readonly number[];
  gap: Readonly<{ from: number; to: number }>;
  serial: number;
}>;

/**
 * The demo machine: three brake positions change part at serials 20000 and 30000, and the planted
 * gap hides the third part's first 2000 serials. At serial 31000 the 6 parts next to those gaps
 * answer Unknown; at 29000 nothing on the machine is Unknown.
 */
export const DEMO: Demo = {
  modelId: 'bv-varde25',
  positionIds: ['fk001', 'fk002', 'fk003'],
  breaks: [20000, 30000],
  gap: { from: 30000, to: 31999 },
  serial: 31000,
};
