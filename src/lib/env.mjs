export function getEnv(key, fallback = undefined) {
  const value = process.env[key];
  return value === undefined || value === '' ? fallback : value;
}

export function getRequiredEnv(key) {
  const value = getEnv(key);

  if (value === undefined) {
    throw new Error(`Missing required environment variable: ${key}`);
  }

  return value;
}
