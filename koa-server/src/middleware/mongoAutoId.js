const mongoose = require('mongoose');

const CounterSchema = new mongoose.Schema({
  name: {
    type: String,
    default: '',
  },
  seq: {
    type: Number,
    default: 0,
  },
});

const CounterModel = mongoose.model('IdCounter', CounterSchema);

module.exports = {
  schema: CounterSchema,
  model: CounterModel,
  hook: async (schema, {
    business, startsAt = 1, step = 1,
  } = {}) => {
    // mongoose 7 起，async 钩子不再接收 next：靠 Promise 的 resolve/reject 表达成功与失败。
    // 原来写成 `async function (next)` 会在运行时报 "next is not a function"。
    // eslint-disable-next-line func-names
    schema.pre('save', async function () {
      if (!this.isNew) return;
      let counter = await CounterModel.findOneAndUpdate({
        name: business,
      }, {
        $inc: {
          seq: step,
        },
      }, {
        returnDocument: 'after',
      });
      if (!counter) {
        counter = await CounterModel.create({
          name: business,
          seq: startsAt,
        });
      }
      this.id = counter.seq;
    });
  },
};
