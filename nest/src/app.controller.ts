import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { AuthGuard } from './auth.guard.js';
import type { AuthenticatedRequest } from './auth.guard.js';

/* ------------------------------ shared data ------------------------------ */

interface Item {
  id: number;
  name: string;
  email: string;
  active: boolean;
  score: number;
  tags: string[];
}

interface LargeItem extends Item {
  bio: string;
}

const BIO =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. ' +
  'Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. ' +
  'Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.';

const makeItem = (i: number): Item => ({
  id: i,
  name: `user_${i}`,
  email: `user_${i}@example.com`,
  active: i % 2 === 0,
  score: i * 3.5,
  tags: ['a', 'b', 'c'],
});

const PAYLOAD: { items: Item[] } = {
  items: Array.from({ length: 50 }, (_, i) => makeItem(i)),
};

const LARGE_PAYLOAD: { items: LargeItem[] } = {
  items: Array.from({ length: 1000 }, (_, i) => ({ ...makeItem(i), bio: BIO })),
};

function fib(n: number): number {
  return n < 2 ? n : fib(n - 1) + fib(n - 2);
}

/* ------------------------------- validation ------------------------------ */

export class ValidateDto {
  @IsString()
  @Length(2, 50)
  name!: string;

  @IsEmail()
  email!: string;

  @IsNumber()
  @Min(18)
  @Max(99)
  age!: number;

  @IsIn(['user', 'admin', 'moderator'])
  role!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  tags?: string[];
}

// One shared pipe instance (not created per request).
const validationPipe = new ValidationPipe({
  errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
});

/* ------------------------------- controller ------------------------------ */

@Controller()
export class AppController {
  @Get()
  hello(): { message: string } {
    return { message: 'Hello World' };
  }

  @Get('json')
  json(): { items: Item[] } {
    return PAYLOAD;
  }

  @Get('large')
  large(): { items: LargeItem[] } {
    return LARGE_PAYLOAD;
  }

  @Get('compute')
  compute(): { result: number } {
    return { result: fib(25) };
  }

  @Get('users/:id')
  user(@Param('id') id: string): { id: string; name: string } {
    return { id, name: `user_${id}` };
  }

  @Get('users/:userId/posts/:postId')
  post(
    @Param('userId') userId: string,
    @Param('postId') postId: string,
  ): { userId: string; postId: string } {
    return { userId, postId };
  }

  @Get('jwt')
  @UseGuards(AuthGuard)
  jwt(@Req() req: AuthenticatedRequest): {
    authenticated: boolean;
    id: string;
    role: string;
  } {
    return {
      authenticated: true,
      id: req.user?.id ?? '',
      role: req.user?.role ?? '',
    };
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  validate(@Body(validationPipe) dto: ValidateDto): {
    valid: boolean;
    name: string;
    email: string;
  } {
    return { valid: true, name: dto.name, email: dto.email };
  }

  @Get('memory')
  memory(): { rssMB: number } {
    return {
      rssMB: Math.round((process.memoryUsage().rss / 1048576) * 10) / 10,
    };
  }
}
