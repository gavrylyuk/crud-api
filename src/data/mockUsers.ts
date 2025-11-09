import { v4 as uuidv4 } from 'uuid';

export interface User {
  id: string;
  username: string;
  age: number;
  hobbies: string[];
}

const mockData: User[] = [
  {
    id: uuidv4(),
    username: 'Alice Johnson',
    age: 28,
    hobbies: ['photography', 'hiking', 'reading']
  },
  {
    id: uuidv4(),
    username: 'Bob Smith',
    age: 35,
    hobbies: ['gaming', 'cooking']
  },
  {
    id: uuidv4(),
    username: 'Charlie Brown',
    age: 42,
    hobbies: ['gardening', 'chess', 'painting', 'cycling']
  },
  {
    id: uuidv4(),
    username: 'Diana Prince',
    age: 31,
    hobbies: ['martial arts', 'travel']
  },
  {
    id: uuidv4(),
    username: 'Ethan Hunt',
    age: 39,
    hobbies: ['rock climbing', 'parkour', 'skydiving']
  }
];

export const getInitialUsers = (): User[] => {
  return process.env.NODE_ENV === 'production' ? [] : [...mockData];
};