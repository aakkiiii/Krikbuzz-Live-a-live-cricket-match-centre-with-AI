import axios from 'axios';

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL ?? '/api', timeout: 8000 });

export async function login(email, password) {
  const { data } = await api.post('/auth/login', { email, password });
  return data;
}

export async function signup(email, password, name) {
  const { data } = await api.post('/auth/signup', { email, password, name });
  return data;
}
