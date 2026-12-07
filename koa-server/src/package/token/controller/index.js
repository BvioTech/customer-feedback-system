const Token = require('../model');
const { isAdmin } = require('../../../../util/intercepters');
const { baseGetAll, baseGetById, baseDel } = require('../../../baseController');

function adminOnly(handler) {
  return async (ctx) => {
    isAdmin(ctx);
    return handler(ctx, Token);
  };
}

module.exports = {
  name: '访问令牌',
  description: '访问令牌',
  'GET /': adminOnly(baseGetAll),
  'GET /:id': adminOnly(baseGetById),
  'DEL /': adminOnly(baseDel),
};
