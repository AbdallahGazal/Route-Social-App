"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GQLHandler = exports.schema = void 0;
const graphql_1 = require("graphql");
const express_1 = require("graphql-http/lib/use/express");
const user_type_1 = require("../app/user/graphql/user.type");
const user_resolver_1 = require("../app/user/graphql/user.resolver");
const query = new graphql_1.GraphQLObjectType({
    name: "RootQuery",
    fields: {
        user: {
            type: user_type_1.GQLUserType,
            args: { id: { type: new graphql_1.GraphQLNonNull(graphql_1.GraphQLID) } },
            resolve: user_resolver_1.userResolver,
        },
    },
});
exports.schema = new graphql_1.GraphQLSchema({
    query: query,
});
exports.GQLHandler = (0, express_1.createHandler)({ schema: exports.schema });
