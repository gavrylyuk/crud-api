import http from 'http';

const PORT = process.env.PORT || 4000;

interface ApiResponse<T = unknown> {
  statusCode: number | undefined;
  data: T | null;
}

interface UserResponse {
  id: string;
  username: string;
  age: number;
  hobbies: string[];
}

interface ErrorResponse {
  message: string;
}

const makeRequest = <T = unknown>(method: string, path: string, body?: Record<string, unknown>): Promise<ApiResponse<T>> => {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';

      res.on('data', (chunk) => {
        data += chunk;
      });

      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          data: data ? JSON.parse(data) : null
        });
      });
    });

    req.on('error', reject);

    if (body) {
      req.write(JSON.stringify(body));
    }

    req.end();
  });
};

describe('User CRUD API Tests', () => {
  let createdUserId: string;

  test('Scenario 1: Complete CRUD workflow', async () => {
    const response = await makeRequest<UserResponse[]>('GET', '/api/users');
    expect(response.statusCode).toBe(200);
    expect(Array.isArray(response.data)).toBe(true);
    

    const newUser = {
      username: 'John Doe',
      age: 30,
      hobbies: ['reading', 'gaming']
    };

    const createResponse = await makeRequest<UserResponse>('POST', '/api/users', newUser);
    expect(createResponse.statusCode).toBe(201);
    expect(createResponse.data).toHaveProperty('id');
    expect(createResponse.data?.username).toBe(newUser.username);
    expect(createResponse.data?.age).toBe(newUser.age);
    expect(createResponse.data?.hobbies).toEqual(newUser.hobbies);
    
    createdUserId = createResponse.data?.id || '';

    const getResponse = await makeRequest<UserResponse>('GET', `/api/users/${createdUserId}`);
    expect(getResponse.statusCode).toBe(200);
    expect(getResponse.data?.id).toBe(createdUserId);
    expect(getResponse.data?.username).toBe(newUser.username);

    const updatedData = {
      username: 'Jane Doe',
      age: 31,
      hobbies: ['reading', 'gaming', 'cooking']
    };

    const updateResponse = await makeRequest<UserResponse>('PUT', `/api/users/${createdUserId}`, updatedData);
    expect(updateResponse.statusCode).toBe(200);
    expect(updateResponse.data?.id).toBe(createdUserId);
    expect(updateResponse.data?.username).toBe(updatedData.username);
    expect(updateResponse.data?.age).toBe(updatedData.age);
    expect(updateResponse.data?.hobbies).toEqual(updatedData.hobbies);

    const deleteResponse = await makeRequest('DELETE', `/api/users/${createdUserId}`);
    expect(deleteResponse.statusCode).toBe(204);

    const notFoundResponse = await makeRequest<ErrorResponse>('GET', `/api/users/${createdUserId}`);
    expect(notFoundResponse.statusCode).toBe(404);
    expect(notFoundResponse.data?.message).toBe('User not found');
  });

  test('Scenario 2: Invalid UUID handling', async () => {
    let response = await makeRequest<ErrorResponse>('GET', '/api/users/invalid-uuid');
    expect(response.statusCode).toBe(400);
    expect(response.data?.message).toContain('Invalid userId');

    response = await makeRequest<ErrorResponse>('PUT', '/api/users/invalid-uuid', { username: 'Test' });
    expect(response.statusCode).toBe(400);
    expect(response.data?.message).toContain('Invalid userId');

    response = await makeRequest<ErrorResponse>('DELETE', '/api/users/invalid-uuid');
    expect(response.statusCode).toBe(400);
    expect(response.data?.message).toContain('Invalid userId');
  });

  test('Scenario 3: Missing required fields', async () => {
    let response = await makeRequest<ErrorResponse>('POST', '/api/users', {
      age: 25,
      hobbies: ['swimming']
    });
    expect(response.statusCode).toBe(400);
    expect(response.data?.message).toContain('Missing required fields');

    response = await makeRequest<ErrorResponse>('POST', '/api/users', {
      username: 'Test User',
      hobbies: ['swimming']
    });
    expect(response.statusCode).toBe(400);

    response = await makeRequest<ErrorResponse>('POST', '/api/users', {
      username: 'Test User',
      age: 25
    });
    expect(response.statusCode).toBe(400);
  });

  test('Scenario 4: Non-existing endpoint', async () => {
    const response = await makeRequest<ErrorResponse>('GET', '/api/non-existing-endpoint');
    expect(response.statusCode).toBe(404);
    expect(response.data?.message).toBe('Endpoint not found');
  });

  test('Scenario 5: Non-existing user operations', async () => {
    const nonExistingId = '123e4567-e89b-12d3-a456-426614174000';

    let response = await makeRequest<ErrorResponse>('GET', `/api/users/${nonExistingId}`);
    expect(response.statusCode).toBe(404);

    response = await makeRequest<ErrorResponse>('PUT', `/api/users/${nonExistingId}`, {
      username: 'Test'
    });
    expect(response.statusCode).toBe(404);

    response = await makeRequest<ErrorResponse>('DELETE', `/api/users/${nonExistingId}`);
    expect(response.statusCode).toBe(404);
  });
});

// End of tests