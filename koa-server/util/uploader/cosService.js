const COS = require('cos-nodejs-sdk-v5');
const STS = require('qcloud-cos-sts');
const logger = require('../log');

const SECRET_ID = process.env.COS_SECRET_ID;
const SECRET_KEY = process.env.COS_SECRET_KEY;

const cos = new COS({
  SecretId: SECRET_ID,
  SecretKey: SECRET_KEY,
});

const appid = process.env.COS_APPID;

const region = process.env.COS_REGION;

const { BUCKET_NAME } = process.env;

// check if bucket exists
async function checkBucket() {
  try {
    const result = await cos.headBucket({
      Bucket: `${BUCKET_NAME}-${appid}`,
      Region: region,
    });
    if (result.statusCode === 200) {
      return true;
    }
    return false;
  } catch (error) {
    return false;
  }
}

// create bucket if not exists
async function initBucket() {
  if (!BUCKET_NAME) {
    throw new Error('BUCKET_NAME is required');
  }
  const result = await checkBucket(BUCKET_NAME);
  if (result) {
    logger.info(`bucket [${BUCKET_NAME}] exists`);
  } else {
    logger.info(`bucket [${BUCKET_NAME}] not exists, create it`);
    await cos.putBucket({
      Bucket: `${BUCKET_NAME}-${appid}`,
      Region: region,
      ACL: 'public-read',
    }).catch((err) => {
      logger.error(err);
      throw err;
    });
  }
}

// 获取临时密钥
async function getTemporaryKey({
  durationSeconds = 1800, // 默认30分钟
  allowPrefix = '*',
  bucketName = BUCKET_NAME,
  allowActions = [
    // 所有 COS 操作
    'name/cos:*',
  ],
} = {}) {
  if (!SECRET_ID || !SECRET_KEY) {
    throw new Error('SECRET_ID and SECRET_KEY are required');
  }

  if (!bucketName) {
    throw new Error('bucketName is required');
  }

  const policy = {
    version: '2.0',
    statement: [{
      action: allowActions,
      effect: 'allow',
      resource: [
        `qcs::cos:${region}:uid/${appid}:${bucketName}-${appid}/${allowPrefix}`,
      ],
    }],
  };

  return new Promise((resolve, reject) => {
    STS.getCredential({
      secretId: SECRET_ID,
      secretKey: SECRET_KEY,
      region,
      durationSeconds,
      policy,
    }, (err, tempKeys) => {
      if (err) {
        reject(err);
      } else {
        resolve(tempKeys);
      }
    });
  });
}

async function upload({ key = '', filePath = '', bucketName = BUCKET_NAME } = {}) {
  if (!BUCKET_NAME) {
    throw new Error('COS service not initialized, use BUCKET_NAME to init or local mode instead');
  }
  if (!filePath) {
    throw new Error('filePath is required');
  }
  if (!bucketName) {
    throw new Error('bucketName is required');
  }
  if (!key) {
    key = filePath.split('/').pop();
  }
  await initBucket(bucketName);
  return new Promise((resolve, reject) => {
    cos.uploadFile({
      Bucket: `${bucketName}-${appid}`,
      Region: region,
      Key: key,
      FilePath: filePath,
      SliceSize: 1024 * 1024 * 10,
      onTaskReady: function onTaskReady(taskId) {
        logger.info(`Task ${taskId} ready, begin uploading`);
      },
      onProgress: function onProgress(progressData) {
        logger.info(`progressData.percent: ${progressData.percent}`);
      },
      onFileUploaded: function onFileUploaded(err, data, options) {
        logger.info(`${options.Key}上传${err ? '失败' : '成功'}`);
      },
    }, (err, data) => {
      if (err) {
        reject(err);
      } else {
        resolve(`https://${data.Location}`);
      }
    });
  });
}

// init
if (!BUCKET_NAME || !SECRET_ID || !SECRET_KEY) {
  logger.info('No bucket name provided, skip init bucket');
} else {
  initBucket().then(() => {
    logger.info(`init bucket [${process.env.BUCKET_NAME}] success`);
  }).catch((err) => {
    logger.error(err);
  });
}

module.exports = {
  upload,
  getTemporaryKey,
};
