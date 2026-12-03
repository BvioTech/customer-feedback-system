const crypto = require('crypto');

/**
 * 简化的日志数据处理工具
 * 保留完整数据，提供基础处理功能
 */

/**
 * 计算数据的MD5哈希值
 * @param {any} data - 要计算哈希的数据
 * @returns {string} 哈希值
 */
function calculateHash(data) {
  if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
    return null;
  }

  try {
    const jsonString = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('md5').update(jsonString).digest('hex');
  } catch (error) {
    return null;
  }
}

/**
 * 过滤敏感信息
 * @param {Object} obj - 要过滤的对象
 * @returns {Object} 过滤后的对象
 */
function filterSensitiveData(obj) {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }

  const sensitiveFields = [
    'password',
    'passwd',
    'pwd',
    'token',
    'secret',
    'key',
    'authorization',
    'auth',
    'apikey',
    'api_key',
    'access_token',
    'refresh_token',
    'jwt',
    'session',
    'cookie',
    'ssn',
    'credit_card',
    'card_number',
    'cvv',
    'pin',
    'phone',
    'mobile',
    'email',
    'id_number',
    'passport',
    'bank_account',
  ];

  const filtered = Array.isArray(obj) ? [] : {};

  for (const [key, value] of Object.entries(obj)) {
    const lowerKey = key.toLowerCase();

    // 检查是否为敏感字段
    if (sensitiveFields.some((field) => lowerKey.includes(field))) {
      filtered[key] = '[FILTERED]';
    } else if (value && typeof value === 'object') {
      // 递归处理嵌套对象
      filtered[key] = filterSensitiveData(value);
    } else {
      filtered[key] = value;
    }
  }

  return filtered;
}

/**
 * 确定日志级别
 * @param {number} status - HTTP状态码
 * @param {number} time - 响应时间(ms)
 * @returns {string} 日志级别
 */
function determineLogLevel(status, time = 0) {
  if (status >= 500) return 'error';
  if (status >= 400) return 'warn';
  if (time > 5000) return 'warn'; // 响应时间超过5秒
  return 'info';
}

/**
 * 判断是否需要记录详细日志
 * @param {string} url - 请求URL
 * @param {string} method - 请求方法
 * @param {number} status - 状态码
 * @returns {boolean} 是否需要详细日志
 */
function shouldLogDetails(url, method, status) {
  // 静态资源不记录详细日志
  if (url.match(/\.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$/i)) {
    return false;
  }

  // 健康检查不记录详细日志
  if (url.includes('/health') || url.includes('/ping')) {
    return false;
  }

  // 错误请求记录详细日志
  if (status >= 400) {
    return true;
  }

  // POST、PUT、DELETE 请求记录详细日志
  if (['POST', 'PUT', 'DELETE'].includes(method)) {
    return true;
  }

  return false;
}

/**
 * 计算数据大小
 * @param {any} data - 要计算大小的数据
 * @returns {number} 数据大小（字节）
 */
function calculateDataSize(data) {
  if (!data) return 0;
  try {
    const jsonString = typeof data === 'string' ? data : JSON.stringify(data);
    return Buffer.byteLength(jsonString, 'utf8');
  } catch (error) {
    return 0;
  }
}

/**
 * 生成数据摘要
 * @param {any} data - 原始数据
 * @param {number} maxLength - 最大长度
 * @returns {string} 数据摘要
 */
function generateSummary(data, maxLength = 500) {
  if (!data) return null;

  try {
    let summary;
    if (typeof data === 'string') {
      summary = data;
    } else if (typeof data === 'object') {
      if (Array.isArray(data)) {
        summary = `Array[${data.length}]`;
        if (data.length > 0) {
          const preview = data
            .slice(0, 3)
            .map((item) => (typeof item === 'object'
              ? JSON.stringify(item).substring(0, 50)
              : String(item)))
            .join(', ');
          summary += `: ${preview}${data.length > 3 ? '...' : ''}`;
        }
      } else {
        const keys = Object.keys(data);
        summary = `Object{${keys.slice(0, 5).join(', ')}${
          keys.length > 5 ? '...' : ''
        }}`;
        if (keys.length > 0) {
          try {
            const preview = JSON.stringify(data).substring(0, 200);
            summary += `: ${preview}...`;
          } catch {
            summary += ': [Complex Object]';
          }
        }
      }
    } else {
      summary = String(data);
    }

    return summary.length > maxLength
      ? `${summary.substring(0, maxLength)}...`
      : summary;
  } catch (error) {
    return 'Summary generation failed';
  }
}

/**
 * 限制数据大小，如果超过限制则返回摘要
 * @param {any} data - 原始数据
 * @param {number} maxSize - 最大大小（字节），默认1MB
 * @returns {any} 处理后的数据
 */
function limitDataSize(data, maxSize = 1024 * 1024) {
  if (!data) return data;

  const dataSize = calculateDataSize(data);

  // 如果数据小于限制，直接返回
  if (dataSize <= maxSize) {
    return data;
  }

  // 如果数据过大，返回摘要信息
  return {
    _oversized: true,
    _originalSize: dataSize,
    _summary: generateSummary(data),
    _message: `Data too large (${(dataSize / 1024 / 1024).toFixed(
      2,
    )}MB), showing summary only`,
  };
}

/**
 * 处理日志数据
 * @param {Object} request - 请求对象
 * @param {Object} response - 响应对象
 * @param {number} responseTime - 响应时间
 * @returns {Object} 处理后的日志数据
 */
function processLogData(request, response, responseTime) {
  const logData = {
    method: request.method,
    url: request.url,
    status: response.status,
    time: responseTime,
    level: determineLogLevel(response.status, responseTime),
    requestAt: new Date(),
  };

  // 用户信息
  if (request.userInfo) {
    logData.user_id = request.userInfo._id;
    logData.user = request.userInfo.username;
    logData.role = request.userInfo.role;
  }

  // 保留请求体（限制大小）
  if (request.body) {
    logData.body = limitDataSize(request.body, 1024 * 1024); // 1MB 限制
  }

  // 保留响应数据（限制大小）
  if (response.body) {
    logData.response = limitDataSize(response.body, 1024 * 1024); // 1MB 限制
  }

  // 保留查询参数
  if (request.query && Object.keys(request.query).length > 0) {
    logData.query = filterSensitiveData(request.query);
  }

  // 保留请求头（过滤敏感信息）
  if (request.headers) {
    logData.headers = filterSensitiveData(request.headers);
  }

  // 其他元数据
  if (request.userAgent) logData.userAgent = request.userAgent;
  if (response.length) logData.length = response.length;
  if (response.cache) logData.cache = response.cache;

  return logData;
}

module.exports = {
  calculateHash,
  filterSensitiveData,
  determineLogLevel,
  shouldLogDetails,
  processLogData,
  calculateDataSize,
  limitDataSize,
  generateSummary,
};
