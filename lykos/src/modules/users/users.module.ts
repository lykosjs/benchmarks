import type { RiserBob } from 'riser-bob';
import { AuthMiddleware } from 'riser-bob';
import { UsersController } from './users.controller';
import { UsersRouter } from './users.route';

export class UsersModule {
  register(bob: RiserBob): void {
    const controller = new UsersController();

    const authMiddleware = new AuthMiddleware((token) =>
      controller.verifyToken(token),
    );

    const router = new UsersRouter(bob, controller, authMiddleware);

    router.register();
  }
}
