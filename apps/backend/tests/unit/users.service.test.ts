import type { AppDatabase, TransactionManager } from "#core/db/pool";
import type { UsersRepository } from "#src/modules/users/domain/repository/UsersRepository";
import { UsersService } from "#src/modules/users/service/UsersService";
import { UpdateMeUseCase } from "#src/modules/users/useCase/UpdateMeUseCase";
import { UpdateMeSchema } from "#src/modules/users/domain/dto/UpdateMeDto";

function buildServiceWithRepository(repository: Partial<UsersRepository>) {
  const tx: TransactionManager = {
    inTransaction: async (work) => work({} as unknown as AppDatabase),
  };

  return new UsersService({} as AppDatabase, tx, repository as UsersRepository);
}

describe("users use cases", () => {
  it("rejects an email in the profile patch and passes the display name on", async () => {
    expect(UpdateMeSchema.safeParse({ email: "new@example.test" }).success).toBe(false);

    const updateProfile = jest.fn().mockResolvedValue({
      id: "22222222-2222-4222-8222-222222222222",
      version: 2,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
      createdBy: null,
      updatedBy: null,
      email: "new.email@example.test",
      displayName: "User",
      systemRole: "USER",
      status: "ACTIVE",
      emailVerifiedAt: null,
      lastLoginAt: null,
    });

    const repository: Partial<UsersRepository> = {
      findById: jest.fn().mockResolvedValue({
        id: "22222222-2222-4222-8222-222222222222",
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        createdBy: null,
        updatedBy: null,
        email: "old@example.test",
        displayName: "User",
        systemRole: "USER",
        status: "ACTIVE",
        emailVerifiedAt: new Date(),
        lastLoginAt: null,
      }),
      updateProfile,
      findAggregate: jest.fn().mockResolvedValue({
        user: {
          id: "22222222-2222-4222-8222-222222222222",
          version: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          createdBy: null,
          updatedBy: null,
          email: "new.email@example.test",
          displayName: "User",
          systemRole: "USER",
          status: "ACTIVE",
          emailVerifiedAt: null,
          lastLoginAt: null,
        },
        settings: {
          id: "33333333-3333-4333-8333-333333333333",
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          createdBy: null,
          updatedBy: null,
          userId: "22222222-2222-4222-8222-222222222222",
          locale: "de",
          timezone: "UTC",
          reducedMotion: false,
          fontScale: 100,
          sidebarCollapsed: false,
          seasonalDecor: true,
        },
      }),
    };

    const service = buildServiceWithRepository(repository);

    await new UpdateMeUseCase(service).execute(
      {
        actorId: "22222222-2222-4222-8222-222222222222",
        systemRole: "USER",
      },
      {
        displayName: "New Name",
      },
    );

    expect(updateProfile).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        patch: { displayName: "New Name" },
      }),
    );
  });
});
