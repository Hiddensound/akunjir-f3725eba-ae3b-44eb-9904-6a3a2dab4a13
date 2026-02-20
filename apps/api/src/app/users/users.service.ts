import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserDto } from '@secure/data';
import { UserEntity } from './user.entity.js';
import { toUserDto } from './user.mapper.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  async findById(id: string): Promise<UserDto> {
    const user = await this.userRepo.findOne({ where: { id } });
    if (!user) throw new NotFoundException(`User ${id} not found`);
    return toUserDto(user);
  }

  /**
   * Raw entity lookup used by AuthService during login.
   * addSelect re-fetches passwordHash which is excluded by default.
   */
  async findEntityByEmail(email: string): Promise<UserEntity | null> {
    return this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email })
      .getOne();
  }

  /** Raw entity lookup used by JwtStrategy to validate the JWT sub claim. */
  async findEntityById(id: string): Promise<UserEntity | null> {
    return this.userRepo.findOne({ where: { id } });
  }

  async save(user: Partial<UserEntity>): Promise<UserEntity> {
    return this.userRepo.save(user as UserEntity);
  }
}
