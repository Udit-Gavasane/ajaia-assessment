// An error whose message is meant for the user. Everything else is answered with a plain "500".
export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
