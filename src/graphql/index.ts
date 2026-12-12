import {
  GraphQLID,
  GraphQLObjectType,
  GraphQLSchema,
  GraphQLNonNull,
  GraphQLString,
  GraphQLBoolean,
} from "graphql";
import { createHandler } from "graphql-http/lib/use/express";
import { GQLUserType } from "../app/user/graphql/user.type";
import { userResolver } from "../app/user/graphql/user.resolver";
import { addPostResolver, GQLPostType } from "../app/post/graphql";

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
const mutation: GraphQLObjectType = new GraphQLObjectType({
  name: "RootMutation",
  fields: {
    addPost: {
      type: GQLPostType,
      args: {
        content: { type: new GraphQLNonNull(GraphQLString) },
        allowComments: { type: GraphQLBoolean },
      },
      resolve: addPostResolver,
    },
    updatePost: {
      type: GraphQLString,
      args: {},
      resolve: () => {},
    },
  },
});
export const schema = new GraphQLSchema({
  query: query,
  mutation: mutation,
});

export const GQLHandler = createHandler({ schema });
