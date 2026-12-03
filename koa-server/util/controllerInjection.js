/* eslint-disable global-require */
const path = require('path');
const fs = require('fs');

module.exports = (dir, filename) => {
  const filePath = path.resolve(dir, filename);
  const result = {};
  if (fs.existsSync(filePath)) {
    const controller = require(filePath);
    const keys = Object.keys(controller);
    const urlPrefix = result.name || filename.replace('.js', '');
    keys.forEach((key) => {
      if (key === 'name' || key === 'description') {
        return;
      }
      const [method, _path] = key.split(' ');
      result[`${method} /${urlPrefix}${_path}`] = controller[key];
    });
  }
  return result;
};
