import {
  GraphQLBoolean,
  GraphQLID,
  GraphQLInt,
  GraphQLObjectType,
  GraphQLString,
} from "graphql";

export const GQLUserType = new GraphQLObjectType({
  name: "UserQuery",
  fields: {
    id: { type: GraphQLID, resolve: (user: any) => user._id },
    userName: { type: GraphQLString },
    gender: { type: GraphQLInt },
    email: { type: GraphQLString },
    profilePicUrl: { type: GraphQLString },
    isVerified: { type: GraphQLBoolean },
    twoStepVerification: { type: GraphQLBoolean },
    createdAt: { type: GraphQLString },
    updatedAt: { type: GraphQLString },
  },
});
