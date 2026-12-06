"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FriendRequestRepository = void 0;
const abstract_repository_1 = require("../../../lib/db/abstract.repository");
const request_model_1 = require("../model/request.model");
class FriendRequestRepository extends abstract_repository_1.AbstractRepository {
    constructor() {
        super(request_model_1.FriendRequestModel);
    }
}
exports.FriendRequestRepository = FriendRequestRepository;
