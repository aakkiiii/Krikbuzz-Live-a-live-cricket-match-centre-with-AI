export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  if (error?.code === 11000 && error?.keyPattern?.email) {
    return res.status(409).json({ error: 'Email is already registered' });
  }
  if (error?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  const status = Number.isInteger(error?.status) ? error.status : 500;
  const message = status < 500 ? error.message : 'Internal server error';
  if (status >= 500) console.error(error);
  return res.status(status).json({ error: message });
}
