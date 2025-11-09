import { server } from '../server';

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    if (!server.listening) {
      server.listen(4000, () => {
        console.log('Test server started on port 4000');
        resolve();
      });
    } else {
      resolve();
    }
  });
});

afterAll(async () => {
  await new Promise<void>((resolve) => {
    if (server.listening) {
      server.close(() => {
        console.log('Test server closed');
        resolve();
      });
    } else {
      resolve();
    }
  });
});