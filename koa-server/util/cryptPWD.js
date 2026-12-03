// 用 bcryptjs（纯 JS）而不是 bcrypt（原生模块）：
// 后者要在目标平台现场编译，alpine(musl) 上还得先装 python3/make/g++，
// 是之前 Docker 构建卡住的直接原因。两者哈希格式兼容，老密码照样能校验。
const bcrypt = require('bcryptjs');

const saltRounds = 10;

function hashPWD(password) {
  return bcrypt.hashSync(password, saltRounds);
}

function validatePWD(plainPWD, hash) {
  return new Promise((resolve, reject) => {
    const result = bcrypt.compareSync(plainPWD, hash);
    if (result) {
      resolve();
    } else {
      reject('Invalid Password');
    }
  });
}

module.exports = {
  hashPWD,
  validatePWD,
};
