import request from 'supertest';
import type {
  ApiErrorBody,
  FitResponse,
  FixesResponse,
  IssueResponse,
  IssuesResponse,
  ModelsResponse,
  PartResponse,
} from '../src/api-client/types.ts';
import type { Fix, IssueKind } from '../src/core/index.ts';
import { createApp, latencyFromEnv } from './app.ts';
import { baseSandbox, COOKIE_NAME } from './sandbox.ts';

const quiet = () => undefined;
const makeApp = (overrides: Partial<Parameters<typeof createApp>[0]> = {}) =>
  createApp({ latencyMs: 0, secureCookie: false, log: quiet, ...overrides });

const DEMO_FIT = '/api/fit?model=bv-varde25&serial=31000';
/** Extend the later range of each demo gap back to 30000 (docs/domain.md, "The demo issue"). */
const DEMO_FIXES: Fix[] = [
  { kind: 'extend', issueId: 'gap.bv-varde25.fk001.30000-31999', rowId: 'r00281' },
  { kind: 'extend', issueId: 'gap.bv-varde25.fk002.30000-31999', rowId: 'r00284' },
  { kind: 'extend', issueId: 'gap.bv-varde25.fk003.30000-31999', rowId: 'r00287' },
];

/** The sandbox cookie a response sets: its value, or null when it sets none. */
function sandboxCookie(res: request.Response): string | null {
  const header = res.headers['set-cookie'] as string[] | string | undefined;
  const cookies = header === undefined ? [] : Array.isArray(header) ? header : [header];
  const ours = cookies.find((c) => c.startsWith(`${COOKIE_NAME}=`));
  return ours ? (ours.split(';')[0] ?? '').slice(COOKIE_NAME.length + 1) : null;
}

const ofKind = ({ issues }: IssuesResponse, kind: IssueKind) =>
  issues.filter((i) => i.kind === kind);

const withCookie = (value: string) => `${COOKIE_NAME}=${value}`;

describe('read endpoints', () => {
  const app = makeApp();

  test('healthz says ok with the dataset version', async () => {
    const res = await request(app).get('/api/healthz').expect(200);
    expect(res.body).toEqual({ status: 'ok', version: 2 });
  });

  test('every API response is no-store and carries a request id', async () => {
    const res = await request(app).get('/api/models').expect(200);
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers.etag).toBeUndefined();
    // Makes come with the models: there is no /api/makes.
    await request(app).get('/api/makes').expect(404);
  });

  test('models are projections with make names', async () => {
    const res = await request(app).get('/api/models').expect(200);
    const { models } = res.body as ModelsResponse;
    expect(models).toHaveLength(23); // 20 machines and 3 duplicate records
    expect(models.find((m) => m.id === 'bv-varde25')).toEqual({
      id: 'bv-varde25',
      makeId: 'brannvik',
      make: 'Brannvik',
      name: 'Varde 25',
      family: 'forklift',
      serialPrefix: 'BFB',
      serialFrom: 10000,
      serialTo: 49999,
    });
  });

  test('one model, an unknown one, and a malformed id', async () => {
    const ok = await request(app).get('/api/models/bv-varde25').expect(200);
    expect((ok.body as { model: { id: string } }).model.id).toBe('bv-varde25');
    const missing = await request(app).get('/api/models/no-such-model').expect(404);
    expect(missing.body).toEqual({
      error: {
        code: 'unknown-model',
        message: 'This machine is not in the catalogue.',
        fields: null,
        fixIndex: null,
      },
    });
    const bad = await request(app).get('/api/models/Not%20An%20Id').expect(400);
    expect(bad.body).toEqual({
      error: {
        code: 'invalid',
        message: 'Something in this request is not valid. Reload the page and try again.',
        fields: { id: expect.any(String) as unknown },
        fixIndex: null,
      },
    });
  });

  test('fit at the demo serial: 6 Unknown answers with their evidence', async () => {
    const res = await request(app).get(DEMO_FIT).expect(200);
    const fit = res.body as FitResponse;
    expect(fit.serialText).toBe('BFB-31000');
    expect(fit.counts).toEqual({ fits: 184, replaced: 10, 'no-fit': 74, unknown: 6 });
    expect(fit.total).toBe(274);
    expect(fit.items).toHaveLength(274);
    const unknown = fit.items.filter((i) => i.status === 'unknown');
    expect(unknown.map((i) => i.partNumber)).toContain('SF-BRK-00003');
    // Each Unknown row carries its own explanation: no issue id parsing, no extra request.
    expect(unknown.find((i) => i.partNumber === 'SF-BRK-00003')).toEqual({
      key: 'fk001|pt00003',
      partId: 'pt00003',
      partNumber: 'SF-BRK-00003',
      partName: expect.any(String) as unknown,
      categoryId: 'brk',
      positionId: 'fk001',
      positionName: 'Brake pad (front left)',
      status: 'unknown',
      reason: 'gap',
      evidence: {
        why:
          'Recorded from BFB-32000. Nothing is recorded for BFB-30000 to BFB-31999, ' +
          'so it may or may not fit.',
        ranges: [{ modelId: 'bv-varde25', from: 32000, to: 49999 }],
        chain: [],
        loopTo: null,
        replacement: null,
        issueId: 'gap.bv-varde25.fk001.30000-31999',
        otherRecord: null,
        noPart: null,
        interchangeable: null,
      },
    });
    expect(fit.openPositions).toBe(0);
    expect(fit.duplicate).toBeNull();
    expect(fit.categories.length).toBeGreaterThan(5);
    const brakes = fit.categories.find((c) => c.id === 'brk');
    expect(brakes?.total).toBe(fit.items.filter((i) => i.categoryId === 'brk').length);
  });

  test('every answer says why, with prefixed serials', async () => {
    const fit = (await request(app).get(DEMO_FIT).expect(200)).body as FitResponse;
    const why = (reason: string) => fit.items.find((i) => i.reason === reason)?.evidence.why;
    expect(why('in-range')).toMatch(/^Fits serials BFB-\d+ to BFB-\d+\.$/);
    expect(why('out-of-range')).toMatch(/^Fits serials BFB-\d+ to BFB-\d+.* only\.$/);
    const replaced = fit.items.find((i) => i.status === 'replaced');
    const final = replaced?.evidence.chain.at(-1);
    expect(replaced?.evidence.why).toBe(
      `Replaced by ${final?.partNumber ?? ''}. Order that part instead.`,
    );
    // The part to order, with its stock and price, without a second request.
    expect(replaced?.evidence.replacement).toEqual({
      id: final?.id,
      partNumber: final?.partNumber,
      name: expect.any(String) as unknown,
      stock: expect.any(Number) as unknown,
      price: expect.any(Number) as unknown,
      currency: 'EUR',
    });
    expect(
      fit.items.every((i) => i.evidence.why.length > 10 && !/ \d{4,}/.test(i.evidence.why)),
    ).toBe(true);
  });

  test('a duplicate machine: the answer names the other record, the timeline marks its rows', async () => {
    const fit = (await request(app).get('/api/fit?model=qr-halden35&serial=25000').expect(200))
      .body as FitResponse;
    const dup = fit.items.find((i) => i.reason === 'duplicate-model');
    expect(dup?.evidence.otherRecord).toEqual({
      modelId: 'qr-halden35b',
      machine: expect.any(String) as unknown,
    });
    expect(dup?.evidence.why).toMatch(/^Listed only on Halden35, for QHA-\d+ to QHA-\d+\.$/);
    // One problem, one notice, whatever the filters show.
    const count = fit.items.filter((i) => i.reason === 'duplicate-model').length;
    expect(fit.duplicate).toEqual({
      issueId: 'dup.qr-halden35.qr-halden35b',
      message: `This machine is entered twice, as Halden 35 and Halden35. That makes ${String(count)} answers Unknown.`,
    });
    // A part for other serials that only the other record has is still on this machine.
    const elsewhere = fit.items.find((i) => i.reason === 'out-of-range' && i.evidence.otherRecord);
    expect(elsewhere?.evidence.why).toMatch(/^Listed only on Halden35, for QHA-/);
    expect(dup?.evidence.ranges.some((r) => r.modelId === 'qr-halden35b')).toBe(true);

    const part = (
      await request(app)
        .get(`/api/parts/${dup?.partId ?? ''}?model=qr-halden35&serial=25000`)
        .expect(200)
    ).body as PartResponse;
    expect(part.timeline?.modelId).toBe('qr-halden35');
    expect(part.timeline?.records.map((r) => r.modelId)).toEqual(['qr-halden35', 'qr-halden35b']);
    expect(part.timeline?.rows.some((r) => r.modelId === 'qr-halden35b')).toBe(true);
  });

  test('the why of every reason, across the planted issues', async () => {
    const { issues } = (await request(app).get('/api/issues').expect(200)).body as IssuesResponse;
    const why = new Map<string, string>();
    for (const { id } of issues) {
      const { sample } = (await request(app).get(`/api/issues/${id}`).expect(200))
        .body as IssueResponse;
      if (!sample) continue;
      const fit = (
        await request(app)
          .get(`/api/fit?model=${sample.modelId}&serial=${String(sample.serial)}`)
          .expect(200)
      ).body as FitResponse;
      for (const item of fit.items) why.set(item.reason, item.evidence.why);
    }
    expect(why.get('conflict')).toMatch(
      /^Two parts are listed for [A-Z]+-\d+ to [A-Z]+-\d+, so the records do not say which one fits\.$/,
    );
    expect(why.get('broken-chain')).toMatch(/^(This part was replaced|The replacement records)/);

    // The part page adds two reasons of its own.
    const demo = (await request(app).get(DEMO_FIT).expect(200)).body as FitResponse;
    const replaced = demo.items.find((i) => i.status === 'replaced');
    const final = replaced?.evidence.replacement?.id ?? '';
    const replacement = (
      await request(app).get(`/api/parts/${final}?model=bv-varde25&serial=31000`).expect(200)
    ).body as PartResponse;
    expect(replacement.answer.reason).toBe('replacement');
    expect(replacement.answer.evidence.why).toMatch(
      /^Fits as the replacement for SF-[A-Z]+-\d+\.$/,
    );

    const listed = new Set(
      demo.items.flatMap((i) => [i.partId, ...i.evidence.chain.map((c) => c.id)]),
    );
    const elsewhere = (
      (await request(app).get('/api/fit?model=qr-halden35&serial=25000').expect(200))
        .body as FitResponse
    ).items.find((i) => i.partId !== null && !listed.has(i.partId));
    const absent = (
      await request(app)
        .get(`/api/parts/${elsewhere?.partId ?? ''}?model=bv-varde25&serial=31000`)
        .expect(200)
    ).body as PartResponse;
    expect(absent.answer).toMatchObject({
      reason: 'no-fitment',
      evidence: { why: 'Not listed for this machine.' },
    });
  });

  test('empty filter values mean no filter, the same as leaving them out', async () => {
    const plain = (await request(app).get(DEMO_FIT).expect(200)).body as FitResponse;
    const empty = (
      await request(app).get(`${DEMO_FIT}&status=&category=&q=&sort=&order=`).expect(200)
    ).body as FitResponse;
    expect(empty).toEqual(plain);
  });

  test('the serial may be typed with its prefix', async () => {
    const res = await request(app).get('/api/fit?model=bv-varde25&serial=bfb-31000').expect(200);
    expect((res.body as FitResponse).serial).toBe(31000);
  });

  test('fit filters: status, category, text and sort run on the server', async () => {
    const byStatus = (await request(app).get(`${DEMO_FIT}&status=unknown,no-fit`).expect(200))
      .body as FitResponse;
    expect(byStatus.items).toHaveLength(80);
    // Counts ignore the status filter, so the toggles keep their numbers.
    expect(byStatus.counts.fits).toBe(184);

    const brakes = (await request(app).get(`${DEMO_FIT}&category=brk`).expect(200))
      .body as FitResponse;
    expect(brakes.items.every((i) => i.categoryId === 'brk')).toBe(true);
    expect(brakes.counts.unknown).toBe(6);

    const text = (await request(app).get(`${DEMO_FIT}&q=sf-brk-00003`).expect(200))
      .body as FitResponse;
    // One part, on both sides of the machine.
    expect(text.items.map((i) => i.key)).toEqual(['fk001|pt00003', 'fk002|pt00003']);

    const sorted = (await request(app).get(`${DEMO_FIT}&sort=part&order=desc`).expect(200))
      .body as FitResponse;
    const numbers = sorted.items.map((i) => i.partNumber ?? '');
    expect(numbers).toEqual([...numbers].toSorted().toReversed());

    const byStatusSort = (await request(app).get(`${DEMO_FIT}&sort=status`).expect(200))
      .body as FitResponse;
    expect(byStatusSort.items.at(-1)?.status).toBe('unknown');

    const plain = (await request(app).get(DEMO_FIT).expect(200)).body as FitResponse;
    const reversed = (await request(app).get(`${DEMO_FIT}&order=desc`).expect(200))
      .body as FitResponse;
    expect(reversed.items.map((i) => i.key)).toEqual(plain.items.map((i) => i.key).toReversed());
  });

  test.each([
    ['/api/fit?model=bv-varde25', 400, 'invalid'],
    ['/api/fit?model=bv-varde25&serial=', 400, 'invalid'],
    ['/api/fit?model=bv-varde25&serial=%20', 400, 'empty'],
    ['/api/fit?model=bv-varde25&serial=9', 400, 'out-of-span'],
    ['/api/fit?model=bv-varde25&serial=XYZ-31000', 400, 'wrong-prefix'],
    ['/api/fit?model=bv-varde25&serial=31000.5', 400, 'bad-format'],
    ['/api/fit?model=no-such-model&serial=31000', 404, 'unknown-model'],
    [`${DEMO_FIT}&status=maybe`, 400, 'invalid'],
    [`${DEMO_FIT}&status=fits&status=unknown`, 400, 'invalid'],
    [`${DEMO_FIT}&sort=price`, 400, 'invalid'],
    [`${DEMO_FIT}&q=${'x'.repeat(101)}`, 400, 'invalid'],
  ])('GET %s is %i %s', async (url, status, code) => {
    const res = await request(app).get(url).expect(status);
    const { error } = res.body as ApiErrorBody;
    expect(error).toEqual({
      code,
      message: expect.any(String) as unknown,
      fields: code === 'invalid' ? (expect.any(Object) as unknown) : null,
      fixIndex: null,
    });
    // Plain words, prefixed serials, no field paths in the message.
    expect(error.message).not.toMatch(/query|body|\.\d/);
  });

  test('serial messages use the prefix', async () => {
    const res = await request(app).get('/api/fit?model=bv-varde25&serial=9').expect(400);
    expect((res.body as ApiErrorBody).error.message).toBe(
      'Varde 25 serials run from BFB-10000 to BFB-49999.',
    );
  });

  test('part answer with its timeline', async () => {
    const res = await request(app)
      .get('/api/parts/pt00003?model=bv-varde25&serial=31000')
      .expect(200);
    const part = res.body as PartResponse;
    expect(part.part).toMatchObject({ id: 'pt00003', partNumber: 'SF-BRK-00003', currency: 'EUR' });
    expect(part.answer).toMatchObject({ status: 'unknown', reason: 'gap' });
    expect(part.timeline?.gaps).toEqual([
      { from: 30000, to: 31999, issueId: 'gap.bv-varde25.fk001.30000-31999' },
    ]);
    expect(part.timeline?.rows.map((r) => r.partNumber)).toContain('SF-BRK-00002');
    expect(part).toMatchObject({ source: null, recorded: null });
  });

  const partAt = async (query: string) =>
    (await request(app).get(`/api/parts/${query}`).expect(200)).body as PartResponse;

  test('a part on both sides answers for the position that was asked', async () => {
    const at = async (position: string) =>
      (await partAt(`pt00003?model=bv-varde25&serial=31000${position}`)).answer.positionId;
    expect(await at('&position=fk002')).toBe('fk002');
    // No position, or one that has nothing to do with the part.
    expect(await at('')).toBe('fk001');
    expect(await at('&position=fk020')).toBe('fk001');
    expect(await at('&position=fk999')).toBe('fk001');
    await request(app)
      .get('/api/parts/pt00003?model=bv-varde25&serial=31000&position=No%20Id')
      .expect(400);
  });

  test('without a position, or with an unknown one, the position still in doubt answers', async () => {
    const agent = request.agent(app);
    await agent
      .post('/api/fixes')
      .send({ fixes: DEMO_FIXES.slice(0, 1) })
      .expect(200);
    for (const [position, positionId, status] of [
      ['&position=fk001', 'fk001', 'fits'],
      ['', 'fk002', 'unknown'],
      ['&position=fk999', 'fk002', 'unknown'],
    ] as const) {
      const res = await agent
        .get(`/api/parts/pt00003?model=bv-varde25&serial=31000${position}`)
        .expect(200);
      expect((res.body as PartResponse).answer).toMatchObject({ positionId, status });
    }
  });

  test('No fit names the one part that is recorded for the serial', async () => {
    const { answer, recorded } = await partAt('pt00001?model=bv-varde25&serial=25000');
    expect(answer.status).toBe('no-fit');
    expect(recorded).toEqual({ id: 'pt00002', partNumber: 'SF-BRK-00002' });
    // In the gap nothing is recorded, so there is nothing to name.
    expect((await partAt('pt00001?model=bv-varde25&serial=31000')).recorded).toBeNull();
  });

  test('a loop leads back to a part in its chain; a replacement names its source', async () => {
    const { issues } = (await request(app).get('/api/issues').expect(200)).body as IssuesResponse;
    let checked = 0;
    for (const { id } of issues.filter((i) => i.kind === 'broken-chain')) {
      const { issue, sample } = (await request(app).get(`/api/issues/${id}`).expect(200))
        .body as IssueResponse;
      if (issue.cause !== 'loop' || !sample) continue;
      const parts = await Promise.all(
        issue.chain.map((p) =>
          partAt(`${p.id}?model=${sample.modelId}&serial=${String(sample.serial)}`),
        ),
      );
      const replacement = parts.find((p) => p.source !== null);
      const { chain, loopTo } = replacement?.answer.evidence ?? {};
      expect(chain?.map((p) => p.id)).toContain(loopTo?.id);
      expect(replacement?.timeline?.rows.map((r) => r.partId)).toContain(replacement?.source?.id);
      checked += 1;
    }
    expect(checked).toBeGreaterThan(0);
  });

  test('part errors: unknown part, missing model, bad serial', async () => {
    await request(app).get('/api/parts/pt99999?model=bv-varde25&serial=31000').expect(404);
    await request(app).get('/api/parts/pt00003?serial=31000').expect(400);
    const res = await request(app).get('/api/parts/pt00003?model=bv-varde25&serial=99').expect(400);
    expect((res.body as { error: { code: string } }).error.code).toBe('out-of-span');
  });

  test('issues: the 24 planted ones, by kind', async () => {
    const all = (await request(app).get('/api/issues').expect(200)).body as IssuesResponse;
    expect(all.total).toBe(24);
    expect(all.counts).toEqual({ overlap: 7, gap: 8, 'broken-chain': 6, 'duplicate-model': 3 });
    expect(all.issues).toHaveLength(24);
    const gaps = ofKind(all, 'gap');
    expect(gaps).toHaveLength(8);
    expect(gaps.slice(0, 3).map((i) => i.id)).toEqual(DEMO_FIXES.map((f) => f.issueId));
    expect(gaps[0]).toEqual({
      id: 'gap.bv-varde25.fk001.30000-31999',
      kind: 'gap',
      modelId: 'bv-varde25',
      machine: 'Brannvik Varde 25',
      positionName: 'Brake pad (front left)',
      summary: expect.any(String) as unknown,
      impact: 2,
    });
  });

  test('one issue with its fix options and timeline', async () => {
    const res = await request(app)
      .get(`/api/issues/${DEMO_FIXES[0]?.issueId ?? ''}`)
      .expect(200);
    const issue = res.body as IssueResponse;
    expect(issue.kind).toBe('gap');
    expect(issue.issue.parts.map((p) => p.partNumber)).toEqual(['SF-BRK-00002', 'SF-BRK-00003']);
    expect(issue.timeline?.positionName).toBe('Brake pad (front left)');
    // The machine, to format and parse serials, and a ready-made sample to open.
    expect(issue.model).toMatchObject({ id: 'bv-varde25', serialPrefix: 'BFB' });
    expect(issue.sample).toEqual({
      modelId: 'bv-varde25',
      machine: 'Brannvik Varde 25',
      serial: expect.any(Number) as unknown,
      serialText: expect.stringMatching(/^BFB-\d+$/) as unknown,
    });
    expect(issue.labels).toEqual({
      machines: ['Brannvik Varde 25'],
      position: 'Brake pad (front left)',
      serials: 'BFB-30000 to BFB-31999',
    });
    if (issue.kind === 'gap') {
      expect(issue.extend.map((e) => e.rowId)).toEqual(['r00280', 'r00281']);
    }
    await request(app).get('/api/issues/gap.nowhere').expect(404);
  });

  test('every issue kind has a detail view', async () => {
    const all = (await request(app).get('/api/issues').expect(200)).body as IssuesResponse;
    for (const kind of ['overlap', 'broken-chain', 'duplicate-model'] as const) {
      const first = all.issues.find((i) => i.kind === kind);
      const res = await request(app)
        .get(`/api/issues/${first?.id ?? ''}`)
        .expect(200);
      expect((res.body as IssueResponse).kind).toBe(kind);
    }
  });

  test('unknown endpoints and methods are 404 JSON', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body).toEqual({
      error: { code: 'not-found', message: 'No such API endpoint.', fields: null, fixIndex: null },
    });
    await request(app).put('/api/fit').expect(404);
  });

  test.each(['/api/models/%zz', '/api/models/%E0%A4%A'])(
    'GET %s, a path that does not decode, is a 400 and not an error in the log',
    async (url) => {
      const lines: string[] = [];
      const res = await request(makeApp({ log: (line) => lines.push(line) }))
        .get(url)
        .expect(400);
      expect((res.body as ApiErrorBody).error).toEqual({
        code: 'invalid',
        message: 'Something in this request is not valid. Reload the page and try again.',
        fields: null,
        fixIndex: null,
      });
      expect(lines).toHaveLength(1);
    },
  );

  test('look-up requests get a reference and are not stored; the note is optional', async () => {
    const body = {
      partId: 'pt00003',
      modelId: 'bv-varde25',
      serial: 31000,
      name: 'Sam Steward',
      email: 'steward@example.com',
      note: 'Which pad fits?',
    };
    const res = await request(app).post('/api/lookups').send(body).expect(201);
    expect((res.body as { reference: string }).reference).toMatch(/^LU-[0-9A-F]{8}$/);
    await request(app)
      .post('/api/lookups')
      .send({ ...body, note: null })
      .expect(201);
    await request(app)
      .post('/api/lookups')
      .send({
        partId: body.partId,
        modelId: body.modelId,
        serial: body.serial,
        name: body.name,
        email: body.email,
      })
      .expect(201);
  });

  test('a bad look-up request names every failing field in plain words', async () => {
    const res = await request(app)
      .post('/api/lookups')
      .send({
        partId: 'pt00003',
        modelId: 'bv-varde25',
        serial: 31000,
        name: ' ',
        email: 'nope',
        note: 'x'.repeat(1001),
      })
      .expect(400);
    expect(res.body).toEqual({
      error: {
        code: 'invalid',
        message: 'Check the highlighted fields.',
        fields: {
          name: 'Enter your name.',
          email: 'Enter an email address like name@example.com.',
          note: 'Keep the note to 1,000 characters or fewer.',
        },
        fixIndex: null,
      },
    });
  });
});

describe('fixes and the sandbox cookie', () => {
  test('the demo flow: 6 Unknown, save the 3 fixes, 6 answers changed, 0 Unknown', async () => {
    const agent = request.agent(makeApp());
    const before = (await agent.get(DEMO_FIT).expect(200)).body as FitResponse;
    expect(before.counts.unknown).toBe(6);

    const saved = await agent.post('/api/fixes').send({ fixes: DEMO_FIXES }).expect(200);
    const result = saved.body as FixesResponse;
    expect(result.fixTotal).toBe(3);
    expect(result.issueTotal).toBe(21);
    expect(result.outcome.changedAnswers).toBe(6);
    expect(result.outcome.message).toBe('6 answers changed for Brannvik Varde 25 at BFB-31000.');
    expect(result.outcome.resolvedIssueIds).toEqual(DEMO_FIXES.map((f) => f.issueId));
    expect(result.outcome.samples).toEqual([
      {
        modelId: 'bv-varde25',
        machine: 'Brannvik Varde 25',
        serial: 31000,
        serialText: 'BFB-31000',
        changed: 6,
        appeared: 0,
        disappeared: 0,
        before: { fits: 184, replaced: 10, 'no-fit': 74, unknown: 6 },
        after: { fits: 187, replaced: 10, 'no-fit': 77, unknown: 0 },
      },
    ]);
    // The cookie holds the canonical text, not URL-escaped.
    expect(sandboxCookie(saved)).toBe(
      'e~gap.bv-varde25.fk001.30000-31999~r00281!e~gap.bv-varde25.fk002.30000-31999~r00284!' +
        'e~gap.bv-varde25.fk003.30000-31999~r00287',
    );
    const header = String(saved.headers['set-cookie']);
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Lax/);
    expect(header).toMatch(/Path=\/api/);
    expect(header).not.toMatch(/Secure/);

    const after = (await agent.get(DEMO_FIT).expect(200)).body as FitResponse;
    expect(after.counts.unknown).toBe(0);
    expect(after.counts).toEqual({ fits: 187, replaced: 10, 'no-fit': 77, unknown: 0 });
    const issues = (await agent.get('/api/issues').expect(200)).body as IssuesResponse;
    expect(issues.total).toBe(21);
  });

  test('a second save extends the saved list', async () => {
    const agent = request.agent(makeApp());
    await agent
      .post('/api/fixes')
      .send({ fixes: DEMO_FIXES.slice(0, 1) })
      .expect(200);
    const res = await agent
      .post('/api/fixes')
      .send({ fixes: DEMO_FIXES.slice(1) })
      .expect(200);
    expect((res.body as FixesResponse).fixTotal).toBe(3);
    const queue = await agent.get('/api/issues').expect(200);
    expect((queue.body as IssuesResponse).fixTotal).toBe(3);
    expect(((await agent.get(DEMO_FIT)).body as FitResponse).counts.unknown).toBe(0);
  });

  test('the toast names one machine, and the total only when it differs', async () => {
    const agent = request.agent(makeApp());
    const all = (await agent.get('/api/issues').expect(200)).body as IssuesResponse;
    const other = ofKind(all, 'overlap').find((i) => i.modelId !== 'bv-varde25');
    const res = await agent
      .post('/api/fixes/preview')
      .send({ fixes: [...DEMO_FIXES, { kind: 'interchangeable', issueId: other?.id }] })
      .expect(200);
    const { outcome } = res.body as FixesResponse;
    const [first, second] = outcome.samples;
    expect(second?.machine).not.toBe(first?.machine);
    expect(outcome.changedAnswers).toBe((first?.changed ?? 0) + (second?.changed ?? 0));
    expect(outcome.message).toBe(
      `${String(first?.changed)} answers changed for Brannvik Varde 25 at BFB-31000. ` +
        `${String(outcome.changedAnswers)} answers changed in total.`,
    );
  });

  test('two visitors with different cookies see different data', async () => {
    const app = makeApp();
    const alice = request.agent(app);
    const bob = request.agent(app);
    await alice.post('/api/fixes').send({ fixes: DEMO_FIXES }).expect(200);
    await bob
      .post('/api/fixes')
      .send({ fixes: [{ kind: 'confirm-no-part', issueId: 'gap.bv-varde25.fk001.30000-31999' }] })
      .expect(200);

    const aliceIssues = (await alice.get('/api/issues').expect(200)).body as IssuesResponse;
    const bobIssues = (await bob.get('/api/issues').expect(200)).body as IssuesResponse;
    const stranger = (await request(app).get('/api/issues').expect(200)).body as IssuesResponse;
    expect([aliceIssues.total, bobIssues.total, stranger.total]).toEqual([21, 23, 24]);
    expect(((await alice.get(DEMO_FIT)).body as FitResponse).counts.unknown).toBe(0);
    expect(((await bob.get(DEMO_FIT)).body as FitResponse).counts.unknown).toBe(4);
  });

  test('preview answers like a save but stores nothing', async () => {
    const agent = request.agent(makeApp());
    const res = await agent.post('/api/fixes/preview').send({ fixes: DEMO_FIXES }).expect(200);
    expect((res.body as FixesResponse).outcome.changedAnswers).toBe(6);
    expect(sandboxCookie(res)).toBeNull();
    expect(((await agent.get(DEMO_FIT)).body as FitResponse).counts.unknown).toBe(6);
  });

  test('previewing no fixes is an empty outcome', async () => {
    const res = await request(makeApp()).post('/api/fixes/preview').send({ fixes: [] }).expect(200);
    expect(res.body).toEqual({
      fixTotal: 0,
      issueTotal: 24,
      outcome: {
        resolvedIssueIds: [],
        createdIssueCount: 0,
        changedAnswers: 0,
        samples: [],
        message: 'No answers changed.',
      },
    });
  });

  test('preview runs on top of the saved fixes', async () => {
    const agent = request.agent(makeApp());
    await agent
      .post('/api/fixes')
      .send({ fixes: DEMO_FIXES.slice(0, 2) })
      .expect(200);
    const res = await agent
      .post('/api/fixes/preview')
      .send({ fixes: DEMO_FIXES.slice(2) })
      .expect(200);
    const preview = res.body as FixesResponse;
    expect(preview.fixTotal).toBe(3);
    expect(preview.outcome.changedAnswers).toBe(2);
    expect(preview.outcome.samples[0]?.before?.unknown).toBe(2);
  });

  test('reset clears the cookie and the data returns to base', async () => {
    const agent = request.agent(makeApp());
    await agent.post('/api/fixes').send({ fixes: DEMO_FIXES }).expect(200);
    const res = await agent.delete('/api/fixes').expect(200);
    expect(res.body).toEqual({ fixTotal: 0, issueTotal: 24 });
    expect(sandboxCookie(res)).toBe('');
    expect(((await agent.get(DEMO_FIT)).body as FitResponse).counts.unknown).toBe(6);
  });

  test('a fix that does not apply is a 409 naming the fix', async () => {
    const agent = request.agent(makeApp());
    const twice = [DEMO_FIXES[0], DEMO_FIXES[0]];
    const res = await agent.post('/api/fixes').send({ fixes: twice }).expect(409);
    expect(res.body).toEqual({
      error: {
        code: 'issue-not-found',
        message: 'This issue no longer exists. It may be fixed already.',
        fields: null,
        fixIndex: 1,
      },
    });
    expect(sandboxCookie(res)).toBeNull();
    const wrongKind = await agent
      .post('/api/fixes')
      .send({ fixes: [{ kind: 'unlink', issueId: DEMO_FIXES[0]?.issueId }] })
      .expect(409);
    expect((wrongKind.body as { error: { code: string } }).error.code).toBe('wrong-fix-kind');
  });

  test.each([
    ['no body', undefined],
    ['an empty list', { fixes: [] }],
    ['an unknown fix kind', { fixes: [{ kind: 'guess', issueId: 'gap.x' }] }],
    ['a bad id', { fixes: [{ kind: 'unlink', issueId: 'BC <script>' }] }],
    ['101 fixes', { fixes: Array.from({ length: 101 }, () => DEMO_FIXES[0]) }],
  ])('a body with %s is a 400', async (_name, body) => {
    const res = await request(makeApp()).post('/api/fixes').send(body).expect(400);
    expect((res.body as ApiErrorBody).error.code).toBe('invalid');
  });

  test('more fixes than a sandbox holds is a 409 sandbox-full, saved or staged', async () => {
    const res = await request(makeApp())
      .post('/api/fixes')
      .send({ fixes: Array.from({ length: 31 }, () => DEMO_FIXES[0]) })
      .expect(409);
    expect((res.body as ApiErrorBody).error).toMatchObject({
      code: 'sandbox-full',
      fixIndex: null,
    });
  });

  test('a set-break outside its limits names them with the prefix', async () => {
    const app = makeApp();
    const all = (await request(app).get('/api/issues').expect(200)).body as IssuesResponse;
    for (const { id } of ofKind(all, 'overlap')) {
      const issue = (await request(app).get(`/api/issues/${id}`).expect(200)).body as IssueResponse;
      if (issue.kind !== 'overlap' || !issue.setBreak || !issue.model) continue;
      const res = await request(app)
        .post('/api/fixes/preview')
        .send({ fixes: [{ kind: 'set-break', issueId: id, serial: issue.setBreak.max + 1 }] })
        .expect(409);
      const prefix = issue.model.serialPrefix;
      expect((res.body as ApiErrorBody).error.message).toBe(
        `Choose a break from ${prefix}-${String(issue.setBreak.min)} to ${prefix}-${String(issue.setBreak.max)}.`,
      );
      return;
    }
    throw new Error('no overlap with a break');
  });

  test('bad JSON is a 400 and an oversized body a 413, with no stack', async () => {
    const app = makeApp();
    const bad = await request(app)
      .post('/api/fixes')
      .set('content-type', 'application/json')
      .send('{"fixes":')
      .expect(400);
    expect(bad.body).toEqual({
      error: {
        code: 'bad-json',
        message: 'The request body is not valid JSON.',
        fields: null,
        fixIndex: null,
      },
    });
    const big = await request(app)
      .post('/api/fixes')
      .send({ fixes: [], padding: 'x'.repeat(10_000) })
      .expect(413);
    expect(big.body).toEqual({
      error: {
        code: 'too-large',
        message: 'The request body is too large.',
        fields: null,
        fixIndex: null,
      },
    });
    expect(JSON.stringify(big.body)).not.toMatch(/at |node_modules/);
  });

  test('a body in another encoding is a 400', async () => {
    const res = await request(makeApp())
      .post('/api/fixes')
      .set('content-type', 'application/json; charset=latin1')
      .send('{"fixes":[]}')
      .expect(400);
    expect((res.body as ApiErrorBody).error.code).toBe('invalid');
  });

  test('Secure is set when asked (Vercel)', async () => {
    const res = await request(makeApp({ secureCookie: true }))
      .post('/api/fixes')
      .send({ fixes: DEMO_FIXES.slice(0, 1) })
      .expect(200);
    expect(String(res.headers['set-cookie'])).toMatch(/; Secure/);
  });
});

describe('writes from another site (CSRF)', () => {
  const app = makeApp();
  const save = () => request(app).post('/api/fixes');
  const body = { fixes: DEMO_FIXES };

  test.each(['cross-site', 'same-site', 'none'])('%s: 403 and no cookie', async (site) => {
    for (const req of [save().send(body), request(app).delete('/api/fixes')]) {
      const res = await req.set('Sec-Fetch-Site', site).expect(403);
      expect((res.body as ApiErrorBody).error.code).toBe('forbidden');
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  test('same-origin, and no header at all (curl), are allowed', async () => {
    const own = await save().set('Sec-Fetch-Site', 'same-origin').send(body).expect(200);
    expect(sandboxCookie(own)).toMatch(/^e~gap/);
    const curl = await save().send(body).expect(200);
    expect(sandboxCookie(curl)).toMatch(/^e~gap/);
  });

  test('reads are allowed from anywhere: a link from another site works', async () => {
    await request(app).get('/api/models').set('Sec-Fetch-Site', 'cross-site').expect(200);
  });

  test.each(['text/plain', 'application/x-www-form-urlencoded'])(
    'a form body (%s) is a 400 and sets no cookie, even without the header',
    async (type) => {
      const res = await save().set('Content-Type', type).send(JSON.stringify(body)).expect(400);
      expect(res.headers['set-cookie']).toBeUndefined();
    },
  );
});

describe('saved fixes show in answers and timelines', () => {
  test('a confirmed no-part span and an interchangeable overlap', async () => {
    const agent = request.agent(makeApp());
    const all = (await agent.get('/api/issues').expect(200)).body as IssuesResponse;
    const overlap = (
      await agent.get(`/api/issues/${ofKind(all, 'overlap')[0]?.id ?? ''}`).expect(200)
    ).body as IssueResponse;
    await agent
      .post('/api/fixes')
      .send({
        fixes: [
          { kind: 'interchangeable', issueId: overlap.issue.id },
          { kind: 'confirm-no-part', issueId: DEMO_FIXES[0]?.issueId },
        ],
      })
      .expect(200);

    const { sample } = overlap;
    const part = (
      await agent
        .get(
          `/api/parts/${overlap.issue.parts[0]?.id ?? ''}?model=${sample?.modelId ?? ''}&serial=${String(sample?.serial)}`,
        )
        .expect(200)
    ).body as PartResponse;
    expect(part.answer).toMatchObject({ status: 'fits', reason: 'interchangeable' });
    expect(part.answer.evidence.interchangeable).not.toBeNull();
    expect(part.timeline?.interchangeable).toHaveLength(1);

    const pad = (
      await agent.get('/api/parts/pt00002?model=bv-varde25&serial=31000&position=fk001').expect(200)
    ).body as PartResponse;
    expect(pad.answer).toMatchObject({
      status: 'no-fit',
      reason: 'no-part-confirmed',
      evidence: { noPart: { from: 30000, to: 31999 } },
    });
    expect(pad.timeline?.noPart).toEqual([{ from: 30000, to: 31999 }]);
  });

  test('two records marked distinct: new gaps, some with a position-level answer', async () => {
    const agent = request.agent(makeApp());
    const before = (await agent.get('/api/issues').expect(200)).body as IssuesResponse;
    const saved = (
      await agent
        .post('/api/fixes')
        .send({ fixes: [{ kind: 'distinct', issueId: ofKind(before, 'duplicate-model')[0]?.id }] })
        .expect(200)
    ).body as FixesResponse;
    const known = new Set(before.issues.map((i) => i.id));
    const after = (await agent.get('/api/issues').expect(200)).body as IssuesResponse;
    const created = after.issues.filter((i) => !known.has(i.id));
    expect(created.length).toBeGreaterThan(0);
    expect(saved.outcome.createdIssueCount).toBe(created.length);
    let positionLevel = 0;
    for (const { id } of created) {
      const issue = (await agent.get(`/api/issues/${id}`).expect(200)).body as IssueResponse;
      if (issue.kind !== 'gap' || issue.extend.length > 0 || !issue.sample) continue;
      const fit = (
        await agent
          .get(`/api/fit?model=${issue.sample.modelId}&serial=${String(issue.sample.serial)}`)
          .expect(200)
      ).body as FitResponse;
      const items = fit.items.filter((i) => i.partId === null);
      positionLevel += items.length;
      expect(items.every((i) => i.key.endsWith('|') && i.categoryId !== null)).toBe(true);
      // A place with no part is not an answer, in the category filter either.
      const inCategories = fit.categories.reduce((sum, category) => sum + category.total, 0);
      expect(inCategories).toBe(fit.total - fit.openPositions);
    }
    expect(positionLevel).toBeGreaterThan(0);
  });
});

describe('bad cookies are repaired, never a 500', () => {
  const app = makeApp();
  const unknownAt = async (cookie: string) => {
    const res = await request(app).get(DEMO_FIT).set('Cookie', cookie).expect(200);
    return { unknown: (res.body as FitResponse).counts.unknown, res };
  };

  test.each([
    ['garbage', 'garbage'],
    ['a fix with an unknown code', 'z~gap.x~1'],
    ['a serial with a leading zero', 'b~ov.x~031000'],
    ['an escaped character', 'e~gap.bv-varde25.fk001.30000-31999%7Er00281'],
    ['oversized text', 'u~bc.pt00001!'.repeat(400)],
    ['a fix for an issue that does not exist', 'u~bc.pt99999'],
  ])('%s: base data, cookie cleared', async (_name, value) => {
    const { unknown, res } = await unknownAt(withCookie(value));
    expect(unknown).toBe(6);
    expect(sandboxCookie(res)).toBe('');
    expect(res.headers['x-sandbox']).toBe('repaired');
  });

  test('a valid prefix is served and the cookie is cut to it', async () => {
    const valid = 'e~gap.bv-varde25.fk001.30000-31999~r00281';
    const { unknown, res } = await unknownAt(withCookie(`${valid}!u~bc.pt99999`));
    expect(unknown).toBe(4);
    expect(sandboxCookie(res)).toBe(valid);
    // The cut cookie is right as it is: no rewrite next time.
    const next = await unknownAt(withCookie(valid));
    expect(next.unknown).toBe(4);
    expect(sandboxCookie(next.res)).toBeNull();
  });

  test('an old version of the cookie is ignored', async () => {
    const { unknown, res } = await unknownAt(
      'serialfit_fixes_v0=e~gap.bv-varde25.fk001.30000-31999~r00281',
    );
    expect(unknown).toBe(6);
    expect(sandboxCookie(res)).toBeNull();
  });

  test('a save on top of a bad cookie starts from the repaired sandbox', async () => {
    const res = await request(app)
      .post('/api/fixes')
      .set('Cookie', withCookie('garbage'))
      .send({ fixes: DEMO_FIXES })
      .expect(200);
    expect((res.body as FixesResponse).fixTotal).toBe(3);
    expect(sandboxCookie(res)).toMatch(/^e~gap/);
  });
});

describe('runtime behaviour', () => {
  test('one JSON log line per request', async () => {
    const lines: string[] = [];
    const app = makeApp({ log: (line) => lines.push(line) });
    await request(app).get('/api/healthz');
    await request(app).get('/api/nope');
    expect(lines.map((l) => JSON.parse(l) as unknown)).toEqual([
      {
        requestId: expect.any(String) as unknown,
        method: 'GET',
        path: '/api/healthz',
        status: 200,
        ms: expect.any(Number) as unknown,
      },
      {
        requestId: expect.any(String) as unknown,
        method: 'GET',
        path: '/api/nope',
        status: 404,
        ms: expect.any(Number) as unknown,
      },
    ]);
  });

  test('a log line has no query string and at most 200 characters of the path', async () => {
    const lines: string[] = [];
    const app = makeApp({ log: (line) => lines.push(line) });
    await request(app)
      .get(`/api/${'x'.repeat(5000)}?email=a@example.com`)
      .expect(404);
    const { path } = JSON.parse(lines[0] ?? '') as { path: string };
    expect(path).toBe(`/api/${'x'.repeat(195)}`);
  });

  test('an aborted request is logged as 499 and does no work', async () => {
    const lines: string[] = [];
    const server = makeApp({ latencyMs: 300, log: (line) => lines.push(line) }).listen(0);
    try {
      const { port } = server.address() as { port: number };
      const controller = new AbortController();
      const pending = fetch(`http://127.0.0.1:${String(port)}/api/models`, {
        signal: controller.signal,
      });
      setTimeout(() => {
        controller.abort();
      }, 50);
      await expect(pending).rejects.toThrow();
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(lines.map((l) => JSON.parse(l) as unknown)).toEqual([
        expect.objectContaining({ path: '/api/models', status: 499 }),
      ]);
    } finally {
      server.close();
    }
  });

  test('simulated latency delays the API but not healthz', async () => {
    const app = makeApp({ latencyMs: 120 });
    let started = performance.now();
    await request(app).get('/api/models').expect(200);
    expect(performance.now() - started).toBeGreaterThanOrEqual(110);
    started = performance.now();
    await request(app).get('/api/healthz').expect(200);
    expect(performance.now() - started).toBeLessThan(100);
  });

  test.each([
    [undefined, 0],
    ['150', 150],
    ['abc', 0],
    ['-5', 0],
    ['1.5', 0],
    ['99999', 0],
  ])('latencyFromEnv(%s) is %i', (text, ms) => {
    expect(latencyFromEnv(text)).toBe(ms);
  });

  test('the shared base stays frozen and unchanged after every endpoint', async () => {
    const { analysed } = baseSandbox();
    const fingerprint = JSON.stringify(analysed.dataset).length;
    const agent = request.agent(makeApp());
    // A write to a frozen object throws, which would be a 500: every call must be a 200.
    await agent.get('/api/models').expect(200);
    await agent.get(`${DEMO_FIT}&sort=name&order=desc`).expect(200);
    await agent.get('/api/parts/pt00003?model=bv-varde25&serial=31000').expect(200);
    await agent.get('/api/issues').expect(200);
    for (const issue of analysed.issues) await agent.get(`/api/issues/${issue.id}`).expect(200);
    await agent.post('/api/fixes/preview').send({ fixes: DEMO_FIXES }).expect(200);
    await agent.post('/api/fixes').send({ fixes: DEMO_FIXES }).expect(200);
    await agent.delete('/api/fixes').expect(200);

    // These only show that deepFreeze ran.
    expect(Object.isFrozen(analysed.dataset)).toBe(true);
    expect(Object.isFrozen(analysed.dataset.fitment)).toBe(true);
    expect(Object.isFrozen(analysed.dataset.fitment[0])).toBe(true);
    expect(Object.isFrozen(analysed.issues[0])).toBe(true);
    expect(JSON.stringify(analysed.dataset).length).toBe(fingerprint);
    expect(baseSandbox()).toBe(baseSandbox());
  });
});
