import { DeleteResult, HydratedDocument, Model, QueryFilter, QueryOptions, Types, UpdateQuery } from "mongoose";
// Repository Design Pattern
export abstract class AbstractRepository<T> {
  protected constructor(private readonly model: Model<T>) {}

  async create(data: T) : Promise<HydratedDocument<T>> {
    return await this.model.create(data);
  }
  async update(
    filter: QueryFilter<T>,
    newData: UpdateQuery<Partial<T>>,
    options?: QueryOptions<T>,
  ): Promise<HydratedDocument<T> | null> {
    return this.model.findOneAndUpdate(filter, newData, options);
  }
  async delete(filter: QueryFilter<T>) : Promise<DeleteResult> {
    return this.model.deleteOne(filter);
  }
  async findOne(filter: QueryFilter<T>, projection?: Record<string, unknown>, options?: QueryOptions<T>): Promise<HydratedDocument<T> | null> {
    return this.model.findOne(filter, projection, options);
  }
  async find(filter: QueryFilter<T>, projection?: Record<string, unknown>, options?: QueryOptions<T>): Promise<HydratedDocument<T>[] | null> {
    return this.model.find(filter, projection, options);
  }
}
