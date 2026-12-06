"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AbstractRepository = void 0;
// Repository Design Pattern
class AbstractRepository {
    model;
    constructor(model) {
        this.model = model;
    }
    async create(data) {
        return await this.model.create(data);
    }
    async update(filter, newData, options) {
        return this.model.findOneAndUpdate(filter, newData, options);
    }
    async delete(filter) {
        return this.model.deleteOne(filter);
    }
    async findOne(filter, projection, options) {
        return this.model.findOne(filter, projection, options);
    }
    async find(filter, projection, options) {
        return this.model.find(filter, projection, options);
    }
}
exports.AbstractRepository = AbstractRepository;
