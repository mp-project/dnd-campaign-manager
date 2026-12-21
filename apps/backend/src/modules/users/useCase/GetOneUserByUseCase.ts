import { z } from "zod";

import { uuidDto } from "#core/http/dto";
import { UserBaseSchema } from "#src/modules/users/domain/dto/BaseUsersDto";
import { UsersService } from "#src/modules/users/service/UsersService";

const GetOneUserBySchema = z.union([
  z.strictObject({ userId: uuidDto }),
  UserBaseSchema.pick({ email: true }),
]);

type GetOneUserByDto = z.input<typeof GetOneUserBySchema>;

/**
 * Internal lookup for other modules; returns the row, not a response DTO.
 */
export class GetOneUserByUseCase {
  constructor(private readonly usersService: UsersService) {}

  execute(input: GetOneUserByDto) {
    const query = GetOneUserBySchema.parse(input);

    return this.usersService.getOneBy(query);
  }
}
