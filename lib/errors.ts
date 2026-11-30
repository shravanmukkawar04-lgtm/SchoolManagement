/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(message: string, public fieldErrors: Record<string, string> = {}, public status = 400) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = (what: string) => new AppError(`${what} not found`, {}, 404);
export const forbidden = () => new AppError('You do not have permission to do this', {}, 403);
