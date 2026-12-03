const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const log = require('../log');
const cosService = require('./cosService');

const fileLinkPrefix = process.env.PUBLIC_URL || '';

class upload {
  constructor({
    file, topDirName = '', fileType = '', compressImage = true,
  }) {
    this.file = file;
    this.filePath = file.filepath;
    this.fileType = fileType;
    this.topDirName = topDirName || this.getType();
    this.compressImage = compressImage;
    this.getYYmm();
  }

  getYYmm() {
    const date = new Date();
    const year = `${date.getFullYear()}`;
    let month = date.getMonth() + 1;
    month = month >= 10 ? month : `0${month}`;
    this.dateDir = `${year}${month}`;
  }

  isAssetTypeInImage() {
    return (
      ['png', 'jpg', 'jpeg', 'bmp', 'gif', 'webp', 'psd', 'svg', 'tiff', 'heic'].indexOf(
        this.getType().toLowerCase(),
      ) !== -1
    );
  }

  getType() {
    const filename = this.file.originalFilename;
    const index1 = filename.lastIndexOf('.');
    const index2 = filename.length;
    const type = filename.substring(index1 + 1, index2);
    return type;
  }

  handleFileDir() {
    // 上传根目录默认就是 public/（本地开发不变）。
    // 容器部署时用 UPLOAD_DIR 指到数据卷：上传文件原本直接落在 public 下，
    // 数据卷如果挂到 /app/public 会把镜像里的 public/admin（前端产物）整个盖掉。
    const uploadRoot = process.env.UPLOAD_DIR || path.join(__dirname, '../../public');
    const dir = path.join(uploadRoot, this.topDirName);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const dateDir = path.join(dir, this.dateDir);
    if (!fs.existsSync(dateDir)) fs.mkdirSync(dateDir, { recursive: true });
    return dateDir;
  }

  // save file locally
  async exec() {
    return new Promise((resolve, reject) => {
      const { file } = this;
      if (!file) {
        reject('File not exist');
        return;
      }
      if (this.fileType && this.fileType !== this.getType()) {
        reject('File type invalid');
        return;
      }
      this.fileType = this.getType();
      if (!this.topDirName) this.topDirName = this.fileType;
      const filename = `${new Date().valueOf()}.${this.getType()}`;
      const dateDir = this.handleFileDir();
      const storeFilePath = `${dateDir}/${filename}`;
      const fileValue = `${this.topDirName}/${this.dateDir}/${filename}`;
      console.log(`compress: ${this.compressImage}, isImg: ${this.isAssetTypeInImage()}`);
      if (this.compressImage && this.isAssetTypeInImage()) {
        sharp(this.filePath)
          .jpeg({ quality: 60 })
          .toFile(storeFilePath, (err) => {
            if (err) {
              log.error(`Error when compress image: ${err}`);
              reject(err);
            }
            log.info(`Stored compressed file ${file.originalFilename} as ${storeFilePath}`);
            resolve({ fileValue: `${fileValue}`, filepath: storeFilePath });
          });
        return;
      }
      const reader = fs.createReadStream(this.filePath);
      const upStream = fs.createWriteStream(storeFilePath);
      reader.pipe(upStream);
      log.info(`Stored original file ${file.originalFilename} as ${storeFilePath}`);
      resolve({ fileValue: `${fileValue}`, filepath: storeFilePath });
    });
  }

  // save file to cos
  async cosUpload() {
    const key = `${this.topDirName}/${this.dateDir}/${encodeURIComponent(this.file.originalFilename)}`;
    console.log(key);
    return new Promise((resolve, reject) => {
      cosService.upload({
        key,
        filePath: this.filePath,
      }).then((ret) => resolve(ret)).catch(reject);
    });
  }
}

module.exports = upload;
