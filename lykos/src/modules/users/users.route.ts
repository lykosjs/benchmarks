import type { RiserBob } from 'riser-bob';
import { AuthMiddleware } from 'riser-bob';
import { UsersController } from './users.controller';

export class UsersRouter {
  constructor(
    private readonly bob: RiserBob,
    private readonly controller: UsersController,
    private readonly authMiddleware: AuthMiddleware,
  ) {}

  register(): void {
    // Public routes
    this.bob.spongGet('/api/users', this.controller.findAll);
    this.bob.spongGet('/api/users/:id', this.controller.findOne);

    // Protected routes
    this.bob.spongPost(
      '/api/users',
      this.controller.create,
      this.authMiddleware.middleware,
    );

    this.bob.spongPut(
      '/api/users/:id',
      this.controller.update,
      this.authMiddleware.middleware,
    );

    this.bob.spongDelete(
      '/api/users/:id',
      this.controller.delete,
      this.authMiddleware.middleware,
    );
  }
}
