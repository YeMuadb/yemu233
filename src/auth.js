/**
 * Bearer token authentication.
 *
 * Accepts only:  Authorization: Bearer <token>
 * Rejects:       missing header, wrong scheme (e.g. "Basic xxx"),
 *                missing token, or a token that does not match API_TOKEN.
 */
export function extractBearerToken(authorization) {
  if (!authorization || typeof authorization !== 'string') return null;
  const parts = authorization.trim().split(/\s+/);
  const [scheme, token] = parts;
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token || parts.length > 2) {
    return null;
  }
  return token;
}

export function isAuthorized(req) {
  const token = extractBearerToken(req.headers?.authorization);
  return Boolean(token) && token === process.env.API_TOKEN;
}
