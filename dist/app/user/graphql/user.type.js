"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GQLUserType = void 0;
const graphql_1 = require("graphql");
exports.GQLUserType = new graphql_1.GraphQLObjectType({
    name: "UserQuery",
    fields: {
        id: { type: graphql_1.GraphQLID, resolve: (user) => user._id },
        userName: { type: graphql_1.GraphQLString },
        gender: { type: graphql_1.GraphQLInt },
        email: { type: graphql_1.GraphQLString },
        profilePicUrl: { type: graphql_1.GraphQLString },
        isVerified: { type: graphql_1.GraphQLBoolean },
        twoStepVerification: { type: graphql_1.GraphQLBoolean },
        createdAt: { type: graphql_1.GraphQLString },
        updatedAt: { type: graphql_1.GraphQLString },
    },
});
