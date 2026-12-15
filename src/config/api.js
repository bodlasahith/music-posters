// API configuration for development and production
const API_BASE_URL = process.env.NODE_ENV === "production" ? "/api" : "http://localhost:3001/api";

export const API_ENDPOINTS = {
  GET_USER: `${API_BASE_URL}/get-user`,
  ADD_POSTER: `${API_BASE_URL}/add-poster`,
  DELETE_POSTER: `${API_BASE_URL}/delete-poster`,
  SPOTIFY_TOKEN: `${API_BASE_URL}/spotify-token`,
};

export default API_BASE_URL;
