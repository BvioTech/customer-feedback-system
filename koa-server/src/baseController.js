/* eslint-disable global-require */

// 查询条件格式化
const searchQueryFormat = require('../util/searchQueryFormat');
// 分页方法 传递Model，查询条件
const pageHelper = require('../util/pageHelper');
const log = require('../util/log');

// 开发环境把真实错误回给调用方，生产环境只回通用文案。
// 之前所有 catch 都只回一句 Invalid entity，接口 400 时完全看不出原因。
// PUT 习惯把 id 放 body、DEL 习惯放 query，这里两种都认，省得调用方记错位置。
function resolveId(ctx) {
  const body = ctx.request.body || {};
  return body._id || body.id || ctx.params.id || ctx.query._id || ctx.query.id || null;
}

function failMessage(error, fallback) {
  if (process.env.NODE_ENV === 'production') return fallback;
  return (error && error.message) || fallback;
}

function getModelFromUrl(ctx) {
  const fileName = ctx.url.split('?')[0].split('/')[1];
  const model = require(`${__dirname}/package/${fileName}/model`);
  if (!model) {
    log.error('model not found');
    throw new Error('model not found');
  }
  return model;
}

module.exports = {
  async baseGetAll(ctx, Model, extendQuery, next) {
    if (!extendQuery) extendQuery = {};
    try {
      Model = Model || getModelFromUrl(ctx);
      const pageSize = ctx.query.pageSize * 1 || 10; // 默认一页10条
      const currentPage = ctx.query.currentPage * 1 || 1; // 默认第一页
      const skipPaging = ctx.query.skipPaging === 'true' || ctx.query.skipPaging === true;
      let query = searchQueryFormat(ctx, Model);
      if (ctx.query.dateRange && ctx.query.dateRange.length === 2) {
        const [start, end] = ctx.query.dateRange;
        query.createdAt = {
          $gte: new Date(start),
          $lte: new Date(end),
        };
      }
      const orgQuery = ctx.query;
      // eslint-disable-next-line prefer-const
      let { orderProp, orderAsc, populate = [] } = orgQuery;
      let orderBy = {};
      if (orgQuery.orderBy) {
        try {
          orderBy = JSON.parse(orgQuery.orderBy);
        } catch (error) {
          if (!orderProp) {
            orderBy = { sort_weight: 1, createdAt: -1 };
          }
        }
      }
      if (orderProp) {
        // eslint-disable-next-line prefer-destructuring
        if (orderProp.includes('.')) orderProp = orderProp.split('.')[0];
        orderBy[orderProp] = orderAsc === 'true' ? 1 : -1;
      }
      if (Object.keys(orderBy).length === 0) {
        orderBy = { sort_weight: 1, createdAt: -1 };
      }
      if (populate && !(populate instanceof Array)) {
        populate = populate.split(',');
      }
      query = {
        ...query,
        ...extendQuery,
      };
      const pageBean = await pageHelper(
        Model,
        query,
        currentPage,
        pageSize,
        orderBy,
        populate,
        [],
        false,
        skipPaging,
      );
      ctx.success(pageBean);
    } catch (error) {
      log.error(error);
      ctx.error(400, failMessage(error, 'Invalid entity'));
    }
  },

  async baseGetById(ctx, Model, next) {
    try {
      Model = Model || getModelFromUrl(ctx);
      const { id } = ctx.params;
      let { populate = [] } = ctx.query;
      if (populate && !(populate instanceof Array)) {
        populate = [populate];
      }
      const record = await Model.findById(id).populate(populate);
      ctx.success(record);
    } catch (error) {
      log.error(error);
      ctx.error(400, failMessage(error, 'Invalid id'));
    }
  },

  async basePost(ctx, Model, next) {
    try {
      Model = Model || getModelFromUrl(ctx);
      const { body } = ctx.request;
      if (body instanceof Array) {
        for (let i = 0; i < body.length; i += 1) {
          const model = new Model(
            {
              ...body[i],
              createdBy: ctx.user._id ? ctx.user._id : null,
              updatedBy: ctx.user._id ? ctx.user._id : null,
            },
            false,
          );
          // eslint-disable-next-line no-await-in-loop
          await model.save();
        }
        ctx.success(body.length);
      } else {
        const model = new Model(
          {
            ...ctx.request.body,
            createdBy: ctx.user._id ? ctx.user._id : null,
            updatedBy: ctx.user._id ? ctx.user._id : null,
          },
          false,
        );
        const record = await model.save();
        ctx.success(record);
      }
    } catch (error) {
      log.error(error);
      if (error.message && error.message.indexOf('duplicate key error') > -1) {
        ctx.error(400, '无法插入重复数据');
      } else {
        ctx.error(400, failMessage(error, 'Invalid entity'));
      }
    }
  },
  async basePut(ctx, Model, next) {
    try {
      Model = Model || getModelFromUrl(ctx);
      const { body } = ctx.request;
      if (body instanceof Array) {
        // 这里原本是 forEach 里发请求不 await，响应会早于写入完成
        await Promise.all(body.map((row) => Model.findByIdAndUpdate(
          row._id,
          {
            ...row,
            updatedBy: ctx.user._id ? ctx.user._id : null,
            updatedAt: Date.now(),
          },
          {
            returnDocument: 'after',
          },
        ).exec()));
        ctx.success(body.length);
      } else {
        const id = resolveId(ctx);
        if (!id) {
          ctx.error(400, '缺少 id：请在 body 里带 _id，或用 /xxx/:id');
          return;
        }
        const record = await Model.findByIdAndUpdate(
          id,
          {
            ...ctx.request.body,
            updatedBy: ctx.user._id ? ctx.user._id : null,
            updatedAt: Date.now(),
          },
          {
            returnDocument: 'after',
          },
        );
        ctx.success(record);
      }
    } catch (error) {
      log.error(error);
      ctx.error(400, failMessage(error, 'Invalid entity'));
    }
  },
  async baseMultiUpdate(ctx, Model, next) {
    try {
      Model = Model || getModelFromUrl(ctx);
      const data = ctx.request.body;
      // 原本第一个参数直接传了 row._id，updateMany 的过滤条件必须是对象；且漏了 await
      await Promise.all(data.map((row) => Model.updateMany(
        { _id: row._id },
        { ...row },
      ).exec()));
      ctx.success(data.length);
    } catch (error) {
      log.error(error);
      ctx.error(400, failMessage(error, 'Invalid entity'));
    }
  },

  // 根据id批量删除,id为string或数组
  async baseDel(ctx, Model, next) {
    try {
      Model = Model || getModelFromUrl(ctx);
      let id = resolveId(ctx);
      if (!id) {
        ctx.error(400, '缺少 id：请用 ?id=xxx（支持逗号分隔批量），或在 body 里带 id');
        return;
      }
      try {
        if (Array.isArray(id)) {
          log.info(`multipul delete, ${id}`);
        } else {
          id = id.split(',');
        }
        id = {
          $in: id,
        };
        if (Model.delete) {
          const record = await Model.delete({
            _id: id,
          }, ctx.user._id);
          ctx.success(record);
        } else {
          const record = await Model.deleteMany({
            _id: id,
          });
          ctx.success(record);
        }
      } catch (error) {
        log.error(error);
        ctx.error(400, failMessage(error, 'Invalid id'));
      }
    } catch (error) {
      log.error(error);
      ctx.error(400, failMessage(error, 'Invalid id'));
    }
  },
};
