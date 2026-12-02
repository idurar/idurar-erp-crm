const request = require('supertest');
const app = require('@/app');

describe('Express App & Auth Middleware', () => {
  test('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/non-existent-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('returns 401 when accessing protected route without token', async () => {
    const res = await request(app).get('/api/client/list');

    expect(res.status).toBe(401);
    expect(res.body).toEqual(
      expect.objectContaining({
        success: false,
        jwtExpired: true,
      })
    );
  });

  test('returns 409 on POST /api/login with missing credentials', async () => {
    const res = await request(app).post('/api/login').send({});

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Invalid/Missing credentials.');
  });
});
