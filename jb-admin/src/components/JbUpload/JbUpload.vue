<template>
  <div class="jb-upload">
    <div class="flex">
      <el-upload
        :action="$uploadUrl"
        :on-success="onUploadSuccess"
        :headers="headers"
        :show-file-list="false"
        :accept="isImg ? 'image/*' : '*'"
      >
        <el-button size="mini" type="primary"
          >点击上传{{ isImg ? "图片" : ""
          }}{{ isVideo ? "视频" : "" }}</el-button
        >
      </el-upload>
      <el-button
        class="ml-10"
        type="danger"
        plain
        size="mini"
        v-if="file"
        @click="removeFile"
        >删除</el-button
      >
    </div>
    <p class="addr" v-if="file !== $publicUrl && showLink">
      地址：<el-link type="primary" :href="file" target="_blank">{{
        file
      }}</el-link>
    </p>
    <img
      v-if="isImg && file && file !== $publicUrl"
      :src="file"
      class="mt-10"
      :style="{width: width ? width + 'px' : '300px'}"
      alt
    />
    <video
      controls
      v-if="isVideo && file && file !== $publicUrl"
      :src="file"
      class="mt-10"
      :style="{width: width ? width + 'px' : '300px'}"
      alt
    />
  </div>
</template>

<script>
import util from '@/libs/util';

export default {
  props: ['value', 'isImg', 'isVideo', 'showLink', 'width'],
  data() {
    return {
      file: '',
      headers: {},
      fileList: [],
    };
  },
  mounted() {
    const token = util.cookies.get('token');
    this.headers = {
      authorization: `Bearer ${token}`,
    };
    this.initComponent();
  },
  methods: {
    initComponent() {
      if (
        this.value
        && !this.value.includes('https')
        && !this.value.includes('http')
      ) {
        this.file = `${this.$publicUrl}${this.value}`;
      } else {
        this.file = `${this.value || ''}`;
      }
    },
    onUploadSuccess(response, file, fileList) {
      if (response.code === 200) {
        const url = response.data;
        if (!url.includes('https') && !url.includes('http')) {
          this.file = `${this.$publicUrl}${url}`;
        } else {
          this.file = `${url}`;
        }
        this.$emit('input', url);
        this.$message.success('上传成功');
        this.$emit('change', url);
      } else {
        this.$message.error('上传失败');
      }
    },
    removeFile() {
      this.file = '';
      this.$emit('input', '');
    },
  },
  watch: {
    value() {
      if (this.value) this.initComponent();
    },
  },
};
</script>
<style lang="less" scoped>
.jb-upload {
  display: flex;
  flex-direction: column;
  .addr {
    font-size: 12px;
    word-break: break-all;
  }
  .flex {
    align-items: center;
  }
}
</style>
