import { GraphQLBoolean, GraphQLObjectType, GraphQLString } from "graphql";
import { GQLUserType } from "../../user/graphql/user.type";
export const GQLPostType = new GraphQLObjectType({
  name: "PostQuery",
  fields: {
    id: { type: GraphQLString },
    content: { type: GraphQLString },
    allowComments: { type: GraphQLBoolean },
    user: { type: GQLUserType },
  }
})