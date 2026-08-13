/**
 * Resolvers.
 *
 * Query.node stays minimal; all association logic lives in field resolvers.
 * Fields whose JSON name already matches the schema (e.g. _id, name,
 * description, createdAt, platforms) are served by GraphQL default resolvers.
 */
import {
  findActionsByIds,
  findNodeById,
  findNodesByCompositeIds,
  findResourceTemplateById,
  findResponsesByIds,
  findTriggerById,
} from './dataLoader.js';
import { JSONScalar, Long } from './schema.js';

export const resolvers = {
  Long,
  JSON: JSONScalar,

  Query: {
    node: (_parent, { nodeId }) => findNodeById(nodeId),
  },

  NodeObject: {
    trigger: (node) => (node.triggerId ? findTriggerById(node.triggerId) : null),
    responses: (node) => findResponsesByIds(node.responseIds),
    actions: (node) => findActionsByIds(node.actionIds),
    // node.parentIds stores compositeIds in this datasource.
    parents: (node) => findNodesByCompositeIds(node.parentIds),
  },

  Trigger: {
    resourceTemplate: (trigger) =>
      trigger.resourceTemplateId ? findResourceTemplateById(trigger.resourceTemplateId) : null,
  },

  Action: {
    resourceTemplate: (action) =>
      action.resourceTemplateId ? findResourceTemplateById(action.resourceTemplateId) : null,
  },

  ResponseLocaleGroup: {
    // The datasource calls this field `localeGroup`.
    localeGroupId: (localeGroup) => localeGroup.localeGroup ?? null,
  },
};
