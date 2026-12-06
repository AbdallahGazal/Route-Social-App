import {
  GraphQLID,
  GraphQLObjectType,
  GraphQLString,
  GraphQLInt,
  GraphQLBoolean,
  GraphQLSchema,
  GraphQLNonNull,
} from "graphql";
import { createHandler } from "graphql-http/lib/use/express";
import { GQLUserType } from "../app/user/graphql/user.type";
import { userResolver } from "../app/user/graphql/user.resolver";

const query: GraphQLObjectType = new GraphQLObjectType({
  name: "RootQuery",
  fields: {
    user: {
      type: GQLUserType,
      args: { id: { type: new GraphQLNonNull(GraphQLID) } },
      resolve: userResolver,
    },
  },
});
export const schema = new GraphQLSchema({
  query: query,
});

export const GQLHandler = createHandler({ schema });
