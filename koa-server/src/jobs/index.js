const fs = require('fs');
const path = require('path');
// require files under same directory
function createJobs() {
  const files = fs.readdirSync(__dirname);
  files.forEach((file) => {
    if (file !== 'index.js') {
      // eslint-disable-next-line global-require
      const job = require(path.join(__dirname, file));
      if (job && job.runOnStartup) {
        job.runOnStartup();
      }
    }
  });
}

module.exports = createJobs;
