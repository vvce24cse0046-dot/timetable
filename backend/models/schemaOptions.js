// Shared options: hide Mongo's _id and __v so the frontend only sees our own "id".
module.exports = {
  versionKey: false,
  minimize: false,
  toJSON: {
    transform: (doc, ret) => {
      delete ret._id;
      delete ret.key;
      return ret;
    }
  }
};