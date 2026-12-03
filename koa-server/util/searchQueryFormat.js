// 排除既定的查询关键字
const dayjs = require('dayjs');

const rescape = require('@stdlib/utils-escape-regexp-string');
const mongoose = require('mongoose');
const {
  queryMap,
} = require('../config/dataMap');

module.exports = (ctx, Model, addOn = {}) => {
  const query = {};
  for (const i in ctx.query) {
    // time data handle
    if (i === 'createdAt') {
      // if timezone is not set, minus 8 hours to the date
      const date = ctx.query.createdAt;
      const start = dayjs(date).toDate();
      const end = dayjs(date).add(1, 'day').toDate();
      query.createdAt = {
        $gte: new Date(start),
        $lte: new Date(end),
      };
    } else if (i === 'updatedAt') {
      // if timezone is not set, minus 8 hours to the date
      const date = ctx.query.updatedAt;
      const start = dayjs(date).toDate();
      const end = dayjs(date).add(1, 'day').toDate();
      query.updatedAt = {
        $gte: start,
        $lte: end,
      };
    } else if (i === 'dateRange') {
      const [start, end] = ctx.query.dateRange;
      query.createdAt = {
        $gte: new Date(start),
        $lte: new Date(end),
      };
    } else if (ctx.query[i] && ctx.query[i] !== '' && ctx.query[i] !== null && ctx.query[i] !== 'null') {
      if (queryMap.findIndex((e) => e === i) === -1 && Model.schema.paths[i]) {
        if (Model.schema.paths[i].instance === 'Number') {
          query[i] = ctx.query[i];
        } else if (Model.schema.paths[i].instance === 'ObjectID') {
          query[i] = ctx.query[i];
        } else if (Model.schema.paths[i].instance === 'Date') {
          query[i] = {
            $gte: ctx.query[i],
          };
        } else if (Array.isArray(ctx.query[i]) || Model.schema.paths[i].instance === 'Array') {
          query[i] = {
            $in: ctx.query[i],
          };
        } else if (Model.schema.paths[i].instance === 'Boolean') {
          query[i] = ctx.query[i] === 'true';
        } else if (i === 'deleted') {
          query[i] = ctx.query[i] === 'true';
        } else {
          query[i] = {
            $regex: new RegExp(`${rescape(ctx.query[i].toString())}`, 'i'),
          };
        }
      }
    }
  }
  return { ...query, ...addOn };
};
