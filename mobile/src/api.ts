import { createApiClient } from '../../packages/shared/apiClient';

// Configure EXPO_PUBLIC_API_URL in mobile/.env for LAN / staging devices.
const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';

let inMemoryToken: string | null = null;

export function setMobileAuthToken(token: string | null) {
  inMemoryToken = token;
}

export const mobileApi = createApiClient({
  baseUrl: API_BASE_URL,
  getToken: () => inMemoryToken,
});
