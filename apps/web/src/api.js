import axios from 'axios';
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000', // Need to change the 'VITE_API_URL' to the website API 
  withCredentials: true,
});
