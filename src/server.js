import 'dotenv/config';
import { ApolloServer } from '@apollo/server';
import { startStandaloneServer } from '@apollo/server/standalone';
import { GraphQLError } from 'graphql';
import { typeDefs } from './schema.js';
import { resolvers } from './resolvers.js';
import { isAuthorized } from './auth.js';

const PORT = Number(process.env.PORT || 4000);
const API_TOKEN = process.env.API_TOKEN;

if (!API_TOKEN) {
  console.error(
    '✖ API_TOKEN is not set. Copy .env.example to .env and set a real API_TOKEN value.'
  );
  process.exit(1);
}

const server = new ApolloServer({ typeDefs, resolvers });

const { url } = await startStandaloneServer(server, {
  listen: { port: PORT },
  context: async ({ req }) => {
    if (!isAuthorized(req)) {
      throw new GraphQLError('Unauthenticated: a valid Bearer token is required', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    return {};
  },
});

console.log(`🚀 GraphQL API ready at ${url}`);
console.log('   Endpoint: ' + url);
console.log('   Example:');
// Note: the token is intentionally NOT printed (avoids leaking it to logs).
console.log('     curl -H "Authorization: Bearer <your-token>" \\');
console.log(`          -H "Content-Type: application/json" \\`);
console.log(`          -d '{"query":"{ node(nodeId: \\"6297172e70a0c165b989cd10\\") { _id name } }"}' ${url}`);
