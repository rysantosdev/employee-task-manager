export function apiError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.type === 'entity.parse.failed' || error instanceof URIError) {
    return res.status(400).json({ error: 'The request contains invalid JSON or URL encoding.' });
  }
  if (error.status === 400) return res.status(400).json({ error: 'The request body is invalid.' });
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'The request body is too large.' });
  }
  if (error.status === 415) {
    return res.status(415).json({ error: 'The request encoding is unsupported.' });
  }
  if (error.status === 404) return res.status(404).json({ error: 'Resource not found.' });
  console.error('Request failed:', error.code ?? error.name);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}
