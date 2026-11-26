import type { SpongHandler } from 'riser-bob';

export class UsersController {
  readonly create: SpongHandler = async (spongReq, spongRes) => {
    // TODO: Implement creation logic.
  };

  readonly findAll: SpongHandler = async (spongReq, spongRes) => {
    // TODO: Implement fetching all records.
  };

  readonly findOne: SpongHandler = async (spongReq, spongRes) => {
    // TODO: Implement fetching a record by ID.
  };

  readonly update: SpongHandler = async (spongReq, spongRes) => {
    // TODO: Implement updating a record.
  };

  readonly delete: SpongHandler = async (spongReq, spongRes) => {
    // TODO: Implement deleting a record.
  };

  verifyToken(token: string) {
    // TODO: Implement token verification.
    return null;
  }
}
