import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { IBlockList } from "../interface";
import { BlockListModel } from "../model/block-list.model";

export class BlockListRepository extends AbstractRepository<IBlockList> {
  constructor() {
    super(BlockListModel);
  }
}
