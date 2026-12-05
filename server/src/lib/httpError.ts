// An error with an HTTP status and one of the error codes listed in docs/api.md.
// Throw it anywhere in a route or service; the error handler turns it into JSON.
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
