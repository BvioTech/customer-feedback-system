/*
 *  controller 自动注册
 * 除home文件之外的文件名为注册到router上的前缀路径
 * user.js 即为 '/user'
 */
// 引入表对象
const Model = require('../model');
const Account = require('../../account/model');
// 查询条件格式化
const searchQueryFormat = require('../../../../util/searchQueryFormat');
// 分页方法 传递Model，查询条件
const pageHelper = require('../../../../util/pageHelper');

async function createDepartment(ctx) {
  const { name, parent, level } = ctx.request.body;
  if (!name) {
    ctx.error(400, '部门名称不能为空');
    return;
  }
  const dept = new Model({
    name,
    parent,
    level,
  });
  await dept.save();
  const record = await Model.findById(dept._id).populate('parent');
  record.path = record.parent ? `${record.parent.path}/${record._id}` : record._id;
  await record.save();
  ctx.success(record);
}

async function getTreeData(ctx) {
  let depts = await Model.find({}).lean();
  depts = depts.filter((item) => item.name);
  const tree = [];
  const otherObj = {};
  depts.forEach((item) => {
    item.children = [];
    otherObj[item._id] = item;
  });
  depts.forEach((item) => {
    if (item.parent && otherObj[item.parent]) {
      otherObj[item.parent].children.push(item);
    } else {
      tree.push(item);
    }
  });
  ctx.success(tree);
}

async function getMembers(ctx) {
  const { id } = ctx.params;
  if (!id) {
    ctx.error(400, '部门id不能为空');
    return;
  }
  const users = await Account.find({
    department: id,
  }).lean();
  ctx.success(users);
}

async function deleteNodeAndChildren(_id) {
  const children = await Model.find({
    parent: _id,
  }).lean();
  if (children.length > 0) {
    children.forEach((item) => {
      deleteNodeAndChildren(item._id);
    });
  }
  await Model.deleteOne({
    _id,
  });
}

async function deleteNodeAndAllChildren(ctx) {
  const { id } = ctx.params;
  if (!id) {
    ctx.error(400, '部门id不能为空');
    return;
  }
  const dept = await Model.findById(id).lean();
  if (!dept) {
    ctx.error(400, '部门不存在');
    return;
  }
  await deleteNodeAndChildren(id);
  ctx.success();
}

async function addMember(ctx) {
  const { id } = ctx.params;
  const { members = [] } = ctx.request.body;
  if (!id) {
    ctx.error(400, '部门id不能为空');
    return;
  }
  const dept = await Model.findById(id).lean();
  if (!dept) {
    ctx.error(400, '部门不存在');
    return;
  }
  await Account.updateMany({
    _id: {
      $in: members,
    },
  }, {
    department: id,
  });
  ctx.success();
}

async function removeMember(ctx) {
  const { id } = ctx.params;
  if (!id) {
    ctx.error(400, '成员id不能为空');
    return;
  }
  await Account.updateOne({
    _id: id,
  }, {
    department: null,
  });
  ctx.success();
}

async function setLeader(ctx) {
  const { id } = ctx.params;
  const { leader } = ctx.request.body;
  if (!id) {
    ctx.error(400, '部门id不能为空');
    return;
  }
  const dept = await Model.findById(id)
    .populate('leader')
    .lean();
  if (!dept) {
    ctx.error(400, '部门不存在');
    return;
  }
  if (leader) {
    const user = await Account.findById(leader).lean();
    if (!user) {
      ctx.error(400, '用户不存在');
    }
  }
  await Model.updateOne({
    _id: id,
  }, {
    leader,
  });
  ctx.success();
}

module.exports = {
  'GET /': null,
  'GET /tree': getTreeData,
  'GET /:id/members': getMembers,
  'POST /:id/members': addMember,
  'POST /:id/leader': setLeader,
  'GET /:id': null,
  'POST /': createDepartment,
  'PUT /': null,
  'DEL /': null,
  'DEL /node/:id': deleteNodeAndAllChildren,
  'DEL /members/:id': removeMember,
};
