const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('@/app');

const createAuthToken = (userId = '507f1f77bcf86cd799439011') =>
  jwt.sign({ id: userId }, process.env.JWT_SECRET, { expiresIn: '1h' });

const mockAuthenticatedAdmin = (token, userId = '507f1f77bcf86cd799439011') => {
  const Admin = mongoose.model('Admin');
  const AdminPassword = mongoose.model('AdminPassword');

  jest.spyOn(Admin, 'findOne').mockResolvedValue({
    _id: userId,
    email: 'admin@example.com',
    enabled: true,
    removed: false,
  });

  jest.spyOn(AdminPassword, 'findOne').mockResolvedValue({
    user: userId,
    loggedSessions: [token],
    removed: false,
  });
};

describe('Client API Endpoints', () => {
  test('GET /api/client/read/:id returns 200 with client document', async () => {
    const token = createAuthToken();
    mockAuthenticatedAdmin(token);

    const mockClient = {
      _id: '507f1f77bcf86cd799439022',
      name: 'Acme Corp',
      email: 'contact@acme.com',
      removed: false,
    };

    const Client = mongoose.model('Client');
    jest.spyOn(Client, 'findOne').mockReturnValue({
      exec: jest.fn().mockResolvedValue(mockClient),
    });

    const res = await request(app)
      .get(`/api/client/read/${mockClient._id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.result).toEqual(mockClient);
  });

  test('GET /api/client/read/:id returns 404 when client is not found', async () => {
    const token = createAuthToken();
    mockAuthenticatedAdmin(token);

    const Client = mongoose.model('Client');
    jest.spyOn(Client, 'findOne').mockReturnValue({
      exec: jest.fn().mockResolvedValue(null),
    });

    const res = await request(app)
      .get('/api/client/read/507f1f77bcf86cd799439099')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('GET /api/client/list returns paginated client list', async () => {
    const token = createAuthToken();
    mockAuthenticatedAdmin(token);

    const mockClients = [{ _id: '1', name: 'Acme Corp' }];
    const Client = mongoose.model('Client');

    jest.spyOn(Client, 'find').mockReturnValue({
      skip: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      sort: jest.fn().mockReturnThis(),
      populate: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue(mockClients),
    });
    jest.spyOn(Client, 'countDocuments').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/client/list')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.result).toEqual(mockClients);
    expect(res.body.pagination).toEqual({ page: 1, pages: 1, count: 1 });
  });
});
