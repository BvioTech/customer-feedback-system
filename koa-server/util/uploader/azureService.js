const { BlobSASPermissions, BlobServiceClient } = require('@azure/storage-blob');
const dayjs = require('dayjs');

class AzureService {
  constructor(
    containerName = 'public',
  ) {
    this.client = BlobServiceClient.fromConnectionString(process.env.AZURE_STORAGE_CONNECT_STR || '');
    this.container = this.client.getContainerClient(containerName);
    this.container.createIfNotExists();
  }

  async uploadFile(file, name) {
    const blob = this.container.getBlockBlobClient(name);
    await blob.uploadFile(file);
  }

  async getPublicUrl(name) {
    const blob = this.container.getBlockBlobClient(name);
    const sas = await blob.generateSasUrl({
      permissions: BlobSASPermissions.parse('rw'),
      expiresOn: dayjs().add(6, 'hours').toDate(),
    });
    return sas;
  }

  async getPrivateUrl(uid, name) {
    const blob = this.container.getBlockBlobClient(`${uid}/${name}`);
    const sas = await blob.generateSasUrl({
      permissions: BlobSASPermissions.parse('rw'),
      expiresOn: dayjs().add(6, 'hours').toDate(),
    });
    return sas;
  }

  async checkExist(name) {
    const blob = this.container.getBlockBlobClient(name);
    return await blob.exists();
  }
}

module.exports = AzureService;
