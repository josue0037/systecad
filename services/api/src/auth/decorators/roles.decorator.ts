import { SetMetadata } from '@nestjs/common';
import { Role } from '@compuzells/db';

export const ROLES_KEY = 'roles';

/** Restringe un endpoint a determinados roles. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);