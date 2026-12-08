/* ------------------------------------------------------------------ */
/* Reusable in-memory Mongoose mock                                   */
/*                                                                    */
/* Intercepts require('mongoose') so installer.ts and the core model  */
/* files it requires receive an in-memory mock instead of real        */
/* Mongoose (no database connection needed).                          */
/* ------------------------------------------------------------------ */

import Module from 'node:module';

/* Schema-aware mock: mongoose.model(name, schema) creates/caches a
   Model whose instances carry schema.methods (e.g. generateHash) and
   whose statics operate on a per-model in-memory store.              */
const createMockMongoose = () => {
  const cache = {};
  const schemaMethods = {};
  const schemaStatics = {};

  const model = (name, schema) => {
    if (schema) {
      schemaMethods[name] = schema.methods || {};
      schemaStatics[name] = schema.statics || {};
    }
    if (cache[name]) return cache[name];
    const store = [];

    const Model = function (doc) {
      const d = doc || {};
      Object.assign(this, d, { _id: d._id || `mock-${String(store.length + 1)}`, isNew: true });
      Object.assign(this, schemaMethods[name] || {});
      this.save = async function () {
        if (this.isNew) {
          store.push(this);
          this.isNew = false;
        }
        return this;
      };
      return this;
    };

    Model.countDocuments = async (filter = {}) => {
      if (filter && Object.keys(filter).length === 0) return store.length;
      return store.filter((doc) => Object.entries(filter).every(([k, v]) => doc[k] === v)).length;
    };
    Model.findOne = async (filter) =>
      store.find((doc) => Object.entries(filter).every(([k, v]) => doc[k] === v)) || null;
    Model.insertMany = async (docs) => {
      const created = docs.map((doc) => new Model(doc));
      await Promise.all(created.map((m) => m.save()));
      return created;
    };
    Model.deleteMany = async (filter = {}) => {
      if (filter && Object.keys(filter).length === 0) {
        const n = store.length;
        store.length = 0;
        return { deletedCount: n };
      }
      const kept = store.filter((doc) => !Object.entries(filter).every(([k, v]) => doc[k] === v));
      const deletedCount = store.length - kept.length;
      store.length = 0;
      store.push(...kept);
      return { deletedCount };
    };
    Model.deleteOne = async (filter) => {
      const idx = store.findIndex((doc) => Object.entries(filter).every(([k, v]) => doc[k] === v));
      if (idx === -1) return { deletedCount: 0 };
      store.splice(idx, 1);
      return { deletedCount: 1 };
    };
    Model.clear = async () => {
      store.length = 0;
    };
    Model.__store = store;

    Object.assign(Model, schemaStatics[name] || {});
    cache[name] = Model;
    return Model;
  };

  const mongoose = {
    model,
    Schema: function MockSchema() {
      this.methods = {};
      this.statics = {};
      this.query = {};
    },
    connection: {
      collection: () => {
        const docs = [];
        return {
          insertOne: async (doc) => {
            if (docs.some((d) => d._id === doc._id)) {
              const err = new Error('E11000 duplicate key');
              err.code = 11000;
              throw err;
            }
            docs.push(doc);
            return { acknowledged: true, insertedId: doc._id };
          },
          deleteOne: async (filter) => {
            const idx = docs.findIndex((d) => Object.entries(filter).every(([k, v]) => d[k] === v));
            if (idx === -1) return { deletedCount: 0 };
            docs.splice(idx, 1);
            return { deletedCount: 1 };
          },
          deleteMany: async () => {
            const n = docs.length;
            docs.length = 0;
            return { deletedCount: n };
          },
        };
      },
    },
    connect: async () => {},
    disconnect: async () => {},
    version: '8.0.0-mock',
  };
  mongoose.Schema.Types = { Mixed: 'Mixed' };

  return mongoose;
};

const mockMongoose = createMockMongoose();

/* Module._load interception is more reliable than require.cache (cache
   keys are resolved file paths, not directories).                    */
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'mongoose') return mockMongoose;
  return originalLoad.call(this, request, parent, isMain);
};

export { mockMongoose, originalLoad };
