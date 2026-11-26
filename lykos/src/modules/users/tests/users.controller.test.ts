import { describe, expect, test } from 'bun:test';
import { UsersController } from '../users.controller';

describe('UsersController', () => {
  const controller = new UsersController();

  test('should create a controller instance', () => {
    expect(controller).toBeInstanceOf(UsersController);
  });

  test('should expose the expected handlers', () => {
    expect(typeof controller.create).toBe('function');
    expect(typeof controller.findAll).toBe('function');
    expect(typeof controller.findOne).toBe('function');
    expect(typeof controller.update).toBe('function');
    expect(typeof controller.delete).toBe('function');
  });
});
