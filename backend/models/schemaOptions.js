// Shared schema options:
//  - id:false     -> we use our own string "id" field, not Mongo's virtual id
//  - toJSON       -> hide Mongo's _id (and the "key" used by single-document collections)
module.exports = {
  versionKey: false,
  minimize: false,
  id: false,
  toJSON: {
    transform: (doc, ret) => {
      delete ret._id;
      delete ret.key;
      return ret;
    }
  }
};
