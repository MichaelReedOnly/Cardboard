export class SessionError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'SessionError';
    this.status = status;
  }
}

/**
 * Returns the authenticated Clerk user ID for a Node request.
 * Callers translate SessionError into an HTTP response.
 */
export function createSessionVerifier(clerkClient, origin, oauthClientId) {
  return async function requireUserId(req, {allowOAuthRead = false} = {}) {
    const authorization = req.headers.authorization;
    if (typeof authorization !== 'string' || !/^Bearer \S+$/i.test(authorization)) {
      throw new SessionError(401, 'Sign-in required');
    }
    if (!clerkClient) {
      throw new SessionError(503, 'Clerk server verification is not configured');
    }

    const acceptOAuth = allowOAuthRead && Boolean(oauthClientId);
    let auth;
    try {
      const request = new Request(new URL(req.url, origin), {
        headers: {authorization},
      });
      const session = await clerkClient.authenticateRequest(request, {
        authorizedParties: [origin],
        acceptsToken: acceptOAuth ? ['session_token', 'oauth_token'] : 'session_token',
      });
      auth = session.isAuthenticated ? session.toAuth() : null;
    } catch {
      throw new SessionError(503, 'Clerk session verification is unavailable');
    }
    if (auth?.tokenType === 'oauth_token') {
      if (!acceptOAuth || auth.clientId !== oauthClientId || !Array.isArray(auth.scopes) || !auth.scopes.includes('cardboard:read')) {
        throw new SessionError(403, 'OAuth access is not permitted for this workspace operation');
      }
    }
    if (typeof auth?.userId === 'string' && auth.userId.length > 0) return auth.userId;
    throw new SessionError(401, 'Invalid or expired session');
  };
}
