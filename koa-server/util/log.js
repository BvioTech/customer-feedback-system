const log4js = require('log4js');

log4js.configure({
  appenders: {
    'debug-appender': {
      type: 'dateFile', filename: 'logs/debug/debug.log', compress: true, numBackups: 10,
    },
    'info-appender': {
      type: 'dateFile', filename: 'logs/info/info.log', compress: true, numBackups: 10,
    },
    'error-appender': {
      type: 'dateFile', filename: 'logs/error/error.log', compress: true, numBackups: 10,
    },
    info: {
      type: 'logLevelFilter', appender: 'info-appender', level: 'info', maxLevel: 'warn',
    },
    debug: {
      type: 'logLevelFilter', appender: 'debug-appender', level: 'debug', maxLevel: 'debug',
    },
    error: { type: 'logLevelFilter', appender: 'error-appender', level: 'error' },
    out: { type: 'stdout' },
    // jobs
    'jobs-info-appender': {
      type: 'dateFile', filename: 'logs/jobs/info/info.log', compress: true, numBackups: 10,
    },
    'jobs-error-appender': {
      type: 'dateFile', filename: 'logs/jobs/error/error.log', compress: true, numBackups: 10,
    },
    jobsInfo: {
      type: 'logLevelFilter', appender: 'jobs-info-appender', level: 'info', maxLevel: 'warn',
    },
    jobsError: { type: 'logLevelFilter', appender: 'jobs-error-appender', level: 'error' },
  },
  categories: {
    default: { appenders: ['debug', 'info', 'error', 'out'], level: 'debug' },
    jobs: { appenders: ['jobsInfo', 'jobsError'], level: 'debug' },
  },
  pm2: process.env.NODE_ENV === 'production',
});

const logger = log4js.getLogger();

module.exports = logger;
module.exports.log4js = log4js;
