import request from 'supertest';
import app from '../api/index.ts';

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

test('the Vercel Function serves the API with a Secure cookie', async () => {
  await request(app).get('/api/healthz').expect(200, { status: 'ok', version: 2 });
  const res = await request(app)
    .post('/api/fixes')
    .send({
      fixes: [{ kind: 'extend', issueId: 'gap.bv-varde25.fk001.30000-31999', rowId: 'r00281' }],
    })
    .expect(200);
  expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly; Secure; SameSite=Lax/);
});
