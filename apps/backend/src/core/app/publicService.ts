/**
 * What a module publishes of a service to other modules: everything but its data access. Another
 * module calls the service's methods; its repository, pool and transaction manager stay inside the
 * owning module, so the compiler refuses `<other module>.service.repository.…`.
 */
export type PublicService<T> = Omit<T, "repository" | "db" | "transactionManager">;
