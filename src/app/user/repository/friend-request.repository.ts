import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { IFriendRequest } from "../interface";
import { FriendRequestModel } from "../model/request.model";

export class FriendRequestRepository extends AbstractRepository<IFriendRequest> {
  constructor(){
    super(FriendRequestModel);
  }
}