import cluster, { Worker } from 'cluster';
import { cpus } from 'os';
import http from 'http';
import { v4 as uuidv4, validate as uuidValidate } from 'uuid';
import 'dotenv/config';
import { User, mockUsers, emptyUsers } from './data/mockUsers';

const PORT = Number(process.env.PORT) || 4000;
const numWorkers = cpus().length - 1;

// Shared state across workers using messages
// Use mockUsers for testing with data, or emptyUsers to start fresh
let users: User[] = [...mockUsers];
// let users: User[] = [...emptyUsers];

interface StateUpdateMessage {
  type: 'STATE_UPDATE';
  data: User[];
}

interface GetStateMessage {
  type: 'GET_STATE';
}

interface StateSyncMessage {
  type: 'STATE_SYNC';
  data: User[];
}

type WorkerMessage = StateUpdateMessage | GetStateMessage | StateSyncMessage;

interface ErrorResponse {
  message: string;
}

type ResponseData = User | User[] | ErrorResponse;

if (cluster.isPrimary) {
  console.log(`Primary process ${process.pid} is running`);
  console.log(`Starting ${numWorkers} workers...`);

  const workers: Worker[] = [];
  let currentWorkerIndex = 0;

  for (let i = 0; i < numWorkers; i++) {
    const worker = cluster.fork({ WORKER_PORT: PORT + i + 1 });
    workers.push(worker);
    
    worker.on('message', (msg: WorkerMessage) => {
      if (msg.type === 'STATE_UPDATE') {
        users = msg.data;
        workers.forEach(w => {
          if (w.id !== worker.id) {
            w.send({ type: 'STATE_SYNC', data: users } as StateSyncMessage);
          }
        });
      } else if (msg.type === 'GET_STATE') {
        worker.send({ type: 'STATE_SYNC', data: users } as StateSyncMessage);
      }
    });
  }

  cluster.on('exit', (worker) => {
    console.log(`Worker ${worker.process.pid} died`);
    console.log('Starting a new worker...');
    const newWorker = cluster.fork({ WORKER_PORT: PORT + workers.length });
    workers.push(newWorker);
  });

  const loadBalancer = http.createServer((req, res) => {
    const workerPort = PORT + currentWorkerIndex + 1;
    currentWorkerIndex = (currentWorkerIndex + 1) % numWorkers;

    const options = {
      hostname: 'localhost',
      port: workerPort,
      path: req.url,
      method: req.method,
      headers: req.headers
    };

    const proxyReq = http.request(options, (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (error) => {
      console.error('Proxy error:', error);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Internal server error' }));
    });

    req.pipe(proxyReq);
  });

  loadBalancer.listen(PORT, () => {
    console.log(`Load balancer listening on port ${PORT}`);
  });

} else {
  // Worker process
  const WORKER_PORT = Number(process.env.WORKER_PORT);
  
  // Request state on startup
  if (process.send) {
    process.send({ type: 'GET_STATE' } as GetStateMessage);
  }

  // Listen for state updates
  process.on('message', (msg: WorkerMessage) => {
    if (msg.type === 'STATE_SYNC') {
      users = msg.data;
    }
  });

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

  const syncState = () => {
    if (process.send) {
      process.send({ type: 'STATE_UPDATE', data: users } as StateUpdateMessage);
    }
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

      // Validate hobbies array contains only strings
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
      syncState();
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
        // Validate hobbies array contains only strings
        if (hobbies.every((hobby): hobby is string => typeof hobby === 'string')) {
          users[userIndex].hobbies = hobbies;
        } else {
          sendResponse(res, 400, { message: 'Hobbies must be an array of strings' });
          return;
        }
      }

      syncState();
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
    syncState();
    res.writeHead(204);
    res.end();
  };

  const requestHandler = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    try {
      const url = req.url || '';
      const method = req.method || '';

      const urlParts = url.split('?')[0].split('/').filter(Boolean);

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

      sendResponse(res, 404, { message: 'Endpoint not found' });
    } catch (error) {
      console.error('Server error:', error);
      sendResponse(res, 500, { message: 'Internal server error' });
    }
  };

  const server = http.createServer(requestHandler);

  server.listen(WORKER_PORT, () => {
    console.log(`Worker ${process.pid} listening on port ${WORKER_PORT}`);
  });
}