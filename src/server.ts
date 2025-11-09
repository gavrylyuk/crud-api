import http from 'http';
import { v4 as uuidv4, validate as uuidValidate } from 'uuid';
import 'dotenv/config';
import { User, mockUsers, emptyUsers } from './data/mockUsers';

// In-memory database
// Use mockUsers for testing with data, or emptyUsers to start fresh
const users: User[] = [...mockUsers];
// const users: User[] = [...emptyUsers];


const PORT = process.env.PORT || 4000;

interface ErrorResponse {
  message: string;
}

type ResponseData = User | User[] | ErrorResponse;

const parseBody = (req: http.IncomingMessage): Promise<Record<string, unknown>> => {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
};

const sendResponse = (res: http.ServerResponse, statusCode: number, data: ResponseData) => {
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
};

const handleGetAllUsers = (res: http.ServerResponse) => {
  sendResponse(res, 200, users);
};

const handleGetUserById = (res: http.ServerResponse, userId: string) => {
  if (!uuidValidate(userId)) {
    sendResponse(res, 400, { message: 'Invalid userId (not a valid UUID)' });
    return;
  }

  const user = users.find(u => u.id === userId);
  if (!user) {
    sendResponse(res, 404, { message: 'User not found' });
    return;
  }

  sendResponse(res, 200, user);
};

const handleCreateUser = async (req: http.IncomingMessage, res: http.ServerResponse) => {
  try {
    const body = await parseBody(req);
    
    const { username, age, hobbies } = body;

    if (!username || age === undefined || !hobbies) {
      sendResponse(res, 400, { message: 'Missing required fields: username, age, hobbies' });
      return;
    }

    if (typeof username !== 'string' || typeof age !== 'number' || !Array.isArray(hobbies)) {
      sendResponse(res, 400, { message: 'Invalid field types' });
      return;
    }

    if (!hobbies.every((hobby): hobby is string => typeof hobby === 'string')) {
      sendResponse(res, 400, { message: 'Hobbies must be an array of strings' });
      return;
    }

    const newUser: User = {
      id: uuidv4(),
      username,
      age,
      hobbies
    };

    users.push(newUser);
    sendResponse(res, 201, newUser);
  } catch (error) {
    sendResponse(res, 400, { message: 'Invalid request body' });
  }
};

const handleUpdateUser = async (req: http.IncomingMessage, res: http.ServerResponse, userId: string) => {
  if (!uuidValidate(userId)) {
    sendResponse(res, 400, { message: 'Invalid userId (not a valid UUID)' });
    return;
  }

  const userIndex = users.findIndex(u => u.id === userId);
  if (userIndex === -1) {
    sendResponse(res, 404, { message: 'User not found' });
    return;
  }

  try {
    const body = await parseBody(req);
    const { username, age, hobbies } = body;

    if (username !== undefined && typeof username === 'string') {
      users[userIndex].username = username;
    }
    if (age !== undefined && typeof age === 'number') {
      users[userIndex].age = age;
    }
    if (hobbies !== undefined && Array.isArray(hobbies)) {
      if (hobbies.every((hobby): hobby is string => typeof hobby === 'string')) {
        users[userIndex].hobbies = hobbies;
      } else {
        sendResponse(res, 400, { message: 'Hobbies must be an array of strings' });
        return;
      }
    }

    sendResponse(res, 200, users[userIndex]);
  } catch (error) {
    sendResponse(res, 400, { message: 'Invalid request body' });
  }
};

const handleDeleteUser = (res: http.ServerResponse, userId: string) => {
  if (!uuidValidate(userId)) {
    sendResponse(res, 400, { message: 'Invalid userId (not a valid UUID)' });
    return;
  }

  const userIndex = users.findIndex(u => u.id === userId);
  if (userIndex === -1) {
    sendResponse(res, 404, { message: 'User not found' });
    return;
  }

  users.splice(userIndex, 1);
  res.writeHead(204);
  res.end();
};

const requestHandler = async (req: http.IncomingMessage, res: http.ServerResponse) => {
  try {
    const url = req.url || '';
    const method = req.method || '';

    const urlParts = url.split('?')[0].split('/').filter(Boolean);

    // Handle /api/users routes
    if (urlParts[0] === 'api' && urlParts[1] === 'users') {
      if (method === 'GET' && urlParts.length === 2) {
        handleGetAllUsers(res);
        return;
      }

      if (method === 'GET' && urlParts.length === 3) {
        handleGetUserById(res, urlParts[2]);
        return;
      }

      if (method === 'POST' && urlParts.length === 2) {
        await handleCreateUser(req, res);
        return;
      }

      if (method === 'PUT' && urlParts.length === 3) {
        await handleUpdateUser(req, res, urlParts[2]);
        return;
      }

      if (method === 'DELETE' && urlParts.length === 3) {
        handleDeleteUser(res, urlParts[2]);
        return;
      }
    }

    // Handle non-existing endpoints
    sendResponse(res, 404, { message: 'Endpoint not found' });
  } catch (error) {
    console.error('Server error:', error);
    sendResponse(res, 500, { message: 'Internal server error' });
  }
};

const server = http.createServer(requestHandler);

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

export { users, server };