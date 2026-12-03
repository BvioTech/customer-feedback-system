/**
 * 分页查询
 * @param {Model}   model
 * @param {Object}  query      查询条件
 * @param {Number}  currentPage
 * @param {Number}  pageSize
 * @param {Object}  sortQuery
 * @param {Array}   populate
 * @param {Array}   selection  只取指定字段
 * @param {Boolean} isDeleted  查询软删除的数据
 * @param {Boolean} skipPaging 为 true 时忽略分页，一次返回全部
 */
module.exports = async (
  model,
  query,
  currentPage = 1,
  pageSize = 20,
  sortQuery = { _id: -1 },
  populate = [],
  selection = [],
  isDeleted = false,
  skipPaging = false,
) => {
  const offset = skipPaging ? 0 : pageSize * (currentPage - 1) || 0;
  const fields = selection.length ? selection.join(' ') : null;

  let cursor;
  let totalNum;
  if (isDeleted) {
    cursor = model.findDeleted(query, fields);
    totalNum = await model.countDocumentsDeleted(query);
  } else {
    cursor = model.find(query, fields);
    totalNum = await model.countDocuments(query);
  }

  // skipPaging 时不加 limit/skip，否则永远只能拿到一页
  if (!skipPaging) {
    cursor = cursor.limit(pageSize).skip(offset);
  }
  cursor = cursor.sort(sortQuery).populate(populate);
  if (!isDeleted) {
    cursor = cursor.lean({ autopopulate: true });
  }
  const items = await cursor;

  let isMore = 0;
  if (!skipPaging && totalNum > currentPage * pageSize) isMore = 1;

  return {
    items,
    currentPage: skipPaging ? 1 : currentPage,
    pageSize: skipPaging ? totalNum : pageSize,
    totalNum,
    isMore,
  };
};
